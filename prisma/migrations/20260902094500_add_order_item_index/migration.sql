-- Performance: index OrderItem's foreign key to Order.
--
-- `OrderItem` had no index beyond its primary key. Every order detail view,
-- every payment confirmation (`confirmPaidOrder`, run on both the client
-- verify route and the Razorpay webhook), and the admin returns flow load
-- items via `Order`'s `items` relation, which Prisma runs as a second query
-- filtered on `orderId`. Unlike `Product`, this table is append-only and
-- grows faster than order count itself (multiple items per order) — the same
-- "invisible at demo-catalogue size, a real cost once it isn't" issue, just
-- with a steeper growth curve.
--
-- NOTE: this database predates `prisma migrate` and has no reliable
-- `_prisma_migrations` history (see the migrations before
-- `add_product_catalogue_indexes`), so this file is applied by hand rather
-- than by `migrate dev`. Guarded with IF NOT EXISTS so re-applying it, or
-- replaying this migration after someone baselines the database, is a no-op.

CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx"
    ON "OrderItem" ("orderId");
