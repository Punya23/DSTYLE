import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { evaluateCoupon } from "@/lib/coupons";
import { computeQuote, type Quote, type QuoteLine } from "@/lib/pricing";
import { readStoreConfig } from "@/lib/settings";
import { formatPrice, variantLabel } from "@/lib/utils";

/**
 * Server-authoritative cart pricing. The client sends nothing but SKU ids and
 * quantities; prices, tax attributes, stock and coupon validity are all read
 * back from the database here. Both `/api/cart/quote` and order creation call
 * this, so the number shown in the drawer is the number that gets charged.
 */

export interface RequestedItem {
  skuId: string;
  quantity: number;
}

export type HydratedSku = {
  id: string;
  size: string;
  color: string | null;
  stock: number;
  isActive: boolean;
  price: Prisma.Decimal;
  product: {
    id: string;
    name: string;
    collectionId: string | null;
    isVisible: boolean;
    priceIncludesGst: boolean;
    gstRate: Prisma.Decimal | null;
    gstExempt: boolean;
  };
};

export interface StockProblem {
  skuId: string;
  name: string;
  size: string;
  /** How many are actually purchasable right now. 0 = gone. */
  available: number;
}

export interface CartQuoteResult {
  quote: Quote;
  lines: QuoteLine[];
  /** Lines that can't be fulfilled at the requested quantity. */
  problems: StockProblem[];
  /** Why a submitted coupon was rejected. Null when it applied or none sent. */
  couponError: string | null;
  couponId: string | null;
  /** Why this bag can't be paid for in cash. Null when it can. */
  codBlocked: string | null;
}

const skuInclude = {
  product: {
    select: {
      id: true,
      name: true,
      collectionId: true,
      isVisible: true,
      priceIncludesGst: true,
      gstRate: true,
      gstExempt: true,
    },
  },
} as const;

async function loadSkus(items: RequestedItem[]): Promise<HydratedSku[]> {
  if (items.length === 0) return [];
  return (await prisma.sKU.findMany({
    where: { id: { in: items.map((i) => i.skuId) } },
    include: skuInclude,
  })) as HydratedSku[];
}

function toQuoteLine(sku: HydratedSku, quantity: number): QuoteLine {
  return {
    skuId: sku.id,
    productId: sku.product.id,
    collectionId: sku.product.collectionId,
    unitPrice: Number(sku.price),
    quantity,
    priceIncludesGst: sku.product.priceIncludesGst,
    gstRate: sku.product.gstRate == null ? null : Number(sku.product.gstRate),
    gstExempt: sku.product.gstExempt,
  };
}

export interface BuildCartQuoteInput {
  items: RequestedItem[];
  couponCode?: string | null;
  userId?: string | null;
  paymentMethod?: "razorpay" | "cod";
}

/**
 * Price a cart. Missing SKUs are dropped (with a problem entry) rather than
 * throwing, so the drawer can show "this piece is no longer available"
 * alongside a correct total for everything else.
 */
export async function buildCartQuote({
  items: requested,
  couponCode = null,
  userId = null,
  paymentMethod = "razorpay",
}: BuildCartQuoteInput): Promise<CartQuoteResult> {
  // One line per size. The same size sent twice would otherwise be checked
  // against stock twice, each time for only part of what is being bought.
  const wanted = new Map<string, number>();
  for (const { skuId, quantity } of requested) {
    wanted.set(skuId, (wanted.get(skuId) ?? 0) + quantity);
  }
  const items = [...wanted].map(([skuId, quantity]) => ({ skuId, quantity }));

  const [config, skus] = await Promise.all([readStoreConfig(), loadSkus(items)]);

  const lines: QuoteLine[] = [];
  const problems: StockProblem[] = [];

  for (const item of items) {
    const sku = skus.find((s) => s.id === item.skuId);
    if (!sku) {
      problems.push({ skuId: item.skuId, name: "This piece", size: "—", available: 0 });
      continue;
    }

    // A size is unbuyable when it's out of stock, has been pulled by staff, or
    // belongs to a piece staff have taken off the store. An old bag, or a saved
    // link to the API, still knows its id.
    const available = sku.isActive && sku.product.isVisible ? sku.stock : 0;
    if (available <= 0) {
      problems.push({
        skuId: sku.id,
        name: sku.product.name,
        size: variantLabel(sku),
        available: 0,
      });
      continue;
    }
    if (available < item.quantity) {
      problems.push({
        skuId: sku.id,
        name: sku.product.name,
        size: variantLabel(sku),
        available,
      });
    }

    // Price whatever we can actually ship.
    const quantity = Math.min(item.quantity, available);
    lines.push(toQuoteLine(sku, quantity));
  }

  let applied = null;
  let couponError: string | null = null;
  let couponId: string | null = null;

  if (couponCode && lines.length > 0) {
    const result = await evaluateCoupon({ code: couponCode, lines, userId });
    if (result.ok) {
      applied = result.applied;
      couponId = result.couponId;
    } else {
      couponError = result.error;
    }
  }

  const quote = computeQuote({ lines, config, coupon: applied, paymentMethod });
  const overCashLimit = config.codMaxOrder > 0 && quote.total > config.codMaxOrder;

  return {
    quote,
    codBlocked: !config.codEnabled
      ? "Cash on delivery isn't available right now. Please pay online."
      : overCashLimit
        ? `Cash on delivery is available up to ${formatPrice(config.codMaxOrder)}. Please pay online for this order.`
        : null,
    lines,
    problems,
    couponError,
    couponId,
  };
}
