import { after } from "next/server";
import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { COD, isCustomerCancellable, formatDate, returnWindowClosesAt } from "@/lib/account";
import { redeemCoupon, releaseCoupon } from "@/lib/coupons";
import { sendOrderConfirmationEmail } from "@/lib/email";
import {
  refundSentence,
  sendCancelledEmail,
  sendDeliveredEmail,
  sendDispatchedEmail,
  sendPartlyCancelledEmail,
  sendStaffNote,
} from "@/lib/order-emails";
import { paidForUnits, round2 } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { getRazorpay } from "@/lib/razorpay";
import { openRefund, payRefund, refundableBalance, type OpenedRefund } from "@/lib/refunds";
import { announceStock, returnStock, takeStock } from "@/lib/stock";
import { formatPrice, variantLabel } from "@/lib/utils";

/**
 * The life of an order after checkout: payment landing, cancellation, and staff
 * moving it along. Every path that changes an order's status goes through here,
 * because each one also has to move stock, money and coupons by the same amount.
 *
 * Every function takes the order's row lock first, so a customer cancelling while
 * staff dispatch, or a webhook landing beside the browser's own confirmation, run
 * one after the other and the second sees what the first did.
 *
 * Emails and gateway refunds run in `after()`: the shopper never waits for them,
 * and nothing is sent for a transaction that rolled back.
 */

type Tx = Prisma.TransactionClient;

const orderInclude = {
  items: {
    include: { sku: { include: { product: { select: { name: true, slug: true } } } } },
  },
  user: { select: { email: true, name: true } },
  address: true,
} satisfies Prisma.OrderInclude;

export type LoadedOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;
type Item = LoadedOrder["items"][number];

/** A rule the caller broke. The message is written to be shown to them. */
export class OrderError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 409
  ) {
    super(message);
  }
}

/** Statuses in which the order's units have been taken from stock. */
const HOLDS_STOCK: OrderStatus[] = ["PAID", "PACKED", "SHIPPED", "DELIVERED"];

export async function lockOrder(
  tx: Tx,
  key: { id: string } | { razorpayOrderId: string }
): Promise<LoadedOrder | null> {
  const [row] =
    "id" in key
      ? await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Order" WHERE "id" = ${key.id} FOR UPDATE`
      : await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Order" WHERE "razorpayOrderId" = ${key.razorpayOrderId} FOR UPDATE`;
  if (!row) return null;
  return tx.order.findUniqueOrThrow({ where: { id: row.id }, include: orderInclude });
}

/** Units of a line that really left the shelf. */
const heldUnits = (item: Item) => item.quantity - item.cancelledQty;
const slugsOf = (order: LoadedOrder) => order.items.map((i) => i.sku.product.slug);
const describeItem = (i: Item) => `${i.sku.product.name} (${variantLabel(i.sku)}) × ${i.quantity}`;

export async function sendConfirmation(order: LoadedOrder) {
  const kept = order.items.filter((i) => heldUnits(i) > 0);
  if (order.user.email) {
    await sendOrderConfirmationEmail({
      to: order.user.email,
      customerName: order.address.name || order.user.name || "",
      orderId: order.id,
      total: Number(order.totalAmount),
      items: kept.map((i) => ({
        name: i.sku.product.name,
        size: variantLabel(i.sku),
        quantity: heldUnits(i),
        price: Number(i.priceSnap),
      })),
    });
  }
  await sendStaffNote(order.id, "New order", [
    `${formatPrice(Number(order.totalAmount))}, ${order.paymentMethod === COD ? "cash on delivery" : "paid online"}.`,
    kept.map(describeItem).join(", "),
    `${order.address.name}, ${order.address.city} ${order.address.pincode}.`,
  ]);
}

/* -------------------------------------------------------------------------- */
/* A payment landed                                                            */
/* -------------------------------------------------------------------------- */

export interface PaymentResult {
  orderId: string;
  /** False when the order could not go ahead and the money is going back. */
  ok: boolean;
  /** Something the shopper has to know, even when `ok`. */
  notice: string | null;
}

/**
 * Apply a verified payment to its order. Called by the browser after checkout, by
 * the Razorpay webhook, and by the reconciler, in any order and any number of
 * times: only the first call changes anything.
 *
 * No stock is held while the payment sheet is open, so with one-of-one pieces two
 * people can both pay for the last one. The second is not left with a "confirmed"
 * order nobody can ship: the sold-out line is cancelled and refunded in full, as
 * the returns policy promises, and so is the whole order if nothing is left.
 */
