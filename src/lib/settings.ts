import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { DEFAULT_STORE_CONFIG, type StoreConfig } from "@/lib/pricing";

/**
 * Store-wide tax and shipping configuration, held in a single row keyed
 * `"default"`.
 */

const SETTINGS_ID = "default";

/**
 * The settings as staff saved them, creating the row on first use. Throws when
 * they can't be read: a bill must never be priced, or cash on delivery allowed,
 * on a guess.
 */
export async function readStoreConfig(): Promise<StoreConfig> {
  const row =
    (await prisma.storeSetting.findUnique({ where: { id: SETTINGS_ID } })) ??
    (await prisma.storeSetting.create({ data: { id: SETTINGS_ID } }));

  return {
    gstEnabled: row.gstEnabled,
    pricesIncludeGst: row.pricesIncludeGst,
    gstLowRate: Number(row.gstLowRate),
    gstHighRate: Number(row.gstHighRate),
    gstSlabThreshold: Number(row.gstSlabThreshold),
    shippingFlat: Number(row.shippingFlat),
    freeShippingThreshold: Number(row.freeShippingThreshold),
    codFee: Number(row.codFee),
    codEnabled: row.codEnabled,
    codMaxOrder: Number(row.codMaxOrder),
  };
}

/**
 * The same, for pages: they fall back to the defaults so the shop still renders.
 *
 * Deliberately NOT behind the Redis cache, despite being read by nearly every
 * page. This is called from Server Components (the announcement bar in the root
 * layout, the product page), and the Upstash client fetches with
 * `cache: "no-store"`, which opts the calling route out of static rendering;
 * from the root layout that meant every page in the site. See the header comment
 * in `src/lib/cache.ts`.
 *
 * Nothing is lost by it. Those pages are prerendered on a revalidation window, so
 * the query runs once per window rather than once per visitor, and React's
 * `cache()` still dedupes it within one render.
 */
export const getStoreConfig = cache(async (): Promise<StoreConfig> => {
  try {
    return await readStoreConfig();
  } catch (err) {
    console.error("[settings] could not be read, showing defaults:", err);
    return DEFAULT_STORE_CONFIG;
  }
});

export async function updateStoreConfig(patch: Partial<StoreConfig>): Promise<StoreConfig> {
  await prisma.storeSetting.upsert({
    where: { id: SETTINGS_ID },
    update: patch,
    create: { id: SETTINGS_ID, ...patch },
  });
  // The storefront's prerendered copies are refreshed by the `revalidatePath`
  // calls in the settings route.
  return readStoreConfig();
}
