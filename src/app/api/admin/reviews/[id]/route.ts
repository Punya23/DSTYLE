import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({ isHidden: z.boolean() });

/** Take a review off the product page, or put it back. Nothing is deleted. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.role || !["ADMIN", "STAFF"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { id } = await params;
  try {
    const review = await prisma.review.update({
      where: { id },
      data: parsed.data,
      select: { isHidden: true, product: { select: { slug: true } } },
    });
    revalidatePath(`/products/${review.product.slug}`);
    return NextResponse.json({ ok: true, isHidden: review.isHidden });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }
    console.error("Moderate review error:", err);
    return NextResponse.json({ error: "Could not update the review." }, { status: 500 });
  }
}
