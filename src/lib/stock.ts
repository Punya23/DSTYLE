import { after } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { sendBackInStockEmail } from "@/lib/order-emails";
import { variantLabel } from "@/lib/utils";
import { refreshStorefront } from "@/lib/storefront-revalidate";

type Tx = Prisma.TransactionClient;

export interface StockLine {
  skuId: string;
  quantity: number;
}

/** Every caller locks SKUs in the same order, so two orders can never deadlock. */
const inLockOrder = <T extends StockLine>(lines: T[]): T[] =>
  [...lines].sort((a, b) => (a.skuId < b.skuId ? -1 : 1));

/** Take each line out of stock, whole or not at all. Returns the lines that fell short. */
export async function takeStock<T extends StockLine>(tx: Tx, lines: T[]): Promise<T[]> {
  const short: T[] = [];
  for (const line of inLockOrder(lines)) {
    const { count } = await tx.sKU.updateMany({
      where: { id: line.skuId, stock: { gte: line.quantity } },
      data: { stock: { decrement: line.quantity } },
    });
    if (count !== 1) short.push(line);
  }
  return short;
}

export async function returnStock(tx: Tx, lines: StockLine[]): Promise<void> {
  for (const line of inLockOrder(lines)) {
    if (line.quantity <= 0) continue;
    await tx.sKU.update({
      where: { id: line.skuId },
      data: { stock: { increment: line.quantity } },
    });
  }
}

/**
 * Run after the transaction that moved stock has committed: shoppers see the new
 * availability, and anyone waiting for a size that came back is told.
 */
export async function announceStock(slugs?: string[], restockedSkuIds: string[] = []) {
  await refreshStorefront(slugs);
  if (restockedSkuIds.length > 0) after(() => sendBackInStock(restockedSkuIds));
}

async function sendBackInStock(skuIds: string[]) {
  try {
    // Deleting is the claim: two restocks at once can't both email the same person.
    const waiting = await prisma.$queryRaw<
      { email: string; size: string; color: string | null; name: string; slug: string }[]
    >`
      DELETE FROM "StockAlert" a
      USING "SKU" s, "Product" p
      WHERE a."skuId" = s."id" AND p."id" = s."productId"
        AND s."id" = ANY(${skuIds}) AND s."stock" > 0 AND s."isActive" AND p."isVisible"
      RETURNING a."email", s."size", s."color", p."name", p."slug"
    `;
    for (const alert of waiting) await sendBackInStockEmail({ ...alert, size: variantLabel(alert) });
  } catch (err) {
    console.error("[stock] back-in-stock emails failed:", err);
  }
}
