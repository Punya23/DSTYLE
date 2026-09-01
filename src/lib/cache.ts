import { redis } from "@/lib/redis";

/**
 * Read-through cache over Redis for data that is read constantly and written
 * rarely: the collection list and catalogue pages.
 *
 * This sits *below* Next.js's own caching rather than replacing it. Next's cache
 * is per-deployment and per-region; this one is shared, so a catalogue change
 * made in the admin panel can be invalidated everywhere at once instead of
 * waiting out a revalidation window in each region.
 *
 * With no Redis configured every call degrades to invoking `fn` directly, so
 * nothing here is load-bearing for correctness.
 *
 * ---------------------------------------------------------------------------
 * ROUTE HANDLERS ONLY. Do not call this from a Server Component.
 *
 * `@upstash/redis` issues its REST call with `cache: "no-store"`, and a
 * `no-store` fetch during prerender opts that route out of static rendering.
 * Because the nav and the store config are read from the ROOT LAYOUT, calling
 * this from a Server Component made *every page on the site* dynamic — not
 * gradually, but the instant `UPSTASH_REDIS_REST_URL` was set. Verified by
 * building with the variables present: `/`, `/about`, `/faq`, `/collections`
 * and `/products/[slug]` all flipped from prerendered to `ƒ`.
 *
 * That is the worst possible failure shape, because provisioning Upstash is
 * itself a launch requirement — the cache you added to survive traffic would
 * have silently deleted the static rendering that actually does it.
 *
 * Server Components should call Prisma directly and let Next's full-route cache
 * (`export const revalidate`) do the caching; a page rendered once per
 * revalidation window has nothing left for Redis to save.
 * ---------------------------------------------------------------------------
 */

const PREFIX = "dstyle:cache";

/** TTLs in seconds. Deliberately short — invalidation is best-effort, not exact. */
export const TTL = {
  /** Collections change on the order of weeks. */
  collections: 600,
  /** Catalogue pages change whenever the admin edits a product. */
  products: 120,
} as const;

/** Namespaces, so a targeted invalidation doesn't have to know every key. */
export type CacheNamespace = "collections" | "products";

function fullKey(namespace: CacheNamespace, key: string): string {
  return `${PREFIX}:${namespace}:${key}`;
}

/**
 * In-flight `fn()` calls, keyed by the same full cache key. Collapses
 * concurrent misses into one query instead of one-per-request.
 *
 * Without this, a burst of concurrent requests that lands exactly on a cold
 * key — the moment a TTL lapses, or right after an admin edit calls
 * `invalidate()` — each see the same miss and each run `fn()` themselves,
 * multiplying load on Postgres by however many requests were in that burst.
 * A load test that simulated a few hundred distinct concurrent shoppers hitting
 * an uncached catalogue query reproduced exactly this: every request still
 * succeeded, but queued behind the connection pool for several seconds each.
 * Per-process only — it doesn't coordinate across serverless instances — but
 * Fluid Compute routes concurrent requests onto the same warm instance
 * whenever it can, so this is exactly the traffic shape it protects against.
 */
const inFlight = new Map<string, Promise<unknown>>();

function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;

  const promise = fn().finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

/**
 * Return the cached value for `key`, or compute it with `fn`, store it, and
 * return that.
 *
 * A Redis failure is logged and swallowed: a cache that is down must degrade to
 * a slower request, never a failed one.
 */
export async function cached<T>(
  namespace: CacheNamespace,
  key: string,
  ttlSec: number,
  fn: () => Promise<T>
): Promise<T> {
  const k = fullKey(namespace, key);
  const client = redis();
  if (!client) return dedupe(k, fn);

  try {
    const hit = await client.get<T>(k);
    // `null` is ambiguous — it means both "missing" and "cached null" — so null
    // results are simply never served from cache. None of the callers cache one.
    if (hit !== null && hit !== undefined) return hit;
  } catch (err) {
    console.error(`[cache] read failed for ${k}:`, err);
    return dedupe(k, fn);
  }

  const value = await dedupe(k, fn);

  try {
    await client.set(k, value, { ex: ttlSec });
  } catch (err) {
    // The caller already has its answer; a failed write only costs a future miss.
    console.error(`[cache] write failed for ${k}:`, err);
  }

  return value;
}

/**
 * Drop every key in a namespace. Call after an admin write so the storefront
 * doesn't serve the old catalogue for the rest of the TTL.
 *
 * Uses SCAN rather than KEYS — KEYS blocks the Redis server for the duration of
 * the scan, which on a shared serverless instance affects every other caller.
 */
export async function invalidate(namespace: CacheNamespace): Promise<void> {
  const client = redis();
  if (!client) return;

  const pattern = `${PREFIX}:${namespace}:*`;

  try {
    let cursor = "0";
    do {
      const [next, keys] = await client.scan(cursor, { match: pattern, count: 200 });
      cursor = String(next);
      if (keys.length) await client.del(...keys);
    } while (cursor !== "0");
  } catch (err) {
    // Stale-until-TTL is an acceptable failure mode; a thrown error inside an
    // admin save is not.
    console.error(`[cache] invalidate failed for ${pattern}:`, err);
  }
}
