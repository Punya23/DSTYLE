import Link from "next/link";
import type { ReturnStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import {
  RETURN_STATUS_LABELS,
  RETURN_STATUS_VARIANT,
  RETURN_TRANSITIONS,
  formatDate,
  orderRef,
  paymentLabel,
} from "@/lib/account";
import { returnRefund } from "@/lib/refunds";
import { ReturnActions } from "@/components/admin/ReturnActions";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Badge } from "@/components/ui/badge";

const OPEN = (Object.keys(RETURN_TRANSITIONS) as ReturnStatus[]).filter(
  (status) => RETURN_TRANSITIONS[status].length > 0
);
/** ponytail: no paging. Open returns fit a page; the closed tab shows the latest. */
const LIMIT = 100;

export default async function AdminReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  const closed = (await searchParams).show === "closed";
  const returns = await prisma.returnRequest.findMany({
    where: { status: closed ? { notIn: OPEN } : { in: OPEN } },
    // Longest waiting first while there is work to do.
    orderBy: { createdAt: closed ? "desc" : "asc" },
    take: LIMIT,
    include: {
      order: true,
      user: { select: { name: true, email: true } },
      items: {
        include: {
          orderItem: { include: { sku: { include: { product: { select: { name: true } } } } } },
        },
      },
    },
  });

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader kicker="After-sales" title="Returns" />

      <nav aria-label="Filter returns" className="mb-5 flex gap-2">
        {[
          { label: "Open", href: "/admin/returns", active: !closed },
          { label: "Closed", href: "/admin/returns?show=closed", active: closed },
        ].map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`px-3 py-1.5 text-[11px] font-sans transition-colors ${
              tab.active ? "bg-brand-ink text-white" : "bg-white text-[#666] hover:text-black"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {returns.length === 0 && (
        <p className="border border-[#e0e0e0] bg-white px-4 py-12 text-center text-[12px] font-sans text-[#888888]">
          {closed ? "No closed returns." : "No returns waiting."}
        </p>
      )}

      <div className="space-y-4">
        {returns.map((request) => {
          const { suggested, max } = returnRefund(request.order, request.items, request.reason);
          return (
            <article
              key={request.id}
              id={request.id}
              className="border border-[#e0e0e0] bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="text-[12px] font-sans text-black">
                    <Link
                      href={`/admin/orders/${request.orderId}`}
                      className="font-mono underline underline-offset-2 hover:text-brand-gold-deep"
                    >
                      {orderRef(request.orderId)}
                    </Link>{" "}
                    · {request.user.name ?? request.user.email} · {paymentLabel(request.order)}
                  </p>
                  {request.items.map((line) => (
                    <p key={line.id} className="text-[12px] font-sans text-[#6b6560]">
                      {line.orderItem.sku.product.name} · {line.orderItem.sku.size}
                      {line.orderItem.sku.color ? ` · ${line.orderItem.sku.color}` : ""} ×{" "}
                      {line.quantity}
                    </p>
                  ))}
                  <p className="text-[12px] font-sans text-black">
                    {request.reason}
                    {request.comment ? `: “${request.comment}”` : ""}
                  </p>
                  {request.staffNote && (
                    <p className="text-[12px] font-sans text-[#6b6560]">We said: {request.staffNote}</p>
                  )}
                  <p className="text-[11px] font-sans text-[#888888]">
                    Raised {formatDate(request.createdAt)}
                    {request.pickupAt &&
                      ` · Pickup ${formatDate(request.pickupAt)}${request.carrier ? `, ${request.carrier}` : ""}${request.trackingNumber ? ` ${request.trackingNumber}` : ""}`}
                  </p>
                </div>
                <div className="text-right">
                  <Badge variant={RETURN_STATUS_VARIANT[request.status]}>
                    {RETURN_STATUS_LABELS[request.status]}
                  </Badge>
                  <p className="mt-2 text-[12px] font-sans text-black">
                    {request.refundAmount !== null
                      ? `Refunded ${formatPrice(Number(request.refundAmount))}`
                      : !closed && `Refund ${formatPrice(suggested)}`}
                  </p>
                </div>
              </div>

              <ReturnActions
                // A new status brings a new set of defaults.
                key={request.status}
                returnId={request.id}
                status={request.status}
                pickupAt={request.pickupAt?.toISOString().slice(0, 10) ?? ""}
                carrier={request.carrier ?? ""}
                trackingNumber={request.trackingNumber ?? ""}
                suggestedRefund={suggested}
                maxRefund={max}
                damaged={request.reason === "Damaged or defective"}
              />
            </article>
          );
        })}
      </div>
    </div>
  );
}
