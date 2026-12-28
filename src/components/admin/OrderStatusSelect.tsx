"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ORDER_TRANSITIONS, orderStatusLabel } from "@/lib/account";
import type { OrderStatus } from "@/types";

const STATUS_COLORS: Record<OrderStatus, string> = {
  PENDING: "text-yellow-700 bg-yellow-50",
  PAID: "text-green-700 bg-green-50",
  PACKED: "text-blue-700 bg-blue-50",
  SHIPPED: "text-purple-700 bg-purple-50",
  DELIVERED: "text-[#888888] bg-[#f5f5f5]",
  CANCELLED: "text-red-700 bg-red-50",
  REFUNDED: "text-red-700 bg-red-50",
};

/** Moves an order along. Offers only the steps the server would accept. */
export function OrderStatusSelect({
  orderId,
  currentStatus,
  paymentMethod,
}: {
  orderId: string;
  currentStatus: OrderStatus;
  paymentMethod: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const change = (status: OrderStatus) => {
    if (
      status === "CANCELLED" &&
      !window.confirm(
        "Cancel this order? Its pieces go back on sale and anything paid online is refunded. This cannot be undone."
      )
    ) {
      return;
    }
    setMessage(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/admin/orders/${orderId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const json = await res.json().catch(() => ({}));
        setMessage({ ok: res.ok, text: res.ok ? "Saved" : (json.error ?? "Could not save.") });
      } catch {
        setMessage({ ok: false, text: "Could not save. Check your connection." });
      }
      // On failure too: someone else probably moved it, so show where it is now.
      router.refresh();
    });
  };

  const next = ORDER_TRANSITIONS[currentStatus];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Order status"
        value={currentStatus}
        onChange={(e) => change(e.target.value as OrderStatus)}
        disabled={isPending || next.length === 0}
        className={`text-[10px] font-sans font-medium tracking-widest uppercase border-0 px-2 py-1 focus:outline-none focus:ring-1 focus:ring-black cursor-pointer transition-colors disabled:cursor-default disabled:opacity-60 ${STATUS_COLORS[currentStatus]}`}
      >
        {[currentStatus, ...next].map((s) => (
          <option key={s} value={s}>
            {orderStatusLabel(s, paymentMethod)}
          </option>
        ))}
      </select>
      {message && (
        <span
          role="status"
          className={`max-w-[220px] text-[10px] font-sans ${message.ok ? "text-green-700" : "text-red-700"}`}
        >
          {message.text}
        </span>
      )}
    </div>
  );
}
