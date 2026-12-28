import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { productSchema, productScalars } from "@/lib/product-schema";
import { announceStock } from "@/lib/stock";
import { refreshStorefront } from "@/lib/storefront-revalidate";

/** Shown to staff as it is written. */
class EditConflict extends Error {}

function isAdmin(role: string | undefined) {
  return role === "ADMIN" || role === "STAFF";
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Same omission as the collection GET in the sibling route — /api/admin/* is
  // outside the proxy matcher, so this is the only gate there is.
  const session = await auth();
  if (!isAdmin(session?.user?.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  try {
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        videos: { orderBy: { sortOrder: "asc" } },
        skus: { orderBy: [{ sortOrder: "asc" }, { size: "asc" }] },
        collection: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!product) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ product });
  } catch {
    return NextResponse.json({ error: "Failed to fetch product" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!isAdmin(session?.user?.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = await req.json();
    const data = productSchema.parse(body);

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: { ...productScalars(data), slug: data.slug },
      });

      // Every size of this piece, held in the order checkout takes them, so an
      // edit and a sale run one after the other instead of deadlocking. NO KEY,
      // so a checkout adding order lines that point at these rows need not wait.
      const rows = await tx.$queryRaw<{ id: string; stock: number }[]>`
        SELECT "id", "stock" FROM "SKU" WHERE "productId" = ${id} ORDER BY "id" FOR NO KEY UPDATE`;
      const stockNow = new Map(rows.map((r) => [r.id, r.stock]));

      // Upsert SKUs: update existing, create new ones
      for (const [i, sku] of data.skus.entries()) {
        const fields = {
          size: sku.size,
          color: sku.color ?? null,
          price: sku.price,
          skuCode: sku.skuCode,
          isActive: sku.isActive,
          lowStockAt: sku.lowStockAt,
          sortOrder: sku.sortOrder || i,
        };
        if (!sku.id) {
          await tx.sKU.create({ data: { productId: id, stock: sku.stock, ...fields } });
          continue;
        }

        const current = stockNow.get(sku.id);
        if (current === undefined) {
          throw new EditConflict(`${sku.size} no longer exists. Reload the page and try again.`);
        }
        // The form holds the stock from when it was opened. Unless staff changed
        // it, leave the live number alone; if they did but pieces have sold
        // since, ask again rather than putting sold units back on sale.
        const stockEdited = sku.stock !== sku.stockWas;
        if (stockEdited && sku.stockWas !== current) {
          throw new EditConflict(
            `${sku.size} now has ${current} in stock, not ${sku.stockWas ?? "what this form shows"}. Reload the page and try again.`
          );
        }
        await tx.sKU.update({
          where: { id: sku.id },
          data: stockEdited ? { ...fields, stock: sku.stock } : fields,
        });
      }

      // Variants the admin removed from the form. A SKU that appears on a past
      // order can't be deleted without breaking that order's history, so it is
      // retired instead: zero stock and inactive, which the storefront already
      // treats as unbuyable. Only rows from before this save count: the sizes just
      // created above have no id in the form and would look removed.
      const keptIds = data.skus.map((s) => s.id).filter(Boolean) as string[];
      const removed = await tx.sKU.findMany({
        where: { id: { in: rows.map((r) => r.id), notIn: keptIds } },
        select: { id: true, _count: { select: { orderItems: true } } },
      });
      for (const sku of removed) {
        if (sku._count.orderItems > 0) {
          await tx.sKU.update({
            where: { id: sku.id },
            data: { isActive: false, stock: 0 },
          });
        } else {
          await tx.sKU.delete({ where: { id: sku.id } });
        }
      }

      // Replace media (nothing references these rows, safe to recreate)
      await tx.productImage.deleteMany({ where: { productId: id } });
      if (data.images.length > 0) {
        await tx.productImage.createMany({
          data: data.images.map((img, i) => ({
            productId: id,
            url: img.url,
            altText: img.altText ?? null,
            kind: img.kind,
            sortOrder: i,
            isPrimary: img.isPrimary,
          })),
        });
      }

      await tx.productVideo.deleteMany({ where: { productId: id } });
      if (data.videos.length > 0) {
        await tx.productVideo.createMany({
          data: data.videos.map((video, i) => ({
            productId: id,
            url: video.url,
            publicId: video.publicId ?? null,
            posterUrl: video.posterUrl ?? null,
            kind: video.kind,
            durationSec: video.durationSec ?? null,
            sortOrder: i,
          })),
        });
      }
    });

    // A size can come back through more stock, its switch, or the piece itself
    // being shown again. Only the ones really available send an email.
    await announceStock(undefined, data.skus.flatMap((s) => s.id ?? []));
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof EditConflict) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message ?? "Invalid data", issues: err.issues },
        { status: 400 }
      );
    }
    if ((err as { code?: string })?.code === "P2002") {
      return NextResponse.json(
        { error: "That SKU code or page address is already used by another product." },
        { status: 409 }
      );
    }
    console.error("Update product error:", err);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;

  try {
    // Soft delete: hide from store instead of hard delete to preserve order history
    await prisma.product.update({
      where: { id },
      data: { isVisible: false },
    });
    await refreshStorefront();
    return NextResponse.json({ success: true });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    console.error("Delete product error:", err);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}
