"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const EnquiryForm = dynamic(() => import("@/components/store/EnquiryForm").then((m) => m.EnquiryForm), { ssr: false });

/**
 * The enquiry form sits far down a long page and brings a validation library
 * with it, so it arrives when the reader is about a screen away. The box keeps
 * its height, so nothing moves when it does.
 */
export function LazyEnquiry() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "900px 0px" });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="min-h-[760px] sm:min-h-[560px]">
      {near && <EnquiryForm subject={{ intent: "custom" }} />}
      <noscript>
        <a href="/contact" className="btn-primary">
          Write to the house
        </a>
      </noscript>
    </div>
  );
}
