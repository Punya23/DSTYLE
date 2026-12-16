"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Modal } from "@/components/ui/modal";
import { useUIStore, type EnquirySubject } from "@/store/ui";

// The form brings the validation library with it; nobody needs that until they ask.
const EnquiryForm = dynamic(() => import("./EnquiryForm").then((m) => m.EnquiryForm), {
  loading: () => <div className="h-[420px]" />,
});

const TITLE: Record<EnquirySubject["intent"], string> = {
  appointment: "Book an atelier appointment",
  prebook: "Pre-book this piece",
  custom: "Made especially for you",
};

/** Site-wide appointment dialog, raised from the hero, product pages and the stylist. */
export function EnquiryDialog() {
  const enquiry = useUIStore((s) => s.enquiry);
  const close = useUIStore((s) => s.closeEnquiry);
  // Kept through the closing animation, so the dialog doesn't empty itself first.
  const [subject, setSubject] = useState(enquiry);
  if (enquiry && enquiry !== subject) setSubject(enquiry);
  return (
    <Modal open={enquiry !== null} onClose={close} title={subject ? TITLE[subject.intent] : ""} size="lg">
      {subject && <EnquiryForm subject={subject} />}
    </Modal>
  );
}
