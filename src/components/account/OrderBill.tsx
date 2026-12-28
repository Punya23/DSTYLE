import { billRows } from "@/lib/pricing";
import { formatPrice } from "@/lib/utils";

/** What an order cost and what went back. Used by the order pages and the invoice. */
export function OrderBill({
  order,
  refunded = 0,
}: {
  order: Parameters<typeof billRows>[0];
  refunded?: number;
}) {
  const row = "flex justify-between gap-4 text-[#666666]";
  return (
    <div className="space-y-1.5 text-[12px] font-sans">
      {billRows(order).map(({ label, amount, included }) => (
        <div key={label} className={row}>
          <span>{label}</span>
          {/* Already inside the prices above, so it must not look like one more charge. */}
          <span>{included ? `(${formatPrice(amount)})` : formatPrice(amount)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-brand-ivory-deep pt-2 text-[13px] font-medium text-brand-ink">
        <span>Total</span>
        <span>{formatPrice(Number(order.totalAmount))}</span>
      </div>
      {refunded > 0 && (
        <div className="flex justify-between gap-4 text-brand-wine">
          <span>Refunded</span>
          <span>{formatPrice(-refunded)}</span>
        </div>
      )}
    </div>
  );
}
