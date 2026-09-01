-- Performance: index the Product table's hot filter/sort columns.
--
-- Postgres does not index foreign keys automatically, and `Product` — the
-- single most-queried table in the app (homepage rails, catalogue API,
-- collection pages, related products) — had no index beyond the implicit
-- one on the unique `slug`. Every one of those reads filters `isVisible`,
-- and either sorts by `createdAt` or additionally filters `collectionId`.
-- Invisible at demo-catalogue size (a seq scan over a few dozen rows is
-- already sub-millisecond), but a real cost once the catalogue is large —
-- cheap and safe to add now rather than rediscover under load later.
--
-- NOTE: this database predates `prisma migrate` and has no reliable
-- `_prisma_migrations` history (see the two migrations before this one), so
-- this file is applied by hand rather than by `migrate dev`. Both statements
-- are guarded with IF NOT EXISTS so re-applying them, or replaying this
-- migration after someone baselines the database, is a no-op rather than an
-- error.

CREATE INDEX IF NOT EXISTS "Product_isVisible_collectionId_idx"
    ON "Product" ("isVisible", "collectionId");

CREATE INDEX IF NOT EXISTS "Product_isVisible_createdAt_idx"
    ON "Product" ("isVisible", "createdAt" DESC);
