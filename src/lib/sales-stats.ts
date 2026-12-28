import { Prisma } from "@/generated/prisma/client";
import { STORE_TIME_ZONE } from "@/lib/account";
import { prisma } from "@/lib/prisma";
import type { OrderStatus } from "@/types";

/** Orders that count as a sale. */
export const PAID: OrderStatus[] = ["PAID", "PACKED", "SHIPPED", "DELIVERED"];

const paid = Prisma.sql`o."status"::text IN (${Prisma.join(PAID)})`;

/** Best sellers by units that were really sold. Added up in Postgres, not in memory. */
export function topSellers(limit = 5): Promise<{ label: string; value: number }[]> {
  return prisma.$queryRaw`
    SELECT p."name" AS "label", SUM(sold.units)::int AS "value"
    FROM (
      SELECT i."skuId", SUM(i."quantity" - i."cancelledQty") AS units
      FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
      WHERE ${paid}
      GROUP BY i."skuId"
    ) sold
    JOIN "SKU" s ON s."id" = sold."skuId"
    JOIN "Product" p ON p."id" = s."productId"
    GROUP BY p."id"
    HAVING SUM(sold.units) > 0
    ORDER BY 2 DESC, 1
    LIMIT ${limit}`;
}

/**
 * One row per day, oldest first, today last, empty days included. Days are the
 * store's, not the server's: Vercel runs in UTC, where an order placed at 2am in
 * Mumbai still belongs to yesterday.
 */
export function revenueByDay(days: number): Promise<{ label: string; revenue: number }[]> {
  return prisma.$queryRaw`
    SELECT to_char(d.day, 'FMDD Mon') AS "label", COALESCE(sales.revenue, 0)::float8 AS "revenue"
    FROM (
      SELECT (now() AT TIME ZONE ${STORE_TIME_ZONE})::date - n AS day
      FROM generate_series(0, ${days - 1}::int) n
    ) d
    LEFT JOIN (
      SELECT (o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${STORE_TIME_ZONE})::date AS day,
             SUM(o."totalAmount") AS revenue
      FROM "Order" o
      WHERE ${paid}
        -- One day of slack for the time zone. The join drops the extra.
        AND o."createdAt" >= (now() AT TIME ZONE 'UTC') - make_interval(days => ${days + 1}::int)
      GROUP BY 1
    ) sales ON sales.day = d.day
    ORDER BY d.day`;
}
