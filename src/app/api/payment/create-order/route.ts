import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { COD, orderRef } from "@/lib/account";
import { addressInputSchema, type AddressInput } from "@/lib/address";
import { auth } from "@/lib/auth";
import { evaluateCoupon, redeemCoupon } from "@/lib/coupons";
import { OrderError, lockOrder, sendConfirmation } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { buildCartQuote } from "@/lib/quote";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getRazorpay } from "@/lib/razorpay";
import { announceStock, takeStock } from "@/lib/stock";
import { formatPrice } from "@/lib/utils";

type Tx = Prisma.TransactionClient;

const schema = z
  .object({
    items: z
      .array(z.object({ skuId: z.string().min(1), quantity: z.number().int().positive().max(99) }))
      .min(1, "Cart is empty")
      .max(100),
    /** An address already in the customer's book. Ownership is re-checked below. */
    addressId: z.string().min(1).optional(),
    /** A one-off address typed at checkout. */
    address: addressInputSchema.optional(),
    /** Persist a one-off address to the address book for next time. */
    saveAddress: z.boolean().optional(),
    paymentMethod: z.enum(["razorpay", "cod"]).default("razorpay"),
    /** Coupon the customer applied. Re-validated here, never trusted. */
    couponCode: z.string().trim().max(40).optional().nullable(),
    /** The total on the shopper's screen. If ours differs they see it before paying. */
    expectedTotal: z.number().nonnegative().optional(),
    /** Same key, same order: a double click or a retry never buys twice. */
    idempotencyKey: z.string().uuid().optional(),
    /** They were told this same bag was just ordered, and want it again. */
    confirmRepeat: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.addressId) || Boolean(v.address), {
    message: "A delivery address is required",
  });

/** Undelivered cash orders one customer may have open. Each one holds real stock. */
const MAX_OPEN_COD_ORDERS = 3;

/**
 * Hold this customer's row until the transaction ends, so two of their checkouts
 * run one after the other. NO KEY UPDATE, not UPDATE: other transactions insert
 * rows that reference the user and must not be made to wait.
 */
async function lockCustomer(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
}

/**
 * The address row the order will point at. A saved one is copied by reference; a
 * typed one is stored either way, but only stays in the book when they asked.
 */
async function resolveAddress(
  tx: Tx,
  userId: string,
  input: { addressId?: string; address?: AddressInput; saveAddress?: boolean }
): Promise<string> {
  if (input.addressId) {
    // Looked up under the caller's own user id, so a forged id can't attach
    // someone else's address to an order.
    const saved = await tx.address.findFirst({
      where: { id: input.addressId, userId, isArchived: false },
      select: { id: true },
    });
    if (!saved) throw new OrderError("That delivery address is no longer available.", 400);
    return saved.id;
  }

  const a = input.address!;
  const keep = Boolean(input.saveAddress);
  const isFirst = keep && (await tx.address.count({ where: { userId, isArchived: false } })) === 0;
  const { id } = await tx.address.create({
    data: {
      userId,
      name: a.name,
      line1: a.line1,
      line2: a.line2 || null,
      city: a.city,
      state: a.state,
      pincode: a.pincode,
      phone: a.phone,
      isArchived: !keep,
      isDefault: isFirst,
    },
    select: { id: true },
  });
  return id;
}

const findByKey = (idempotencyKey: string) =>
  prisma.order.findUnique({
    where: { idempotencyKey },
    select: { id: true, status: true, paymentMethod: true, razorpayOrderId: true, totalAmount: true },
  });

/**
 * This customer's confirmed order for exactly these pieces, from the last hour.
 * The key above dies with the page but the bag does not: after a reload, a lost
 * reply or a phone that closed the tab mid-payment, the same bag is waiting to be
 * bought a second time.
 */
async function findRepeat(userId: string, items: { skuId: string; quantity: number }[]) {
  const wanted = new Map<string, number>();
  for (const i of items) wanted.set(i.skuId, (wanted.get(i.skuId) ?? 0) + i.quantity);
  const recent = await prisma.order.findMany({
    where: {
      userId,
      status: { in: ["PAID", "PACKED", "SHIPPED"] },
      createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) },
    },
    select: { id: true, items: { select: { skuId: true, quantity: true } } },
  });
  return recent.find(
    (o) => o.items.length === wanted.size && o.items.every((i) => wanted.get(i.skuId) === i.quantity)
  );
}

