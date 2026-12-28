"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/account";
import { formatPrice } from "@/lib/utils";

export interface RefundRow {
  id: string;
  amount: number;
  method: "RAZORPAY" | "MANUAL";
  status: "PENDING" | "PROCESSED" | "FAILED";
  reason: string;
  error: string | null;
  gatewayRefundId: string | null;
  createdAt: string;
}

/** Refunds on an order and what staff still has to do about them. */
export function OrderMoneyPanel({
  orderId,
  refunds,
  canPayRefunds,
  canCheckPayment,
}: {
  orderId: string;
  refunds: RefundRow[];
  canPayRefunds: boolean;
  /** An online order with no payment on record. */
  canCheckPayment: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const post = async (key: string, url: string, body: object = {}) => {
    setBusy(key);
    setMessage("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      setMessage(json.error ?? json.message ?? "Done.");
    } catch {
      setMessage("Could not reach the server. Please try again.");
    } finally {
      setBusy(null);
      router.refresh();
    }
  };

  const markPaid = (refund: RefundRow) => {
    const reference = window.prompt(
      `Confirm you have sent ${formatPrice(refund.amount)} to the customer. Bank or UPI reference (optional):`
    );
    // Cancel returns null; an empty reference is still a confirmation.
    if (reference !== null) void post(refund.id, `/api/admin/refunds/${refund.id}`, { reference });
  };

  if (refunds.length === 0 && !canCheckPayment) return null;

  return (
    <section>
      <h2 className="text-[10px] font-sans font-medium tracking-luxe uppercase text-brand-gold mb-4">
        {refunds.length > 0 ? "Refunds" : "Payment"}
      </h2>
      <div className="bg-white border border-[#e0e0e0] divide-y divide-[#f2f2f2]">
        {canCheckPayment && (
          <div className="p-4 space-y-3">
            <p className="text-[11px] font-sans text-[#6b6560]">
              No payment is recorded. If the customer says they paid, ask Razorpay.
            </p>
            <Button
              size="sm"
              variant="outline"
              loading={busy === "check"}
              onClick={() => post("check", `/api/admin/orders/${orderId}`)}
            >
              Check payment
            </Button>
          </div>
        )}
        {refunds.map((refund) => {
          const sent = refund.status === "PENDING" && refund.gatewayRefundId !== null;
          const label =
            refund.status === "PROCESSED"
              ? "Paid"
              : refund.status === "FAILED"
                ? "Failed"
                : sent
                  ? "With the bank"
                  : "To be paid";
          return (
            <div key={refund.id} className="p-4 space-y-2">
              <div className="flex justify-between gap-4 text-[12px] font-sans">
                <span className="font-medium text-black">{formatPrice(refund.amount)}</span>
                <span className={refund.status === "FAILED" ? "text-brand-wine" : "text-[#6b6560]"}>
                  {label}
                </span>
              </div>
              <p className="text-[11px] font-sans text-[#6b6560]">
                {refund.reason} · {formatDate(refund.createdAt)} ·{" "}
                {refund.method === "RAZORPAY" ? "to the original payment" : "by bank transfer or UPI"}
              </p>
              {refund.error && (
                <p className="text-[11px] font-sans text-brand-wine">{refund.error}</p>
              )}
              {canPayRefunds && refund.status !== "PROCESSED" && !sent && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={busy === refund.id}
                  onClick={() =>
                    refund.method === "MANUAL"
                      ? markPaid(refund)
                      : post(refund.id, `/api/admin/refunds/${refund.id}`)
                  }
                >
                  {refund.method === "MANUAL" ? "Mark as paid" : "Retry refund"}
                </Button>
              )}
            </div>
          );
        })}
        {message && (
          <p role="status" className="p-4 text-[11px] font-sans text-black">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
