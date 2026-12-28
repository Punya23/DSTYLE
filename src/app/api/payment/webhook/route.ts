import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { applyPayment } from "@/lib/orders";
import { settleRefund } from "@/lib/refunds";

/**
 * Only the fields this handler acts on. The signature check above is the real
 * gate — this schema exists so a shape change on Razorpay's side surfaces as a
 * clean 400 rather than an `undefined` reaching `applyPayment`.
 */
const payloadSchema = z.object({
  event: z.string(),
  payload: z
    .object({
      payment: z
        .object({
          entity: z
            .object({
              id: z.string().min(1),
              order_id: z.string().min(1),
              method: z.string().optional(),
            })
            .optional(),
        })
        .optional(),
      refund: z.object({ entity: z.object({ id: z.string().min(1) }) }).optional(),
    })
    .optional(),
});

/**
 * Razorpay webhook (secondary, server-to-server confirmation path). Verifies
 * the RAW body against the webhook secret and idempotently confirms the order.
 * This backs up the client verify route in case the browser closes before the
 * `handler` fires.
 *
 * Configure in the Razorpay dashboard: URL `/api/payment/webhook`, events
 * `payment.captured`, `refund.processed` and `refund.failed`, secret =
 * RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const parsed = payloadSchema.safeParse(
    (() => {
      try {
        return JSON.parse(rawBody);
      } catch {
        return null;
      }
    })()
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { event, payload } = parsed.data;
  const payment = payload?.payment?.entity;
  const refund = payload?.refund?.entity;

  try {
    if (event === "payment.captured" && payment) {
      await applyPayment(payment.order_id, payment.id, payment.method);
    } else if (refund && (event === "refund.processed" || event === "refund.failed")) {
      await settleRefund(refund.id, event === "refund.processed" ? "processed" : "failed");
    }
  } catch (err) {
    // A 500 makes Razorpay deliver it again. Both handlers are safe to repeat.
    console.error(`Webhook ${event} error:`, err);
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
