import { NextRequest, NextResponse } from "next/server";
import { OrderError, cancelOrder, checkPayment } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { getRazorpay } from "@/lib/razorpay";
import { payRefund, settleRefund } from "@/lib/refunds";

/**
 * Hourly upkeep, run by the schedule in vercel.json. Catches what the normal
 * paths missed: payments whose browser closed before confirming, unpaid orders
 * nobody will come back to, and refunds the gateway turned away.
 *
 * Every step is safe to repeat or to overlap with another run, and one bad order
 * never stops the rest.
 */
export const maxDuration = 60;

const HOUR = 60 * 60 * 1000;
/** Long enough to finish paying: the payment sheet itself closes after 15 minutes. */
const SETTLE_MS = HOUR / 2;
/** An unpaid order is closed after this. */
const ABANDON_MS = 24 * HOUR;
/** A cancelled order is still watched this long for a payment that arrives late. */
const LATE_PAYMENT_MS = 7 * 24 * HOUR;
const BATCH = 40;

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    if (!secret) console.error("[cron] CRON_SECRET is not set, refusing to run.");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  const report = { paid: 0, closed: 0, refunded: 0, failed: 0 };
  const attempt = async (label: string, work: () => Promise<void>) => {
    try {
      await work();
    } catch (err) {
      report.failed += 1;
      console.error(`[cron] ${label}:`, err);
    }
  };

  // Refunds first: money already owed must not wait behind a slow payment check.
  const refunds = await prisma.refund.findMany({
    where: {
      method: "RAZORPAY",
      OR: [
        { status: "PENDING" },
        // Usually a low Razorpay balance, which a day of sales fixes.
        { status: "FAILED", updatedAt: { lt: new Date(now - 6 * HOUR) } },
      ],
    },
    orderBy: { updatedAt: "asc" },
    take: BATCH,
    select: { id: true, gatewayRefundId: true },
  });
  for (const refund of refunds) {
    await attempt(`refund ${refund.id}`, async () => {
      if (!refund.gatewayRefundId) {
        if (await payRefund(refund.id)) report.refunded += 1;
        return;
      }
      // To the back of the queue, whatever the answer.
      await prisma.refund.update({ where: { id: refund.id }, data: { updatedAt: new Date() } });
      const { status } = await getRazorpay().refunds.fetch(refund.gatewayRefundId);
      if (status === "processed" || status === "failed") {
        await settleRefund(refund.gatewayRefundId, status);
      }
    });
  }

  const unpaid = await prisma.order.findMany({
    where: {
      razorpayPaymentId: null,
      razorpayOrderId: { not: null },
      createdAt: { lt: new Date(now - SETTLE_MS) },
      OR: [
        { status: "PENDING" },
        { status: "CANCELLED", createdAt: { gt: new Date(now - LATE_PAYMENT_MS) } },
      ],
    },
    // Least recently checked first, so a long queue is worked through in turns.
    orderBy: { paymentCheckedAt: { sort: "asc", nulls: "first" } },
    take: BATCH,
    select: { id: true, status: true, createdAt: true },
  });
  for (const order of unpaid) {
    await attempt(`order ${order.id}`, async () => {
      // Throws when Razorpay can't be reached, so an order is only ever closed
      // on a definite "not paid".
      if (await checkPayment(order.id)) {
        report.paid += 1;
      } else if (order.status === "PENDING" && order.createdAt.getTime() < now - ABANDON_MS) {
        try {
          await cancelOrder(order.id, { role: "system" });
          report.closed += 1;
        } catch (err) {
          if (!(err instanceof OrderError)) throw err; // just paid, or just cancelled by someone
        }
      }
    });
  }

  return NextResponse.json(report);
}
