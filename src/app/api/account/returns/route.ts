import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isReturnEligible } from "@/lib/account";
import { sendStaffNote } from "@/lib/order-emails";
import { OrderError, lockOrder } from "@/lib/orders";
import { returnRequestSchema as bodySchema } from "@/lib/account-schemas";

/** Raise a return request for part or all of a delivered order. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  }

  let data;
  try {
    data = bodySchema.parse(await req.json());
  } catch (err) {
    const message = err instanceof z.ZodError ? err.issues[0]?.message : "Invalid request";
    return NextResponse.json({ error: message ?? "Invalid request" }, { status: 400 });
  }

  const userId = session.user.id;

  try {
    const request = await prisma.$transaction(async (tx) => {
      // Locked, so two submits of the same form can't both pass the
      // "one return per order" check.
      const order = await lockOrder(tx, { id: data.orderId });
      if (!order || order.userId !== userId) throw new OrderError("Order not found.", 404);

      const returns = await tx.returnRequest.findMany({
        where: { orderId: order.id },
        select: { status: true },
      });
      if (!isReturnEligible(order, returns)) {
        throw new OrderError(
          returns.some((r) => r.status !== "CANCELLED")
            ? "This order already has a return request."
            : "This order is outside the return window."
        );
      }

      // Every line must belong to this order, and you can't return more than you
      // received — both are checked here; the form is only a convenience.
      const byId = new Map(order.items.map((item) => [item.id, item]));
      for (const line of data.items) {
        const item = byId.get(line.orderItemId);
        if (!item) throw new OrderError("That item isn't part of this order.", 400);
        if (line.quantity > item.quantity - item.cancelledQty) {
          throw new OrderError("You can't return more units than you received.", 400);
        }
      }

      return tx.returnRequest.create({
        data: {
          orderId: order.id,
          userId,
          reason: data.reason,
          comment: data.comment?.trim() ? data.comment.trim() : null,
          items: {
            create: data.items.map((line) => ({
              orderItemId: line.orderItemId,
              quantity: line.quantity,
            })),
          },
        },
        select: { id: true, status: true },
      });
    });

    after(() =>
      sendStaffNote(data.orderId, "A customer asked for a return", [
        `Reason: ${data.reason}.`,
        data.comment,
      ])
    );
    return NextResponse.json({ request }, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Create return error:", err);
    return NextResponse.json({ error: "Could not raise this return." }, { status: 500 });
  }
}