/** The answer for an order this key already created. */
function replay(order: NonNullable<Awaited<ReturnType<typeof findByKey>>>) {
  if (order.status === "CANCELLED") {
    return NextResponse.json(
      { error: "That order was cancelled. Please place it again.", retry: true },
      { status: 409 }
    );
  }
  if (order.paymentMethod === COD) return NextResponse.json({ cod: true, orderId: order.id });
  if (order.status !== "PENDING") return NextResponse.json({ paid: true, orderId: order.id });
  return NextResponse.json({
    orderId: order.id,
    razorpayOrderId: order.razorpayOrderId,
    amount: Math.round(Number(order.totalAmount) * 100),
    currency: "INR",
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in to place an order." }, { status: 401 });
  }
  const userId = session.user.id;

  // Each call creates a Razorpay order and a PENDING row. Scoped to the user so
  // one shopper flooding checkout can't lock out others behind the same NAT.
  const limited = await enforceRateLimit(req, "payment", userId);
  if (limited) return limited;

  let parsed;
  try {
    parsed = schema.parse(await req.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid order data" },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { items, paymentMethod, couponCode } = parsed;
  // Scoped to the customer, so a key can never open somebody else's order.
  const idempotencyKey = parsed.idempotencyKey ? `${userId}:${parsed.idempotencyKey}` : null;

  try {
    // Server-authoritative bill. Unit prices, GST, shipping and the coupon are
    // all read back from the database — no amount from the client is trusted.
    const { quote, lines, problems, couponError, couponId, codBlocked } = await buildCartQuote({
      items,
      couponCode,
      userId,
      paymentMethod,
    });

    // Looked up after the quote: if the other half of a double click bought the
    // last piece meanwhile, this answers with its order, not with "sold out".
    const earlier = idempotencyKey ? await findByKey(idempotencyKey) : null;
    if (earlier && earlier.status !== "PENDING") return replay(earlier);

    const repeat = parsed.confirmRepeat ? undefined : await findRepeat(userId, items);
    if (repeat) {
      return NextResponse.json(
        {
          error: `You already ordered exactly this within the last hour (order ${orderRef(repeat.id)}, in My Orders). To buy it a second time, press the button again.`,
          repeat: true,
        },
        { status: 409 }
      );
    }

    // Stock is validated as part of the quote. Anything short blocks the order
    // so the customer sees a corrected bag before money moves.
    if (problems.length > 0) {
      const first = problems[0];
      return NextResponse.json(
        {
          error:
            first.available === 0
              ? `${first.name} (${first.size}) just sold out. Please remove it from your bag.`
              : `Only ${first.available} left of ${first.name} (${first.size}). Please adjust your bag.`,
          problems,
        },
        { status: 409 }
      );
    }
    // Trying again to pay for the same order, and its pieces are still here.
    if (earlier) return replay(earlier);
    if (quote.lines.length === 0) {
      return NextResponse.json({ error: "Your bag is empty." }, { status: 400 });
    }
    // A coupon that stopped validating must not silently drop off the bill.
    if (couponCode && couponError) {
      return NextResponse.json({ error: couponError, couponRejected: true }, { status: 409 });
    }
    if (paymentMethod === "cod" && codBlocked) {
      return NextResponse.json({ error: codBlocked }, { status: 409 });
    }
    // A price or shipping rule changed while the page was open.
    if (parsed.expectedTotal !== undefined && Math.abs(parsed.expectedTotal - quote.total) >= 0.01) {
      return NextResponse.json(
        {
          error: `The total is now ${formatPrice(quote.total)}. Please check it and place your order again.`,
          totalChanged: true,
        },
        { status: 409 }
      );
    }

    /** Everything but status and payment. Frozen here, so a later price, tax or
     *  coupon change can't rewrite a past order. */
    const orderData = (addressId: string) => ({
      userId,
      addressId,
      idempotencyKey,
      subtotal: quote.subtotal,
      discountTotal: quote.discount,
      shippingTotal: quote.shipping,
      taxTotal: quote.tax,
      codFee: quote.codFee,
      totalAmount: quote.total,
      couponId,
      couponCode: quote.coupon?.code ?? null,
      items: {
        create: quote.lines.map((line) => ({
          skuId: line.skuId,
          quantity: line.quantity,
          priceSnap: line.unitPrice,
          discount: line.discount,
          taxRate: line.taxRate,
          taxAmount: line.taxAmount,
        })),
      },
    });

    /**
     * Take the coupon for this order. Checkouts opened earlier with it and never
     * paid are closed first, or a once-per-customer code would work on each of
     * them; paying in one of those tabs later is refunded. Then the code is
     * checked again, as the quote's check ran before the customer's lock was held
     * and one of those checkouts may have been paid while we waited for it.
     */
    const claimCoupon = async (tx: Tx) => {
      if (!couponCode || !couponId) return;
      const closed = await tx.order.updateManyAndReturn({
        where: { userId, couponId, status: "PENDING" },
        data: { status: "CANCELLED", cancelledAt: new Date() },
        select: { id: true },
      });
      await tx.orderEvent.createMany({
        data: closed.map(({ id }) => ({
          orderId: id,
          status: "CANCELLED" as const,
          message: "Replaced by a newer checkout with the same coupon.",
        })),
      });
      const again = await evaluateCoupon({ code: couponCode, lines, userId, db: tx });
      if (!again.ok) throw new OrderError(again.error);
    };

    // ---------------------------------------------------------------------
    // Cash on Delivery — confirm immediately, take stock atomically
    // ---------------------------------------------------------------------
    if (paymentMethod === "cod") {
      const order = await prisma.$transaction(async (tx) => {
        await lockCustomer(tx, userId);
        const open = await tx.order.count({
          where: { userId, paymentMethod: COD, status: { in: ["PAID", "PACKED", "SHIPPED"] } },
        });
        if (open >= MAX_OPEN_COD_ORDERS) {
          throw new OrderError(
            `You already have ${open} cash orders on the way. Please pay online for this one.`
          );
        }
        await claimCoupon(tx);

        const short = await takeStock(tx, quote.lines);
        if (short.length > 0) {
          throw new OrderError("An item just went out of stock. Please review your bag.");
        }

        const { id } = await tx.order.create({
          data: {
            ...orderData(await resolveAddress(tx, userId, parsed)),
            status: "PAID",
            paymentMethod: COD,
            events: { create: { status: "PAID", message: "Order placed. Pay in cash on delivery." } },
          },
          select: { id: true },
        });

        if (couponId) {
          const redeemed = await redeemCoupon(tx, {
            couponId,
            userId,
            orderId: id,
            amount: quote.discount,
          });
          if (!redeemed) throw new OrderError("This coupon has been fully redeemed.");
        }
        return (await lockOrder(tx, { id }))!;
      });

      await announceStock(order.items.map((i) => i.sku.product.slug));
      after(() => sendConfirmation(order));
      return NextResponse.json({ cod: true, orderId: order.id, quote });
    }

    // ---------------------------------------------------------------------
    // Razorpay — create gateway order, persist a PENDING order to confirm
    // after the client verify / webhook.
    // ---------------------------------------------------------------------
    const rzpOrder = await getRazorpay().orders.create({
      amount: Math.round(quote.total * 100),
      currency: "INR",
      receipt: `dstyle_${Date.now()}`,
      notes: { userId },
    });

    const orderId = await prisma.$transaction(async (tx) => {
      if (couponId) {
        await lockCustomer(tx, userId);
        await claimCoupon(tx);
      }
      const created = await tx.order.create({
        data: {
          ...orderData(await resolveAddress(tx, userId, parsed)),
          razorpayOrderId: rzpOrder.id,
          events: { create: { status: "PENDING", message: "Order placed. Waiting for payment." } },
        },
        select: { id: true },
      });
      return created.id;
    });

    return NextResponse.json({
      orderId,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      quote,
    });
  } catch (err) {
    // The other half of a double click committed first, and may be the very reason
    // this one ran out of stock. Hand back its order.
    const duplicate = (err as { code?: string })?.code === "P2002";
    if (idempotencyKey && (duplicate || err instanceof OrderError)) {
      const first = await findByKey(idempotencyKey);
      if (first) return replay(first);
    }
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Create order error:", err);
    return NextResponse.json(
      { error: "Could not place your order. Please try again." },
      { status: 500 }
    );
  }
}
