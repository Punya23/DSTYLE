"use client";

import { useUIStore } from "@/store/ui";

/** Opens the appointment dialog from a server-rendered page. */
export function AppointmentButton({ className, productName, children }: { className?: string; productName?: string; children: React.ReactNode }) {
  const openEnquiry = useUIStore((s) => s.openEnquiry);
  return (
    <button type="button" className={className} onClick={() => openEnquiry({ intent: "appointment", productName })}>
      {children}
    </button>
  );
}
