import { revalidatePath } from "next/cache";
import { invalidate } from "@/lib/cache";

/**
 * Call after ANY write that changes what the storefront shows: content, price,
 * media, or stock. Clears both caching layers: `revalidatePath` for the
 * prerendered HTML, `invalidate` for the shared Redis copy of `/api/products`
 * (see `lib/cache.ts` for why that second layer exists).
 *
 * Orders, cancellations and returns pass the slugs they touched, so a sale
 * re-renders one product page. Admin edits pass nothing and clear them all,
 * because a changed piece also appears in its siblings' "You may also like".
 */
export async function refreshStorefront(slugs?: string[]) {
  revalidatePath("/");
  revalidatePath("/collections");
  revalidatePath("/collections/[slug]", "page");
  if (slugs) {
    for (const slug of new Set(slugs)) revalidatePath(`/products/${slug}`);
  } else {
    revalidatePath("/products/[slug]", "page");
  }
  await invalidate("products");
  await invalidate("collections");
}
