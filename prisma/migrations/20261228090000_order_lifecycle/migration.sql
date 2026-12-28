-- Order lifecycle: refunds, line-level cancellation, return pickups, COD
-- limits, back-in-stock alerts, review moderation, and the indexes the order
-- lists need once there is real history behind them.
--
-- Additive only: no column is dropped, renamed or made stricter, so the version
-- of the app that is live today keeps working while this runs and the new
-- version can be deployed afterwards. Run it BEFORE deploying the new code.
--
-- As with the earlier migrations, this database has no reliable
-- `_prisma_migrations` history, so the file is applied by hand and every
-- statement is guarded: running it twice is a no-op.

-- If a table is busy, give up instead of making every shopper queue behind this.
-- Nothing is half-applied that matters: just run the file again.
SET lock_timeout = '5s';

DO $$ BEGIN
  CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "RefundMethod" AS ENUM ('RAZORPAY', 'MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "passwordChangedAt" TIMESTAMP(3);

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "codFee" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentCheckedAt" TIMESTAMP(3);

ALTER TABLE "OrderItem" ADD COLUMN IF NOT EXISTS "cancelledQty" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "ReturnRequest" ADD COLUMN IF NOT EXISTS "pickupAt" TIMESTAMP(3);
ALTER TABLE "ReturnRequest" ADD COLUMN IF NOT EXISTS "carrier" TEXT;
ALTER TABLE "ReturnRequest" ADD COLUMN IF NOT EXISTS "trackingNumber" TEXT;
ALTER TABLE "ReturnRequest" ADD COLUMN IF NOT EXISTS "staffNote" TEXT;

ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "codEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "StoreSetting" ADD COLUMN IF NOT EXISTS "codMaxOrder" DECIMAL(10,2) NOT NULL DEFAULT 0;

ALTER TABLE "Review" ADD COLUMN IF NOT EXISTS "isHidden" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "Refund" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "returnRequestId" TEXT,
  "amount" DECIMAL(10,2) NOT NULL,
  "method" "RefundMethod" NOT NULL,
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "reason" TEXT NOT NULL,
  "gatewayRefundId" TEXT,
  "error" TEXT,
  "attemptedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Refund_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Refund_orderId_fkey" FOREIGN KEY ("orderId")
    REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Refund_returnRequestId_fkey" FOREIGN KEY ("returnRequestId")
    REFERENCES "ReturnRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Refund_returnRequestId_key" ON "Refund" ("returnRequestId");
CREATE UNIQUE INDEX IF NOT EXISTS "Refund_gatewayRefundId_key" ON "Refund" ("gatewayRefundId");
CREATE INDEX IF NOT EXISTS "Refund_orderId_idx" ON "Refund" ("orderId");
CREATE INDEX IF NOT EXISTS "Refund_status_idx" ON "Refund" ("status");

CREATE TABLE IF NOT EXISTS "StockAlert" (
  "id" TEXT NOT NULL,
  "skuId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockAlert_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockAlert_skuId_fkey" FOREIGN KEY ("skuId")
    REFERENCES "SKU"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "StockAlert_skuId_email_key" ON "StockAlert" ("skuId", "email");

-- A repeated click or a retried request must find the first order, not make a second.
CREATE UNIQUE INDEX IF NOT EXISTS "Order_idempotencyKey_key" ON "Order" ("idempotencyKey");

-- Admin list, dashboard and CSV export all read newest-first; the account page
-- reads one customer's orders newest-first. The composite also covers every
-- lookup the old single-column "Order_userId_idx" served, so that one goes.
CREATE INDEX IF NOT EXISTS "Order_createdAt_idx" ON "Order" ("createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Order_status_createdAt_idx" ON "Order" ("status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Order_userId_createdAt_idx" ON "Order" ("userId", "createdAt" DESC);
DROP INDEX IF EXISTS "Order_userId_idx";
DROP INDEX IF EXISTS "Order_status_idx";

-- Unindexed foreign key: top sellers, "has this piece ever sold", and the
-- delivered-purchase check behind reviews all walk SKU -> OrderItem.
CREATE INDEX IF NOT EXISTS "OrderItem_skuId_idx" ON "OrderItem" ("skuId");

RESET lock_timeout;
