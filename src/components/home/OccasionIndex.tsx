"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { Cloth, ClothMaterial } from "@/lib/cloth";
import { cn, formatPrice } from "@/lib/utils";

export interface Occasion {
  slug: string;
  name: string;
  count: number;
  from: number;
  /** The room on this page, or the collection itself when it has none. */
  href: string;
  /** A genuine close-up from a piece in this collection, shown behind the cloth. */
  detail: { src: string; alt: string; piece: string } | null;
}

/** The cloth that hangs in front of each world. */
const CLOTH: Record<string, { material: ClothMaterial; label: string }> = {
  bridal: { material: "velvet", label: "burgundy velvet" },
  festive: { material: "organza", label: "marigold organza" },
  cocktail: { material: "satin", label: "midnight satin" },
  pret: { material: "linen", label: "ivory linen" },
};

/**
 * Shop by occasion: four names, and a curtain you can touch.
 *
 * The names are ordinary links to the four rooms further down the page and work
 * without any of the rest. Choosing one hangs that room's cloth on the stage;
 * scrolling draws it aside to show real embroidery from the collection.
 */
export function OccasionIndex({ occasions }: { occasions: Occasion[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clothRef = useRef<Cloth | null>(null);
  const [shown, setShown] = useState(0);
  const wanted = useRef(0);
  const changing = useRef(false);
  const scrollDraw = useRef(0);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let disposed = false;
    let visible = false;
    let hanging = false;
    /** Built on the first scroll, not at load: until then it would only compete with the hero. */
    const hang = async () => {
      if (hanging || !visible || window.scrollY === 0) return;
      hanging = true;
      const { createCloth } = await import("@/lib/cloth");
      if (disposed) return;
      clothRef.current = createCloth(canvas, CLOTH[occasions[wanted.current].slug]?.material ?? "silk");
      if (!clothRef.current) return;
      canvas.style.opacity = "1";
      follow();
      clothRef.current.setRunning(visible);
    };
    const follow = () => {
      const r = stage.getBoundingClientRect();
      // Closed as it enters, fully drawn by the time it sits mid-screen.
      const centre = (r.top + r.height / 2) / innerHeight;
      scrollDraw.current = Math.min(1, Math.max(0, (0.95 - centre) / 0.42));
      if (!changing.current) clothRef.current?.setDraw(scrollDraw.current);
    };
    const onScroll = () => {
      void hang();
      if (visible) follow();
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        void hang();
        clothRef.current?.setRunning(visible);
      },
      { rootMargin: "25% 0px" }
    );
    io.observe(stage);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      disposed = true;
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      clothRef.current?.destroy();
      clothRef.current = null;
    };
  }, [occasions]);

  const choose = useCallback(
    (i: number) => {
      if (wanted.current === i) return;
      wanted.current = i;
      const cloth = clothRef.current;
      if (!cloth) {
        setShown(i);
        return;
      }
      if (changing.current) return; // the running change picks up the latest choice
      changing.current = true;
      cloth.setDraw(0);
      window.setTimeout(() => {
        const latest = wanted.current;
        setShown(latest);
        clothRef.current?.setMaterial(CLOTH[occasions[latest].slug]?.material ?? "silk");
        window.setTimeout(() => {
          changing.current = false;
          clothRef.current?.setDraw(Math.max(scrollDraw.current, 0.9));
        }, 260);
      }, 620);
    },
    [occasions]
  );

  const last = useRef<{ x: number; y: number } | null>(null);
  const onPointerMove = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (last.current) clothRef.current?.push(x, y, x - last.current.x, y - last.current.y);
    last.current = { x, y };
  };
  const onPointerEnd = () => {
    last.current = null;
  };

  if (occasions.length === 0) return null;
  const active = occasions[shown];

  return (
    <section id="occasions" aria-labelledby="occasions-title" className="bg-brand-ivory">
      <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="order-2 flex flex-col justify-center px-5 py-12 sm:px-8 lg:order-1 lg:py-24 lg:pl-[clamp(1.25rem,5vw,5rem)]">
          <h2 id="occasions-title" className="eyebrow">
            Shop by occasion
          </h2>
          <ul className="mt-4 lg:mt-8">
            {occasions.map((o, i) => (
              <li key={o.slug}>
                <a
                  href={o.href}
                  onPointerEnter={(e) => e.pointerType === "mouse" && choose(i)}
                  onFocus={() => choose(i)}
                  className="group flex items-baseline justify-between gap-4 border-b border-brand-line py-3 lg:py-4"
                >
                  <span
                    className={cn(
                      "font-display text-[clamp(2.6rem,6.4vw,6rem)] leading-[1] tracking-[-0.02em] transition-colors duration-500",
                      i === shown ? "text-brand-wine" : "text-brand-ink"
                    )}
                  >
                    {o.name}
                  </span>
                  <span className="shrink-0 text-right font-sans text-[13px] leading-snug text-brand-ink-soft tabular-nums">
                    {o.count} {o.count === 1 ? "piece" : "pieces"}
                    <br />
                    from {formatPrice(o.from)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {active.detail && (
            <p aria-live="polite" className="mt-5 font-sans text-[13px] leading-relaxed text-brand-ink-soft lg:mt-8">
              Behind the {CLOTH[active.slug]?.label ?? "silk"}: the {active.detail.piece}, photographed up close.
            </p>
          )}
        </div>

        <div
          ref={stageRef}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerEnd}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          // `pan-y`: vertical swipes always belong to the page, sideways ones to the cloth.
          className="relative order-1 h-[62svh] touch-pan-y overflow-hidden bg-brand-wine lg:order-2 lg:h-auto lg:min-h-[86svh]"
        >
          {active.detail && (
            <Image key={active.detail.src} src={active.detail.src} alt={active.detail.alt} fill sizes="(min-width: 1024px) 58vw, 100vw" className="object-cover" />
          )}
          <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700" />
        </div>
      </div>
    </section>
  );
}
