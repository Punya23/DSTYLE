import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { announceStock } from "@/lib/stock";

/**
 * Stock is the usual edit; `isActive` is the manual kill-switch for pulling a
 * size that still has units on the shelf. Zero stock already disables a size
 * on its own, so that case needs no flag.
 */
const schema = z
  .object({
    stock: z.number().int().min(0).optional(),
    /** The stock on the screen being edited. Required with `stock`. */
    expectedStock: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
    lowStockAt: z.number().int().min(0).optional(),
  })
  .refine(
    (b) => b.stock !== undefined || b.isActive !== undefined || b.lowStockAt !== undefined,
    { message: "Nothing to update" }
  )
  .refine((b) => b.stock === undefined || b.expectedStock !== undefined, {
    message: "Send the stock you are changing from as well.",
  });

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ skuId: string }> }
) {
  const session = await auth();
  if (!session?.user || !["ADMIN", "STAFF"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { skuId } = await params;
    const body = await req.json();
    const { expectedStock, ...data } = schema.parse(body);

    // Only if nothing sold since the page was opened. Writing the number
    // blindly would put units back on sale that a customer already bought.
    const { count } = await prisma.sKU.updateMany({
      where: { id: skuId, ...(data.stock !== undefined ? { stock: expectedStock } : {}) },
      data,
    });
    const sku = await prisma.sKU.findUnique({ where: { id: skuId } });
    if (!sku) return NextResponse.json({ error: "Size not found" }, { status: 404 });
    if (count === 0) {
      return NextResponse.json(
        { error: `Stock is now ${sku.stock}. Check it and save again.`, stock: sku.stock },
        { status: 409 }
      );
    }

    await announceStock(undefined, [skuId]);

    return NextResponse.json({ success: true, sku });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid stock value" },
        { status: 400 }
      );
    }
    console.error("Inventory update error:", err);
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}
