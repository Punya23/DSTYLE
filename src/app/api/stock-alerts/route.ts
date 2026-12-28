import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";

const schema = z.object({
  skuId: z.string().min(1).max(40),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
});

/** "Tell me when it's back." One email per size; `sendBackInStock` uses it up. */
export async function POST(req: NextRequest) {
  // Writes a row and sends nothing now, which is what the newsletter budget is for.
  const limited = await enforceRateLimit(req, "newsletter");
  if (limited) return limited;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }
  const { skuId, email } = parsed.data;

  try {
    const sku = await prisma.sKU.findFirst({
      where: { id: skuId, product: { isVisible: true } },
      select: { stock: true, isActive: true },
    });
    if (!sku) return NextResponse.json({ error: "Size not found." }, { status: 404 });
    if (sku.isActive && sku.stock > 0) {
      return NextResponse.json(
        { error: "Good news: this size is back. Refresh the page to buy it." },
        { status: 409 }
      );
    }

    await prisma.stockAlert.upsert({
      where: { skuId_email: { skuId, email } },
      create: { skuId, email },
      update: {},
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("Stock alert error:", err);
    return NextResponse.json({ error: "Could not save that. Please try again." }, { status: 500 });
  }
}
