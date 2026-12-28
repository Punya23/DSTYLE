import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { COMPANY, formattedAddress } from "@/lib/company";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import { formatDate, hasInvoice, invoiceNumber, orderRef, paymentLabel } from "@/lib/account";
import { OrderBill } from "@/components/account/OrderBill";
import { PrintButton } from "@/components/account/PrintButton";

/**
 * Printable invoice. `#invoice` is the only thing that survives the print
 * stylesheet, so the storefront nav, footer and account sidebar don't end up
 * on the page the customer saves as PDF.
 */
const PRINT_CSS = `
@media print {
  /* Gone, not just invisible: hidden boxes still take up paper. */
  body *:not(:has(#invoice), #invoice, #invoice *) { display: none !important; }
  body :has(#invoice) { display: contents !important; }
  #invoice { padding: 24px !important; border: 0 !important; }
}
`;

/**
 * `where` is the access rule: the customer's page passes their user id, so an
 * invoice id alone never opens somebody else's.
 */
export async function InvoiceView({
  where,
  back,
}: {
  where: Prisma.OrderWhereInput;
  back: { href: string; label: string };
}) {
  const order = await prisma.order.findFirst({
    where,
    include: {
      address: true,
      user: { select: { name: true, email: true, phone: true } },
      items: {
        include: {
          sku: { include: { product: { select: { name: true, hsnCode: true } } } },
        },
      },
      refunds: { select: { amount: true } },
    },
  });

  if (!order) notFound();

  if (!hasInvoice(order.status)) {
    return (
      <div className="border border-brand-ivory-deep bg-white p-6">
        <p className="text-[12px] font-sans text-[#666666]">
          No invoice exists for this order yet — it is raised once payment is confirmed.
        </p>
        <Link
          href={back.href}
          className="link-reveal mt-4 inline-block text-[10px] font-sans tracking-luxe uppercase text-brand-ink transition-colors hover:text-brand-gold-deep"
        >
          {back.label}
        </Link>
      </div>
    );
  }

  const refunded = order.refunds.reduce((sum, r) => sum + Number(r.amount), 0);

  return (
    <div className="space-y-6">
      <style>{PRINT_CSS}</style>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={back.href}
          className="text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark transition-colors hover:text-brand-gold-deep"
        >
          ← {back.label}
        </Link>
        <PrintButton />
      </div>

      <article id="invoice" className="border border-brand-ivory-deep bg-white p-8">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-brand-ivory-deep pb-6">
          <div>
            <p className="font-display italic text-2xl text-brand-ink">Dstyle</p>
            <p className="mt-1 text-[11px] font-sans text-brand-grey-dark">{COMPANY.legalName}</p>
            <p className="max-w-[260px] text-[11px] font-sans text-brand-grey-dark">{formattedAddress()}</p>
            {COMPANY.gstin && (
              <p className="text-[11px] font-sans text-brand-grey-dark">GSTIN {COMPANY.gstin}</p>
            )}
          </div>
          <div className="text-right">
            <h2 className="text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">Invoice</h2>
            <p className="font-mono text-[13px] text-brand-ink">{invoiceNumber(order)}</p>
            <p className="mt-1 text-[11px] font-sans text-brand-grey-dark">
              {formatDate(order.createdAt)}
            </p>
            <p className="font-mono text-[11px] text-brand-grey-dark">Order {orderRef(order.id)}</p>
          </div>
        </header>

        <div className="grid gap-6 border-b border-brand-ivory-deep py-6 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">
              Billed to
            </p>
            <p className="text-[12px] font-sans text-brand-ink">{order.user.name ?? "—"}</p>
            <p className="text-[12px] font-sans text-[#666666]">{order.user.email}</p>
            {order.user.phone && (
              <p className="text-[12px] font-sans text-[#666666]">{order.user.phone}</p>
            )}
          </div>
          <div>
            <p className="mb-2 text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">
              Shipped to
            </p>
            <address className="text-[12px] font-sans not-italic leading-relaxed text-[#666666]">
              {order.address.name}
              <br />
              {order.address.line1}
              {order.address.line2 ? (
                <>
                  <br />
                  {order.address.line2}
                </>
              ) : null}
              <br />
              {order.address.city}, {order.address.state} {order.address.pincode}
              <br />
              {order.address.phone}
            </address>
          </div>
        </div>

        <table className="w-full py-6 text-left">
          <thead>
            <tr className="border-b border-brand-ivory-deep">
              <th className="py-3 text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">
                Item
              </th>
              <th className="py-3 text-right text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">
                Qty
              </th>
              <th className="py-3 text-right text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">
                Unit
              </th>
              <th className="py-3 text-right text-[10px] font-sans tracking-luxe uppercase text-brand-grey-dark">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id} className="border-b border-brand-ivory-deep last:border-0">
                <td className="py-3 text-[12px] font-sans text-brand-ink">
                  {item.sku.product.name}
                  <span className="block text-[11px] text-brand-grey-dark">
                    Size {item.sku.size}
                    {item.sku.color ? ` · ${item.sku.color}` : ""} · {item.sku.skuCode}
                    {item.sku.product.hsnCode ? ` · HSN ${item.sku.product.hsnCode}` : ""}
                    {Number(item.taxRate) > 0
                      ? ` · GST ${Number(item.taxRate)}% ${formatPrice(Number(item.taxAmount))}`
                      : ""}
                  </span>
                </td>
                <td className="py-3 text-right text-[12px] font-sans text-[#666666]">
                  {item.quantity}
                </td>
                <td className="py-3 text-right text-[12px] font-sans text-[#666666]">
                  {formatPrice(Number(item.priceSnap))}
                </td>
                <td className="py-3 text-right text-[12px] font-sans text-brand-ink">
                  {formatPrice(Number(item.priceSnap) * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto max-w-[260px] border-t border-brand-ivory-deep pt-4">
          <OrderBill order={order} refunded={refunded} />
          <p className="pt-2 text-[11px] font-sans text-brand-grey-dark">
            {paymentLabel(order)}
            {order.razorpayPaymentId ? ` · ${order.razorpayPaymentId}` : ""}
          </p>
        </div>

        <footer className="mt-8 border-t border-brand-ivory-deep pt-4 text-[11px] font-sans text-brand-grey-dark">
          Thank you for shopping with Dstyle. For anything at all, reply to your order email and
          we&apos;ll take care of it.
        </footer>
      </article>
    </div>
  );
}
