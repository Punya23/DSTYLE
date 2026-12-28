"use client";

import { useRef } from "react";
import Image from "next/image";
import Link from "next/link";

/**
 * One narrow light over the real sequins of the cobalt blouse. It crosses as
 * the page scrolls (CSS, no JavaScript) and follows a pointer that comes near.
 * The same photograph twice: dimmed underneath, and at its true colour inside
 * the strip.
 */
export function LightStrip() {
  const ref = useRef<HTMLAnchorElement>(null);
  const photo = "/atelier/craft/royal-blue-embellished-saree/sequins";
  return (
    <Link
      ref={ref}
      href="/products/royal-blue-embellished-saree#craft"
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || e.pointerType === "touch") return;
        const r = el.getBoundingClientRect();
        el.dataset.held = "";
        el.style.setProperty("--strip", `${((e.clientX - r.left) / r.width) * 100}%`);
      }}
      onPointerLeave={() => {
        if (ref.current) delete ref.current.dataset.held;
      }}
      className="light-strip relative block h-[62vw] max-h-[78svh] min-h-[320px] w-full overflow-hidden"
    >
      <Image src={photo} alt="Beads and sequins on the blouse of the Royal Blue Embellished Saree" fill sizes="100vw" className="object-cover brightness-[0.2] saturate-[0.7]" />
      <Image src={photo} alt="" aria-hidden fill sizes="100vw" className="light-strip-lit object-cover" />
      <span className="absolute bottom-5 left-5 font-sans text-[14px] text-brand-ivory underline decoration-brand-ivory/40 underline-offset-[0.35em] sm:left-8 lg:left-[clamp(1.25rem,5vw,5rem)]">
        Every sequin on the cobalt blouse, up close
      </span>
    </Link>
  );
}