export async function applyPayment(
  razorpayOrderId: string,
  paymentId: string,
  method?: string | null
): Promise<PaymentResult | null> {
  const done = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, { razorpayOrderId });
    if (!order) return null;

    // Someone got here first. Report what they decided.
    if (order.razorpayPaymentId) {
      if (order.razorpayPaymentId !== paymentId) {
        console.error(`[orders] ${order.id} already paid by ${order.razorpayPaymentId}, also got ${paymentId}`);
      }
      const row = await tx.refund.findFirst({
        where: { orderId: order.id, returnRequestId: null },
        orderBy: { createdAt: "asc" },
      });
      return {
        order,
        first: false,
        refund: row && { id: row.id, amount: Number(row.amount), method: row.method },
        short: order.items.filter((i) => i.cancelledQty > 0),
        cancelled: order.status === "CANCELLED",
      };
    }

    const payment = { razorpayPaymentId: paymentId, paymentMethod: method || "Online" };

    if (order.status !== "PENDING") {
      await tx.order.update({ where: { id: order.id }, data: payment });
      // Paid after the order was cancelled: a slow bank app, or an old payment tab.
      const cancelled = order.status === "CANCELLED";
      const refund = cancelled
        ? await openRefund(tx, { ...order, ...payment }, {
            amount: Number(order.totalAmount),
            reason: "Paid after the order was cancelled",
          })
        : null;
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          status: order.status,
          message: cancelled
            ? "Your payment arrived after this order was cancelled, so we are refunding it in full."
            : "Payment received.",
        },
      });
      return { order: { ...order, ...payment }, first: true, refund, short: [] as Item[], cancelled };
    }

    const short = await takeStock(tx, order.items);
    for (const item of short) {
      await tx.orderItem.update({ where: { id: item.id }, data: { cancelledQty: item.quantity } });
    }
    const allShort = short.length === order.items.length;

    await tx.order.update({
      where: { id: order.id },
      data: {
        ...payment,
        status: allShort ? "CANCELLED" : "PAID",
        cancelledAt: allShort ? new Date() : null,
      },
    });
    await tx.orderEvent.create({
      data: { orderId: order.id, status: "PAID", message: "Payment received." },
    });

    let refund: OpenedRefund | null = null;
    if (short.length > 0) {
      refund = await openRefund(tx, { ...order, ...payment }, {
        amount: allShort
          ? Number(order.totalAmount)
          : round2(short.reduce((sum, i) => sum + paidForUnits(order, i, i.quantity), 0)),
        reason: "Sold out while the payment was going through",
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          status: allShort ? "CANCELLED" : "PAID",
          message: `Sold out while your payment was going through: ${short.map(describeItem).join(", ")}. Refunding ${formatPrice(refund?.amount ?? 0)}.`,
        },
      });
    }

    // The coupon is only used up once an order goes ahead, so an abandoned
    // payment never burns it. False means it ran out between checkout and
    // payment; the shopper has paid the lower price, so it is honoured.
    if (order.couponId && !allShort) {
      const redeemed = await redeemCoupon(tx, {
        couponId: order.couponId,
        userId: order.userId,
        orderId: order.id,
        amount: Number(order.discountTotal),
      });
      if (!redeemed) {
        console.warn(`[orders] ${order.id} honoured coupon ${order.couponCode} past its limit`);
      }
    }

    const items = order.items.map((i) =>
      short.includes(i) ? { ...i, cancelledQty: i.quantity } : i
    );
    return { order: { ...order, ...payment, items }, first: true, refund, short, cancelled: allShort };
  });

  if (!done) return null;
  const { order, first, refund, short, cancelled } = done;

  const soldOut = short.map(describeItem).join(", ");
  const why = cancelled
    ? short.length > 0
      ? `We couldn't complete this order. ${soldOut} sold out while your payment was going through.`
      : "This order was cancelled before your payment arrived."
    : short.length > 0
      ? `${soldOut} sold out while your payment was going through.`
      : null;
  const notice = why && [why, refund && refundSentence(refund.amount, refund.method)].filter(Boolean).join(" ");

  if (first) {
    await announceStock(slugsOf(order));
    // Side by side, so a gateway that hangs can't hold back the email.
    if (refund) after(() => payRefund(refund.id));
    after(async () => {
      if (cancelled) return sendCancelledEmail(order, notice ?? "", null);
      await sendConfirmation(order);
      if (notice) await sendPartlyCancelledEmail(order, notice);
    });
  }

  return { orderId: order.id, ok: !cancelled, notice };
}

/* -------------------------------------------------------------------------- */
/* Cancellation                                                                */
/* -------------------------------------------------------------------------- */

export type CancelActor = { role: "customer"; userId: string } | { role: "staff" } | { role: "system" };

