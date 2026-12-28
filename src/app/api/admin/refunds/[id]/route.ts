import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { payRefund } from "@/lib/refunds";
import { formatPrice } from "@/lib/utils";

const schema = z.object({
  /** Bank or UPI reference of a refund paid by hand. */
  reference: z.string().trim().max(80).optional(),
});

/**
 * Finish a refund. Online ones are sent to Razorpay again; cash ones are marked
 * as paid, with the transfer reference on the customer's timeline.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Only an admin can pay refunds." }, { status: 403 });
  }

  const body = schema.safeParse(await req.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { id } = await params;
  try {
    const refund = await prisma.refund.findUnique({
      where: { id },
      include: { order: { select: { status: true } } },
    });
    if (!refund) return NextResponse.json({ error: "Refund not found" }, { status: 404 });

    if (refund.method === "RAZORPAY") {
      if (await payRefund(id)) return NextResponse.json({ ok: true });
      const { status, error } = await prisma.refund.findUniqueOrThrow({ where: { id } });
      return NextResponse.json(
        { error: status === "FAILED" ? (error ?? "The refund failed.") : "This refund is already on its way." },
        { status: 409 }
      );
    }

    const reference = body.data.reference;
    const done = await prisma.$transaction(async (tx) => {
      const { count } = await tx.refund.updateMany({
        where: { id, status: { not: "PROCESSED" } },
        data: { status: "PROCESSED" },
      });
      if (count === 1) {
        await tx.orderEvent.create({
          data: {
            orderId: refund.orderId,
            status: refund.order.status,
            message: `Refund of ${formatPrice(Number(refund.amount))} sent${reference ? ` (reference ${reference})` : ""}.`,
          },
        });
      }
      return count === 1;
    });
    return done
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: "This refund is already marked as paid." }, { status: 409 });
  } catch (err) {
    console.error("Refund error:", err);
    return NextResponse.json({ error: "Could not update the refund." }, { status: 500 });
  }
}
