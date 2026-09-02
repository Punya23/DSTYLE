import { revalidatePath } from "next/cache";
import { invalidate } from "@/lib/cache";

/**
 * Call after ANY admin write that changes what the storefront shows for a
 * product — content, price, media, or stock. Clears both caching layers:
 * `revalidatePath` for this deployment's prerendered HTML, `invalidate` for
 * the shared Redis copy of `/api/products` (see `lib/cache.ts` for why that
 * second layer exists and can't be skipped).
 *
 * Originally lived inline in the product create/update routes, and stock
 * edits — which change `SKU.stock`/`isActive`, both served straight off the
 * cached `/api/products` payload — quietly never called it. A shopper could
 * see (and attempt to buy) a piece an admin had just marked out of stock for
 * up to the cache's TTL. One shared function so every write path that touches
 * a product or its variants goes through the same refresh.
 */
export async function refreshStorefront() {
  revalidatePath("/");
  revalidatePath("/collections");
  // Product pages are prerendered on a revalidation window (see `revalidate`
  // in `app/products/[slug]/page.tsx`). Passing "page" clears every slug under
  // the dynamic segment — the piece itself, plus the related-products rail on
  // its collection siblings.
  revalidatePath("/products/[slug]", "page");
  await invalidate("products");
  await invalidate("collections");
}
