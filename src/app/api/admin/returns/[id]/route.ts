import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RETURN_STATUS_LABELS, RETURN_TRANSITIONS, formatDate } from "@/lib/account";
import { auth } from "@/lib/auth";
import { refundSentence, sendReturnEmail } from "@/lib/order-emails";
import { OrderError, lockOrder } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import { openRefund, payRefund, refundableBalance, returnRefund, type OpenedRefund } from "@/lib/refunds";
import { announceStock, returnStock } from "@/lib/stock";
import { formatPrice } from "@/lib/utils";

const schema = z
  .object({
    status: z.enum(["APPROVED", "REJECTED", "PICKED_UP", "RECEIVED", "REFUNDED"]).optional(),
    /** Courier collection. Can be set or moved at any point before it happens. */
    pickupAt: z.coerce.date().nullable().optional(),
    carrier: z.string().trim().max(60).optional(),
    trackingNumber: z.string().trim().max(60).optional(),
    /** Shown to the customer. Required when saying no. */
    staffNote: z.string().trim().max(300).optional(),
    refundAmount: z.number().positive().optional(),
    /** False for a damaged piece that must not go back on sale. */
    restock: z.boolean().default(true),
  })
  .refine((b) => b.status !== "REJECTED" || Boolean(b.staffNote), {
    message: "Tell the customer why the return is declined.",
  })
  .refine(
    (b) =>
      b.status ||
      b.pickupAt !== undefined ||
      b.carrier !== undefined ||
      b.trackingNumber !== undefined ||
      b.staffNote,
    { message: "Nothing to update" }
  );

/** Staff-side progression of a return request. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.role || !["ADMIN", "STAFF"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = schema.parse(await req.json());

    const found = await prisma.returnRequest.findUnique({ where: { id }, select: { orderId: true } });
    if (!found) return NextResponse.json({ error: "Return not found" }, { status: 404 });

    const { request, order, refund, restocked, moved } = await prisma.$transaction(async (tx) => {
      // The order's lock covers its returns and refunds too, so two staff
      // pressing Refund together, or a customer cancelling, run in turn.
      const order = (await lockOrder(tx, { id: found.orderId }))!;
      const before = await tx.returnRequest.findUniqueOrThrow({
        where: { id },
        include: { items: { include: { orderItem: true } } },
      });

      const next = body.status;
      if (next && !RETURN_TRANSITIONS[before.status].includes(next)) {
        throw new OrderError(
          next === "REFUNDED"
            ? "Mark the pieces as received before refunding them."
            : `A return that is ${RETURN_STATUS_LABELS[before.status].toLowerCase()} can't be marked ${RETURN_STATUS_LABELS[next].toLowerCase()}.`
        );
      }

      let refund: OpenedRefund | null = null;
      const restocked: string[] = [];

      if (next === "REFUNDED") {
        const { suggested, max } = returnRefund(order, before.items, before.reason);
        const amount = body.refundAmount ?? suggested;
        const cap = Math.min(max, await refundableBalance(tx, order));
        if (amount > cap) {
          throw new OrderError(
            `The most this return can be refunded is ${formatPrice(cap)}, which is what was paid for it.`,
            400
          );
        }
        refund = await openRefund(tx, order, {
          amount,
          reason: `Return: ${before.reason}`,
          returnRequestId: id,
        });

        if (body.restock) {
          await returnStock(
            tx,
            before.items.map((i) => ({ skuId: i.orderItem.skuId, quantity: i.quantity }))
          );
          restocked.push(...before.items.map((i) => i.orderItem.skuId));
        }

        // A refund only ends the ORDER when nothing the customer received is
        // left with them. Otherwise one returned piece would wipe the whole
        // order out of revenue reporting.
        const returned = await tx.returnItem.groupBy({
          by: ["orderItemId"],
          where: {
            returnRequest: { orderId: order.id, OR: [{ status: "REFUNDED" }, { id }] },
          },
          _sum: { quantity: true },
        });
        const units = new Map(returned.map((r) => [r.orderItemId, r._sum.quantity ?? 0]));
        const all = order.items.every((i) => (units.get(i.id) ?? 0) + i.cancelledQty >= i.quantity);
        if (all) await tx.order.update({ where: { id: order.id }, data: { status: "REFUNDED" } });
        await tx.orderEvent.create({
          data: {
            orderId: order.id,
            status: all ? "REFUNDED" : order.status,
            message: `Return accepted. Refund of ${formatPrice(refund?.amount ?? 0)}.`,
          },
        });
      }

      const request = await tx.returnRequest.update({
        where: { id },
        data: {
          status: next,
          pickupAt: body.pickupAt,
          carrier: body.carrier === undefined ? undefined : body.carrier || null,
          trackingNumber: body.trackingNumber === undefined ? undefined : body.trackingNumber || null,
          staffNote: body.staffNote || undefined,
          refundAmount: refund?.amount,
          resolvedAt: next === "REFUNDED" || next === "REJECTED" ? new Date() : undefined,
        },
      });

      const pickupMoved = request.pickupAt?.getTime() !== before.pickupAt?.getTime();
      return { request, order, refund, restocked, moved: Boolean(next) || pickupMoved };
    });

    if (restocked.length > 0) {
      await announceStock(order.items.map((i) => i.sku.product.slug), restocked);
    }
    if (refund) after(() => payRefund(refund.id));
    after(async () => {
      if (!moved) return;

      const pickup =
        request.pickupAt &&
        `${request.carrier || "Our courier"} will collect it on ${formatDate(request.pickupAt)}. Please keep it packed with its tags on.`;
      const heading: Record<typeof request.status, string> = {
        REQUESTED: "Your pickup is booked.",
        APPROVED: "Your return is approved.",
        PICKED_UP: "Your return has been collected.",
        RECEIVED: "Your return has reached us.",
        REFUNDED: "Your return is complete.",
        REJECTED: "We couldn't accept your return.",
        CANCELLED: "Your return was cancelled.",
      };
      await sendReturnEmail(order, heading[request.status], [
        request.status === "APPROVED" && (pickup || "We will write again with a pickup date."),
        request.status === "RECEIVED" && "We are checking the pieces and will refund you next.",
        refund && refundSentence(refund.amount, refund.method),
        body.staffNote,
      ]);
    });

    return NextResponse.json({ request });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof z.ZodError || err instanceof SyntaxError) {
      const message = err instanceof z.ZodError ? err.issues[0]?.message : null;
      return NextResponse.json({ error: message ?? "Invalid request" }, { status: 400 });
    }
    console.error("Update return error:", err);
    return NextResponse.json({ error: "Failed to update return" }, { status: 500 });
  }
}
