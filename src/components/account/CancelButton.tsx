"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Ask once, then call the endpoint. Used for orders and for return requests. */
export function CancelButton({
  endpoint,
  method,
  label,
  question,
}: {
  endpoint: string;
  method: "POST" | "PATCH";
  label: string;
  question: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, { method });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error ?? "Could not cancel. Please try again.");
    } catch {
      setError("Could not reach us. Check your connection and try again.");
    }
    setBusy(false);
    setConfirming(false);
    // On failure too: it usually means the status moved on, so show the new one.
    router.refresh();
  }

  if (!confirming) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="min-h-11 text-[11px] font-sans tracking-luxe uppercase text-[#666666] underline underline-offset-4 transition-colors hover:text-brand-wine"
        >
          {label}
        </button>
        {error && (
          <p role="alert" className="mt-1 text-xs font-sans text-brand-wine">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
      <span className="text-[12px] font-sans text-[#666666]">{question}</span>
      <button
        type="button"
        disabled={busy}
        onClick={cancel}
        className="min-h-11 text-[11px] font-sans tracking-luxe uppercase text-brand-wine hover:underline disabled:opacity-40"
      >
        {busy ? "Cancelling…" : "Yes, cancel"}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="min-h-11 text-[11px] font-sans tracking-luxe uppercase text-[#666666] hover:underline"
      >
        Keep it
      </button>
    </div>
  );
}
