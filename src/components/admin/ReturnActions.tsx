"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ReturnStatus } from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RETURN_TRANSITIONS } from "@/lib/account";
import { formatPrice } from "@/lib/utils";

const ACTION: Partial<Record<ReturnStatus, string>> = {
  APPROVED: "Approve",
  PICKED_UP: "Mark picked up",
  RECEIVED: "Mark received",
};

/** The next steps for one return: approve, book the pickup, receive, refund. */
export function ReturnActions({
  returnId,
  status,
  pickupAt,
  carrier,
  trackingNumber,
  suggestedRefund,
  maxRefund,
  damaged,
}: {
  returnId: string;
  status: ReturnStatus;
  /** YYYY-MM-DD, or "". */
  pickupAt: string;
  carrier: string;
  trackingNumber: string;
  suggestedRefund: number;
  maxRefund: number;
  damaged: boolean;
}) {
  const router = useRouter();
  const [pickup, setPickup] = useState({ pickupAt, carrier, trackingNumber });
  const [amount, setAmount] = useState(String(suggestedRefund));
  const [restock, setRestock] = useState(!damaged);
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const patch = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    setError("");
    try {
      const res = await fetch(`/api/admin/returns/${returnId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error ?? "Could not save. Please try again.");
      else setRejecting(false);
    } catch {
      setError("Could not reach the server. Please try again.");
    }
    setBusy("");
    router.refresh();
  };

  const next = RETURN_TRANSITIONS[status];
  if (next.length === 0) return null;

  const pickupBody = { ...pickup, pickupAt: pickup.pickupAt || null };
  const booking = status === "REQUESTED" || status === "APPROVED";

  return (
    <div className="mt-4 space-y-4 border-t border-[#f2f2f2] pt-4">
      {booking && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label="Pickup date"
            type="date"
            value={pickup.pickupAt}
            onChange={(e) => setPickup({ ...pickup, pickupAt: e.target.value })}
          />
          <Input
            label="Courier"
            maxLength={60}
            value={pickup.carrier}
            onChange={(e) => setPickup({ ...pickup, carrier: e.target.value })}
          />
          <Input
            label="Pickup reference"
            maxLength={60}
            value={pickup.trackingNumber}
            onChange={(e) => setPickup({ ...pickup, trackingNumber: e.target.value })}
          />
        </div>
      )}

      {next.includes("REFUNDED") && (
        <div className="flex flex-wrap items-end gap-4">
          <Input
            label={`Refund (up to ${formatPrice(maxRefund)})`}
            type="number"
            min={1}
            max={maxRefund}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <label className="flex items-center gap-2 pb-3 text-[12px] font-sans text-black">
            <input
              type="checkbox"
              className="accent-black"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
            Put back on sale
          </label>
        </div>
      )}

      {rejecting && (
        <Input
          label="Reason (sent to the customer)"
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      )}

      <div className="flex flex-wrap gap-3">
        {next.map((to) =>
          to === "REFUNDED" ? (
            <Button
              key={to}
              size="sm"
              loading={busy === to}
              disabled={!(Number(amount) > 0)}
              onClick={() => patch(to, { status: to, refundAmount: Number(amount), restock })}
            >
              Refund {Number(amount) > 0 ? formatPrice(Number(amount)) : ""}
            </Button>
          ) : to === "REJECTED" ? (
            <Button
              key={to}
              size="sm"
              variant="outline"
              loading={busy === to}
              disabled={rejecting && !note.trim()}
              onClick={() =>
                rejecting ? patch(to, { status: to, staffNote: note }) : setRejecting(true)
              }
            >
              {rejecting ? "Confirm decline" : "Decline"}
            </Button>
          ) : (
            <Button
              key={to}
              size="sm"
              loading={busy === to}
              onClick={() => patch(to, { status: to, ...(booking ? pickupBody : {}) })}
            >
              {ACTION[to]}
            </Button>
          )
        )}
        {status === "APPROVED" && (
          <Button
            size="sm"
            variant="outline"
            loading={busy === "pickup"}
            onClick={() => patch("pickup", pickupBody)}
          >
            Save pickup
          </Button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-[12px] font-sans text-brand-wine">
          {error}
        </p>
      )}
    </div>
  );
}
