import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import { formatDateTime, hasInvoice, orderRef, paymentLabel } from "@/lib/account";
import { OrderStatusSelect } from "@/components/admin/OrderStatusSelect";
import { OrderBill } from "@/components/account/OrderBill";
import { OrderMoneyPanel } from "@/components/admin/OrderMoneyPanel";
import { OrderTimelinePanel } from "@/components/admin/OrderTimelinePanel";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import type { OrderStatus } from "@/types";

function getOrder(id: string) {
  return prisma.order.findUnique({
    where: { id },
    include: {
      user: { select: { name: true, email: true, phone: true } },
      address: true,
      items: {
        include: { sku: { include: { product: { select: { name: true, slug: true } } } } },
      },
      events: { orderBy: { createdAt: "desc" } },
      refunds: { orderBy: { createdAt: "asc" } },
    },
  });
}

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [order, session] = await Promise.all([getOrder(id), auth()]);
  if (!order) notFound();

  const refunded = order.refunds.reduce((sum, r) => sum + Number(r.amount), 0);

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        kicker="Fulfilment"
        title={orderRef(order.id)}
        description={`Placed ${formatDateTime(order.createdAt)} · ${paymentLabel(order)}`}
        back={{ href: "/admin/orders", label: "All orders" }}
        action={
          <div className="flex flex-col items-end gap-3">
            <OrderStatusSelect
              orderId={order.id}
              currentStatus={order.status}
              paymentMethod={order.paymentMethod}
            />
            {hasInvoice(order.status) && (
              <Link
                href={`/admin/orders/${order.id}/invoice`}
                className="text-[11px] font-sans underline underline-offset-2 hover:text-brand-gold-deep"
              >
                Invoice
              </Link>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 lg:gap-10">
        <OrderTimelinePanel
          orderId={order.id}
          status={order.status as OrderStatus}
          trackingNumber={order.trackingNumber}
          carrier={order.carrier}
          events={order.events.map((e) => ({
            id: e.id,
            status: e.status as OrderStatus,
            message: e.message,
            location: e.location,
            createdAt: e.createdAt.toISOString(),
          }))}
        />

        <div className="space-y-8">
          <section>
            <h2 className="text-[10px] font-sans font-medium tracking-luxe uppercase text-brand-gold mb-4">
              Items
            </h2>
            <div className="bg-white border border-[#e0e0e0] divide-y divide-[#f2f2f2]">
              {order.items.map((item) => (
                <div key={item.id} className="p-4 flex justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[12px] font-sans font-medium text-black leading-snug">
                      {item.sku.product.name}
                    </p>
                    <p className="text-[11px] font-sans text-[#888888] mt-0.5">
                      {item.sku.size}
                      {item.sku.color ? ` · ${item.sku.color}` : ""} × {item.quantity}
                    </p>
                    {item.cancelledQty > 0 && (
                      <p className="text-[11px] font-sans font-medium text-brand-wine mt-0.5">
                        Do not send {item.cancelledQty} of these. Sold out and
                        refunded
                      </p>
                    )}
                    {Number(item.taxRate) > 0 && (
                      <p className="text-[10px] font-sans text-[#aaa] mt-0.5">
                        GST {Number(item.taxRate)}% · {formatPrice(Number(item.taxAmount))}
                      </p>
                    )}
                  </div>
                  <p className="text-[12px] font-sans text-black shrink-0">
                    {formatPrice(Number(item.priceSnap) * item.quantity)}
                  </p>
                </div>
              ))}

              <div className="p-4">
                <OrderBill order={order} refunded={refunded} />
              </div>
            </div>
          </section>

          <OrderMoneyPanel
            orderId={order.id}
            canPayRefunds={session?.user?.role === "ADMIN"}
            canCheckPayment={Boolean(order.razorpayOrderId) && !order.razorpayPaymentId}
            refunds={order.refunds.map((r) => ({
              id: r.id,
              amount: Number(r.amount),
              method: r.method,
              status: r.status,
              reason: r.reason,
              error: r.error,
              gatewayRefundId: r.gatewayRefundId,
              createdAt: r.createdAt.toISOString(),
            }))}
          />

          <section>
            <h2 className="text-[10px] font-sans font-medium tracking-luxe uppercase text-brand-gold mb-4">
              Customer
            </h2>
            <div className="bg-white border border-[#e0e0e0] p-4 space-y-1">
              <p className="text-[12px] font-sans font-medium text-black">
                {order.user.name ?? "Guest"}
              </p>
              <p className="text-[11px] font-sans text-[#888888]">
                {order.user.email ?? order.user.phone ?? "—"}
              </p>
              <div className="pt-3 text-[11px] font-sans text-[#6b6560] leading-relaxed">
                <p>{order.address.name}</p>
                <p>{order.address.line1}</p>
                {order.address.line2 && <p>{order.address.line2}</p>}
                <p>
                  {order.address.city}, {order.address.state} {order.address.pincode}
                </p>
                <p className="mt-1">{order.address.phone}</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
