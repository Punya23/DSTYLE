"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ReviewToggle({ id, isHidden }: { id: string; isHidden: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const toggle = async () => {
    setBusy(true);
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isHidden: !isHidden }),
    }).catch(() => null);
    setError(!res?.ok);
    setBusy(false);
    router.refresh();
  };

  return (
    <div className="shrink-0 text-right">
      <Button size="sm" variant="outline" loading={busy} onClick={toggle}>
        {isHidden ? "Show" : "Hide"}
      </Button>
      {error && (
        <p role="alert" className="mt-1 text-[10px] font-sans text-brand-wine">
          Could not save.
        </p>
      )}
    </div>
  );
}
