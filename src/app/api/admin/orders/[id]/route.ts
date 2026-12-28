import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ORDER_STATUS_LABELS, ORDER_TRANSITIONS } from "@/lib/account";
import { auth } from "@/lib/auth";
import {
  OrderError,
  announceDelivery,
  announceDispatch,
  cancelOrder,
  checkPayment,
  lockOrder,
} from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

const schema = z
  .object({
    status: z
      .enum(["PENDING", "PAID", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"])
      .optional(),
    trackingNumber: z.string().trim().max(60).optional(),
    carrier: z.string().trim().max(60).optional(),
    /** Free-text line appended to the customer-visible tracking timeline. */
    note: z.string().trim().max(200).optional(),
    location: z.string().trim().max(120).optional(),
  })
  .refine(
    (body) =>
      Boolean(body.status) ||
      body.trackingNumber !== undefined ||
      body.carrier !== undefined ||
      Boolean(body.note),
    { message: "Nothing to update" }
  );

const isStaff = (role: string | undefined) => role === "ADMIN" || role === "STAFF";

function errorResponse(err: unknown, fallback: string) {
  if (err instanceof OrderError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof z.ZodError || err instanceof SyntaxError) {
    const message = err instanceof z.ZodError ? err.issues[0]?.message : null;
    return NextResponse.json({ error: message ?? "Invalid request" }, { status: 400 });
  }
  console.error(`${fallback}:`, err);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!isStaff(session?.user?.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = schema.parse(await req.json());

    if (body.status === "CANCELLED") {
      const { refundAmount } = await cancelOrder(id, { role: "staff" }, body.note);
      return NextResponse.json({ ok: true, refundAmount });
    }

    const { before, after } = await prisma.$transaction(async (tx) => {
      const before = await lockOrder(tx, { id });
      if (!before) throw new OrderError("Order not found", 404);

      const next = body.status && body.status !== before.status ? body.status : null;
      if (next && !ORDER_TRANSITIONS[before.status].includes(next)) {
        throw new OrderError(
          before.status === "PENDING"
            ? "This order hasn't been paid. Use Check payment to ask Razorpay."
            : next === "REFUNDED"
              ? "Refunds are made from the Returns page, or by cancelling the order."
              : `A ${ORDER_STATUS_LABELS[before.status].toLowerCase()} order can't be marked ${ORDER_STATUS_LABELS[next].toLowerCase()}.`
        );
      }
      if (next === "SHIPPED" && before.status === "DELIVERED") {
        const returns = await tx.returnRequest.count({ where: { orderId: id } });
        if (returns > 0) throw new OrderError("This order has a return, so it was delivered.");
      }

      const data: Prisma.OrderUpdateInput = {};
      if (body.trackingNumber !== undefined) data.trackingNumber = body.trackingNumber || null;
      if (body.carrier !== undefined) data.carrier = body.carrier || null;
      if (next) {
        data.status = next;
        // The customer's timeline and the return window read these. Stepping
        // back after a mis-click clears the date it had stamped.
        if (next === "SHIPPED") {
          data.shippedAt = before.shippedAt ?? new Date();
          data.deliveredAt = null;
        } else {
          if (next === "PACKED" || next === "PAID") data.shippedAt = null;
          if (next === "DELIVERED") data.deliveredAt = new Date();
        }
      }
      await tx.order.update({ where: { id }, data });

      // One timeline row per real transition, plus one for any standalone note
      // (e.g. "Held at the hub, delivery retried tomorrow").
      if (next || body.note) {
        await tx.orderEvent.create({
          data: {
            orderId: id,
            status: next ?? before.status,
            message: body.note || null,
            location: body.location || null,
          },
        });
      }
      return { before, after: (await lockOrder(tx, { id }))! };
    });

    const shippedNow = after.status === "SHIPPED" && (before.status === "PAID" || before.status === "PACKED");
    const trackingAdded =
      after.status === "SHIPPED" &&
      Boolean(after.trackingNumber) &&
      after.trackingNumber !== before.trackingNumber;
    if (shippedNow || trackingAdded) announceDispatch(after);
    if (after.status === "DELIVERED" && before.status === "SHIPPED") announceDelivery(after);

    return NextResponse.json({ ok: true, status: after.status });
  } catch (err) {
    return errorResponse(err, "Failed to update order");
  }
}

/** "Check payment": ask Razorpay whether an unpaid order was paid after all. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!isStaff(session?.user?.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  try {
    const result = await checkPayment(id);
    return NextResponse.json({
      paid: Boolean(result),
      message: !result
        ? "Razorpay has no payment for this order."
        : result.ok
          ? "Payment found. The order is confirmed."
          : result.notice,
    });
  } catch (err) {
    return errorResponse(err, "Could not reach Razorpay. Please try again.");
  }
}
