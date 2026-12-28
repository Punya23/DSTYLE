import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { OrderError, cancelOrder } from "@/lib/orders";
import { enforceRateLimit } from "@/lib/rate-limit";

/** A customer cancelling their own order, within the published 24-hour window. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  }
  const limited = await enforceRateLimit(req, "write", session.user.id);
  if (limited) return limited;

  try {
    const { id } = await params;
    const { refundAmount } = await cancelOrder(id, { role: "customer", userId: session.user.id });
    return NextResponse.json({ ok: true, refundAmount });
  } catch (err) {
    if (err instanceof OrderError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Cancel order error:", err);
    return NextResponse.json(
      { error: "Could not cancel your order. Please try again." },
      { status: 500 }
    );
  }
}
