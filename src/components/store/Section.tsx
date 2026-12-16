"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Reveal-on-scroll wrapper — bulletproof by design:
 *  - Uses the `.reveal` / `.is-in` CSS classes (so `prefers-reduced-motion`
 *    shows content instantly via the media query).
 *  - Reveals via IntersectionObserver on scroll.
 *  - A timeout fallback flips it visible no matter what, so a section can
 *    NEVER stay stuck hidden (the old GSAP scroll-trigger failure mode).
 */
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      const t0 = window.setTimeout(() => setShown(true), 0);
      return () => window.clearTimeout(t0);
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    io.observe(el);

    // Safety net: never leave content hidden.
    const t = window.setTimeout(() => setShown(true), 1400);

    return () => {
      io.disconnect();
      window.clearTimeout(t);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={cn("reveal", shown && "is-in", className)}
      style={delay ? { transitionDelay: `${delay}s` } : undefined}
    >
      {children}
    </div>
  );
}