/**
 * Cancel an order and undo everything it did: stock back on the shelf, coupon
 * usable again, money on its way back.
 */
export async function cancelOrder(orderId: string, actor: CancelActor, note?: string) {
  const { order, refund, held } = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, { id: orderId });
    if (!order || (actor.role === "customer" && order.userId !== actor.userId)) {
      throw new OrderError("Order not found.", 404);
    }
    if (order.status === "CANCELLED") throw new OrderError("This order is already cancelled.");
    // The clean-up job decided on what it read earlier. The payment may have landed since.
    if (actor.role === "system" && order.status !== "PENDING") {
      throw new OrderError("This order has been paid.");
    }
    if (order.status === "DELIVERED" || order.status === "REFUNDED") {
      throw new OrderError("This order has been delivered. Please use a return instead.");
    }
    if (actor.role === "customer" && !isCustomerCancellable(order)) {
      throw new OrderError(
        order.status === "SHIPPED"
          ? "This order has already left us. You can return it once it arrives."
          : "The free cancellation window has closed. Please contact us and we will help."
      );
    }

    const held = HOLDS_STOCK.includes(order.status)
      ? order.items.map((i) => ({ skuId: i.skuId, quantity: heldUnits(i) })).filter((l) => l.quantity > 0)
      : [];
    await returnStock(tx, held);
    await releaseCoupon(tx, order.id);
    await tx.order.update({
      where: { id: order.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        status: "CANCELLED",
        message:
          note ||
          {
            customer: "Cancelled at your request.",
            staff: "Cancelled by Dstyle.",
            system: "Payment was not completed, so this order was closed.",
          }[actor.role],
      },
    });

    // Cash orders have paid nothing yet. A parcel that already travelled and came
    // back undelivered is refunded less the outbound delivery charge, taken from
    // what is left: a line that had sold out may already have been refunded.
    const refund = order.razorpayPaymentId
      ? await openRefund(tx, order, {
          amount:
            (await refundableBalance(tx, order)) -
            (order.status === "SHIPPED" ? Number(order.shippingTotal) : 0),
          reason: note || `Cancelled by ${actor.role}`,
        })
      : null;

    return { order, refund, held };
  });

  if (held.length > 0) await announceStock(slugsOf(order), held.map((l) => l.skuId));
  if (refund) after(() => payRefund(refund.id));
  after(async () => {
    // Nobody needs an email about a payment page they closed.
    if (order.status === "PENDING") return;
    await sendCancelledEmail(
      order,
      note || (actor.role === "customer" ? "As you asked, we have cancelled it." : "We had to cancel it."),
      refund && refundSentence(refund.amount, refund.method)
    );
    if (actor.role === "customer") {
      await sendStaffNote(order.id, "Customer cancelled an order", [
        `It was ${order.status.toLowerCase()}. Please do not dispatch it.`,
        held.length > 0 && "Its stock is back on sale.",
      ]);
    }
  });

  return { refundAmount: refund?.amount ?? 0 };
}

/* -------------------------------------------------------------------------- */
/* Staff updates                                                               */
/* -------------------------------------------------------------------------- */

/** Tell the customer their parcel left, or that it now has a tracking number. */
export function announceDispatch(order: LoadedOrder) {
  after(() => sendDispatchedEmail(order));
}

export function announceDelivery(order: LoadedOrder) {
  after(() => sendDeliveredEmail(order, formatDate(returnWindowClosesAt(order))));
}

/* -------------------------------------------------------------------------- */
/* Payments nobody told us about                                               */
/* -------------------------------------------------------------------------- */

/**
 * Ask Razorpay whether an order without a payment was in fact paid. Covers the
 * shopper whose browser closed before it could confirm, when the webhook is
 * missing or late. Throws if the gateway can't be reached: "don't know" must
 * never be treated as "not paid".
 */
export async function checkPayment(orderId: string): Promise<PaymentResult | null> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { razorpayOrderId: true, razorpayPaymentId: true },
  });
  if (!order) throw new OrderError("Order not found.", 404);
  if (!order.razorpayOrderId || order.razorpayPaymentId) return null;

  // Noted before asking: an order Razorpay can't answer for then goes to the back
  // of the clean-up job's queue instead of blocking it every hour.
  await prisma.order.update({ where: { id: orderId }, data: { paymentCheckedAt: new Date() } });
  const { items } = await getRazorpay().orders.fetchPayments(order.razorpayOrderId);

  const paid = items.find((p) => p.status === "captured");
  return paid ? applyPayment(order.razorpayOrderId, paid.id, paid.method) : null;
}
