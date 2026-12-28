import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import type { OrderStatus } from "@/types";
import { ORDER_STATUS_LABELS, formatDate, orderRef } from "@/lib/account";
import { orderFilter } from "@/lib/admin-orders";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { OrderTrackingCell } from "@/components/admin/OrderTrackingCell";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

const PAGE_SIZE = 50;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const { where, q, status } = orderFilter(params);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const [orders, matching, byStatus] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        createdAt: true,
        status: true,
        paymentMethod: true,
        totalAmount: true,
        carrier: true,
        trackingNumber: true,
        user: { select: { name: true, email: true, phone: true } },
        items: {
          select: {
            id: true,
            quantity: true,
            sku: { select: { size: true, color: true, product: { select: { name: true } } } },
          },
        },
      },
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts = new Map(byStatus.map((row) => [row.status, row._count._all]));
  const pages = Math.max(1, Math.ceil(matching / PAGE_SIZE));

  /** This page's address with some of its parameters changed. */
  const href = (change: { status?: string | null; page?: number }, path = "/admin/orders") => {
    const next = new URLSearchParams();
    const nextStatus = change.status === undefined ? status : change.status;
    if (q) next.set("q", q);
    if (nextStatus) next.set("status", nextStatus);
    if (change.page && change.page > 1) next.set("page", String(change.page));
    const query = next.toString();
    return query ? `${path}?${query}` : path;
  };

  const tabs: { label: string; value: OrderStatus | null; count: number }[] = [
    { label: "All", value: null, count: byStatus.reduce((sum, row) => sum + row._count._all, 0) },
    ...(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((value) => ({
      label: ORDER_STATUS_LABELS[value],
      value,
      count: counts.get(value) ?? 0,
    })),
  ];
  const linkClass =
    "border border-[#e0e0e0] bg-white px-3 py-2 text-[11px] font-sans text-black hover:border-black transition-colors";

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        kicker="Fulfilment"
        title="Orders"
        action={
          // A plain link: it downloads a file, so there is no page to route to.
          <a href={href({}, "/api/admin/orders/export")} className={linkClass}>
            Export CSV
          </a>
        }
      />

      <form action="/admin/orders" className="mb-4 flex max-w-lg gap-2">
        {status && <input type="hidden" name="status" value={status} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Search orders"
          placeholder="Order number, name, email, phone or tracking number"
          className="min-w-0 flex-1 border border-[#e0e0e0] bg-white px-3 py-2 text-[12px] font-sans text-black placeholder:text-[#767676] focus:border-black focus:outline-none"
        />
        <button type="submit" className={linkClass}>
          Search
        </button>
      </form>

      <nav aria-label="Filter by status" className="mb-5 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={href({ status: tab.value })}
            aria-current={tab.value === status ? "page" : undefined}
            className={`px-3 py-1.5 text-[11px] font-sans transition-colors ${
              tab.value === status ? "bg-brand-ink text-white" : "bg-white text-[#666] hover:text-black"
            }`}
          >
            {tab.label} ({tab.count})
          </Link>
        ))}
      </nav>

      <div className="bg-white border border-[#e0e0e0] overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="border-b border-[#e0e0e0]">
            <tr>
              {["Order", "Customer", "Items", "Total", "Status", "Tracking", "Date"].map((h) => (
                <th
                  key={h}
                  className="text-left px-4 py-3 text-[10px] font-sans font-medium tracking-widest uppercase text-[#888888]"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-[12px] font-sans text-[#888888]"
                >
                  {q || status ? "No orders match." : "No orders yet."}
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr
                  key={order.id}
                  className="border-b border-[#f5f5f5] hover:bg-[#f5f5f5] transition-colors"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="text-[11px] font-mono text-black underline underline-offset-2 hover:text-brand-gold-deep transition-colors"
                    >
                      {orderRef(order.id)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-[12px] font-sans font-medium text-black">
                      {order.user.name ?? "Guest"}
                    </p>
                    <p className="text-[10px] font-sans text-[#888888]">
                      {order.user.email ?? order.user.phone}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="space-y-0.5">
                      {order.items.slice(0, 2).map((item) => (
                        <p key={item.id} className="text-[11px] font-sans text-[#888888]">
                          {item.sku.product.name} · {item.sku.size}
                          {item.sku.color ? ` · ${item.sku.color}` : ""} × {item.quantity}
                        </p>
                      ))}
                      {order.items.length > 2 && (
                        <p className="text-[10px] font-sans text-[#888888]">
                          +{order.items.length - 2} more
                        </p>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[12px] font-sans font-medium text-black">
                    {formatPrice(Number(order.totalAmount))}
                    <span className="block text-[10px] font-normal text-[#888888]">
                      {order.paymentMethod ?? "Not paid"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusSelect
                      orderId={order.id}
                      currentStatus={order.status}
                      paymentMethod={order.paymentMethod}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <OrderTrackingCell
                      orderId={order.id}
                      carrier={order.carrier}
                      trackingNumber={order.trackingNumber}
                    />
                  </td>
                  <td className="px-4 py-3 text-[11px] font-sans text-[#888888]">
                    {formatDate(order.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center gap-3">
          {page > 1 && (
            <Link href={href({ page: page - 1 })} className={linkClass}>
              Newer
            </Link>
          )}
          <span className="text-[11px] font-sans text-[#666]">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link href={href({ page: page + 1 })} className={linkClass}>
              Older
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
