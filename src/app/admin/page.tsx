import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import { RevenueAreaChart, HorizontalBars } from "@/components/admin/AdminCharts";
import { AdminInsights } from "@/components/admin/AdminInsights";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { formatDate } from "@/lib/account";
import { PAID, revenueByDay, topSellers } from "@/lib/sales-stats";
import type { OrderStatus } from "@/types";

const STATUS_ORDER: OrderStatus[] = [
  "PENDING", "PAID", "PACKED", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED",
];
const DAYS = 14;

const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** Throws when the database can't be read: zeros would look like real figures. */
async function getDashboardStats() {
  const [totalProducts, lowStockSkus, lowStockCount, recentOrders, statusGroups, revenue14, topProducts, revenueAgg] =
    await Promise.all([
      prisma.product.count({ where: { isVisible: true } }),
      prisma.sKU.findMany({
        where: { stock: { gt: 0, lte: 5 } },
        include: { product: { select: { name: true } } },
        take: 10,
      }),
      // Full low-stock count — the list above is capped at 10 for the alerts
      // panel, so the stat card must count separately or it under-reports.
      prisma.sKU.count({ where: { stock: { gt: 0, lte: 5 } } }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 6,
        include: { user: { select: { name: true, email: true } }, items: { select: { id: true } } },
      }),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
      revenueByDay(DAYS),
      topSellers(5),
      prisma.order.aggregate({ where: { status: { in: PAID } }, _sum: { totalAmount: true } }),
    ]);

  // Orders by status (only non-zero, canonical order)
  const statusCount = new Map(statusGroups.map((g) => [g.status, g._count._all]));
  const statusData = STATUS_ORDER.filter((s) => (statusCount.get(s) ?? 0) > 0).map((s) => ({
    label: titleCase(s),
    value: statusCount.get(s) ?? 0,
  }));

  const totalOrders = statusGroups.reduce((s, g) => s + g._count._all, 0);
  const paidOrders = statusGroups.filter((g) => PAID.includes(g.status as OrderStatus)).reduce((s, g) => s + g._count._all, 0);

  return {
    totalProducts,
    lowStockSkus,
    lowStockCount,
    recentOrders,
    revenueByDay: revenue14,
    statusData,
    topProducts,
    totalOrders,
    paidOrders,
    revenue: Number(revenueAgg._sum.totalAmount ?? 0),
  };
}

export default async function AdminDashboard() {
  const s = await getDashboardStats();

  const cards = [
    { label: "Total Revenue", value: formatPrice(s.revenue), sub: "Paid orders, before refunds" },
    { label: "Orders", value: String(s.totalOrders), sub: `${s.paidOrders} paid` },
    { label: "Active Products", value: String(s.totalProducts), sub: "Visible on store" },
    { label: "Low Stock SKUs", value: String(s.lowStockCount), sub: "Need restocking", alert: s.lowStockCount > 0 },
  ];

  return (
    <div className="p-6 lg:p-8">
      <AdminPageHeader kicker="Overview" title="Dashboard" />

      {/* AI insights — reads the live metrics and briefs the owner */}
      <AdminInsights />

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {cards.map((c) => (
          <div
            key={c.label}
            className={`bg-white p-5 border ${c.alert ? "border-brand-wine/30" : "border-brand-ivory-deep"}`}
          >
            <p className="text-[10px] font-sans tracking-luxe uppercase text-[#999] mb-2">{c.label}</p>
            <p className={`font-display text-3xl ${c.alert ? "text-brand-wine" : "text-brand-ink"}`}>{c.value}</p>
            <p className="text-[11px] font-sans text-[#999] mt-1">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <Panel title="Revenue" sub="Last 14 days" className="lg:col-span-2">
          <RevenueAreaChart data={s.revenueByDay} />
        </Panel>
        <Panel title="Orders by Status">
          <HorizontalBars data={s.statusData} unit="" />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <Panel title="Top Sellers" sub="Units sold">
          <HorizontalBars data={s.topProducts} unit="" />
        </Panel>

        <Panel title="Recent Orders" className="lg:col-span-2">
          {s.recentOrders.length === 0 ? (
            <Empty>No orders yet.</Empty>
          ) : (
            <div className="divide-y divide-brand-ivory-deep">
              {s.recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="text-[12px] font-sans font-medium text-brand-ink">
                      {order.user.name ?? order.user.email ?? "Guest"}
                    </p>
                    <p className="text-[10px] font-sans text-[#999]">
                      {formatDate(order.createdAt)} · {order.items.length} item(s)
                    </p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <StatusPill status={order.status as OrderStatus} />
                    <p className="text-[12px] font-sans font-medium text-brand-ink w-20 text-right">
                      {formatPrice(Number(order.totalAmount))}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Low stock */}
      <Panel
        title="Low Stock Alerts"
        sub={s.lowStockCount > s.lowStockSkus.length ? `Showing ${s.lowStockSkus.length} of ${s.lowStockCount}` : undefined}
        action={<Link href="/admin/inventory" className="text-[10px] font-sans tracking-luxe uppercase text-brand-gold hover:underline">Manage</Link>}
      >
        {s.lowStockSkus.length === 0 ? (
          <Empty>All stock levels are healthy.</Empty>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1">
            {s.lowStockSkus.map((sku) => (
              <div key={sku.id} className="flex items-center justify-between py-2 border-b border-brand-ivory-deep">
                <div>
                  <p className="text-[12px] font-sans font-medium text-brand-ink">{sku.product.name}</p>
                  <p className="text-[10px] font-sans text-[#999]">{sku.skuCode} · Size {sku.size}</p>
                </div>
                <span className="text-[11px] font-sans font-semibold text-brand-wine">{sku.stock} left</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function Panel({
  title, sub, action, className, children,
}: {
  title: string; sub?: string; action?: React.ReactNode; className?: string; children: React.ReactNode;
}) {
  return (
    <div className={`bg-white border border-brand-ivory-deep p-5 ${className ?? ""}`}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[11px] font-sans font-semibold tracking-luxe uppercase text-brand-ink">{title}</h2>
          {sub && <p className="text-[10px] font-sans text-[#aaa] mt-0.5">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[12px] font-sans text-[#999] py-4">{children}</p>;
}

function StatusPill({ status }: { status: OrderStatus }) {
  const paid = PAID.includes(status);
  const cls = status === "CANCELLED" || status === "REFUNDED"
    ? "text-brand-wine bg-brand-wine/8"
    : status === "PENDING"
      ? "text-[#8a6d1a] bg-[#f6efd6]"
      : paid
        ? "text-[#3f6b45] bg-[#e6f0e6]"
        : "text-[#888] bg-brand-ivory-deep";
  return (
    <span className={`text-[9px] font-sans font-medium tracking-[0.15em] uppercase px-2 py-0.5 ${cls}`}>
      {titleCase(status)}
    </span>
  );
}
