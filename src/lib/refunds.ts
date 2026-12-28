import type { Prisma } from "@/generated/prisma/client";
import { OUR_FAULT_REASONS } from "@/lib/account";
import { sendStaffNote } from "@/lib/order-emails";
import { paidForUnits, round2 } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";
import { getRazorpay } from "@/lib/razorpay";
import { formatPrice } from "@/lib/utils";

/**
 * Money going back to customers.
 *
 * Two steps on purpose. `openRefund` writes the debt inside the transaction that
 * caused it (a cancellation, a sold-out line, a return). `payRefund` then talks
 * to the gateway outside any transaction. If the second step fails or the server
 * dies, the row is still there to retry, and nothing is refunded twice: Razorpay
 * is asked first whether it already knows this refund, and refuses a repeat.
 */

type Tx = Prisma.TransactionClient;

interface RefundableOrder {
  id: string;
  totalAmount: unknown;
  razorpayPaymentId: string | null;
}

export interface OpenedRefund {
  id: string;
  amount: number;
  method: "RAZORPAY" | "MANUAL";
}

/** What is still left to give back. The caller must hold the order's row lock. */
export async function refundableBalance(tx: Tx, order: RefundableOrder): Promise<number> {
  const { _sum } = await tx.refund.aggregate({ where: { orderId: order.id }, _sum: { amount: true } });
  return round2(Number(order.totalAmount) - Number(_sum.amount ?? 0));
}

/**
 * Record a refund, never for more than is left on the order. Returns null when
 * there is nothing to give back. Call it only where money was actually taken.
 */
export async function openRefund(
  tx: Tx,
  order: RefundableOrder,
  args: { amount: number; reason: string; returnRequestId?: string }
): Promise<OpenedRefund | null> {
  const amount = Math.min(round2(args.amount), await refundableBalance(tx, order));
  if (amount <= 0) return null;

  const method = order.razorpayPaymentId ? "RAZORPAY" : "MANUAL";
  const { id } = await tx.refund.create({
    data: {
      orderId: order.id,
      returnRequestId: args.returnRequestId,
      amount,
      method,
      reason: args.reason,
    },
    select: { id: true },
  });
  return { id, amount, method };
}

/**
 * The Razorpay SDK rejects with a plain object, not an Error. When the connection
 * drops it resolves with nothing instead, so reading the reply is a TypeError.
 */
function gatewayMessage(err: unknown): string {
  const description = (err as { error?: { description?: unknown } })?.error?.description;
  if (typeof description === "string") return description;
  return err instanceof Error && !(err instanceof TypeError)
    ? err.message
    : "The payment gateway did not respond.";
}

/** Another worker holding the claim for longer than this has died. */
const CLAIM_MS = 2 * 60 * 1000;

/**
 * Send one refund through Razorpay. Safe to call repeatedly and concurrently.
 * Returns true once the gateway has accepted it.
 */
export async function payRefund(refundId: string): Promise<boolean> {
  const claimed = await prisma.refund.updateMany({
    where: {
      id: refundId,
      method: "RAZORPAY",
      status: { in: ["PENDING", "FAILED"] },
      gatewayRefundId: null,
      OR: [{ attemptedAt: null }, { attemptedAt: { lt: new Date(Date.now() - CLAIM_MS) } }],
    },
    data: { attemptedAt: new Date() },
  });
  if (claimed.count !== 1) return false;

  const refund = await prisma.refund.findUniqueOrThrow({
    where: { id: refundId },
    include: { order: { select: { razorpayPaymentId: true } } },
  });

  try {
    const paymentId = refund.order.razorpayPaymentId;
    if (!paymentId) throw new Error("This order has no online payment to refund.");
    const { payments } = getRazorpay();

    // An earlier attempt may have reached Razorpay and lost the reply.
    const known = await payments.fetchMultipleRefund(paymentId);
    const mine = known.items.filter((r) => r.notes?.refundId === refundId);
    const sent =
      mine.find((r) => r.status !== "failed") ??
      (await payments.refund(paymentId, {
        amount: Math.round(Number(refund.amount) * 100),
        // Razorpay refuses a receipt it has seen before, so a lost reply that is
        // not listed yet can't pay twice. A new number only after a real failure.
        receipt: `${refundId}-${mine.length}`,
        notes: { refundId, orderId: refund.orderId },
      }));

    if (sent.status === "failed") throw new Error("The bank rejected this refund.");
    await prisma.refund.update({
      where: { id: refundId },
      data: {
        gatewayRefundId: sent.id,
        status: sent.status === "processed" ? "PROCESSED" : "PENDING",
        error: null,
      },
    });
    return true;
  } catch (err) {
    const message = gatewayMessage(err);
    console.error(`[refund] ${refundId} failed:`, message);
    await prisma.refund.update({
      where: { id: refundId },
      // Clearing the claim lets staff retry at once instead of waiting it out.
      data: { status: "FAILED", error: message.slice(0, 300), attemptedAt: null },
    });
    await sendStaffNote(refund.orderId, "A refund did not go through", [
      `${formatPrice(Number(refund.amount))} could not be sent back: ${message}`,
      "Open the order and press Retry refund.",
    ]);
    return false;
  }
}

/** Razorpay's own verdict on a refund it accepted earlier (webhook or poll). */
export async function settleRefund(gatewayRefundId: string, status: "processed" | "failed") {
  // A refund the gateway failed keeps no gateway id, so Retry can send a new one.
  const data: Prisma.RefundUpdateManyMutationInput =
    status === "processed"
      ? { status: "PROCESSED", error: null }
      : {
          status: "FAILED",
          gatewayRefundId: null,
          attemptedAt: null,
          error: "The bank rejected this refund.",
        };
  await prisma.refund.updateMany({ where: { gatewayRefundId, status: "PENDING" }, data });
}

/**
 * Refund for a return: what was paid for those units after any coupon, plus the
 * delivery charge when the fault was ours. `max` is the most staff may enter.
 */
export function returnRefund(
  order: Parameters<typeof paidForUnits>[0],
  items: { quantity: number; orderItem: Parameters<typeof paidForUnits>[1] }[],
  reason: string
): { suggested: number; max: number } {
  const goods = round2(
    items.reduce((sum, i) => sum + paidForUnits(order, i.orderItem, i.quantity), 0)
  );
  const max = round2(goods + Number(order.shippingTotal));
  return { suggested: OUR_FAULT_REASONS.includes(reason) ? max : goods, max };
}
