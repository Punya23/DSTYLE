import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { ORDER_STATUS_LABELS } from "@/lib/account";

/** The order list and its CSV export read the same query string through this. */
export function orderFilter(params: { q?: string | null; status?: string | null }): {
  where: Prisma.OrderWhereInput;
  q: string;
  status: OrderStatus | null;
} {
  const q = (params.q ?? "").trim().slice(0, 80);
  const status =
    params.status && params.status in ORDER_STATUS_LABELS ? (params.status as OrderStatus) : null;

  const where: Prisma.OrderWhereInput = status ? { status } : {};
  if (q) {
    // `%` and `_` are wildcards to Postgres, so search for them literally.
    const text = q.replace(/[\\%_]/g, "\\$&");
    const contains = { contains: text, mode: "insensitive" as const };
    where.OR = [
      { id: { endsWith: text.replace(/^#/, "").toLowerCase() } },
      { trackingNumber: contains },
      { user: { OR: [{ email: contains }, { name: contains }, { phone: contains }] } },
      { address: { OR: [{ name: contains }, { phone: contains }] } },
    ];
  }
  return { where, q, status };
}
