"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const MAX = 4;

/**
 * One photograph you can get close to: pinch or double-tap on touch, click on
 * desktop, `+`/`-` and arrows from the keyboard, drag to
 * move. At rest it leaves every gesture to the page, so it never traps a scroll.
 */
export function ZoomPane({
  src,
  alt,
  sizes = "100vw",
  fit = "cover",
  className,
  priority,
}: {
  src: string;
  alt: string;
  sizes?: string;
  fit?: "cover" | "contain";
  className?: string;
  priority?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const [moving, setMoving] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ distance: 0, moved: false, lastTap: 0 });

  // `touch-action` alone can't express "one finger scrolls, two fingers are mine",
  // so a second finger has to be claimed here, before the browser starts a pan.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const claim = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", claim, { passive: false });
    el.addEventListener("touchmove", claim, { passive: false });
    return () => {
      el.removeEventListener("touchstart", claim);
      el.removeEventListener("touchmove", claim);
    };
  }, []);

  /** Keep the photograph covering its frame, whatever was asked for. */
  const clamp = (scale: number, x: number, y: number) => {
    const s = Math.min(MAX, Math.max(1, scale));
    const r = ref.current!.getBoundingClientRect();
    const mx = ((s - 1) * r.width) / 2;
    const my = ((s - 1) * r.height) / 2;
    return { scale: s, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
  };
  /** Zoom by `factor` while keeping the point under the finger where it is. */
  const zoomAt = (clientX: number, clientY: number, factor: number) => {
    const r = ref.current!.getBoundingClientRect();
    const px = clientX - (r.left + r.width / 2);
    const py = clientY - (r.top + r.height / 2);
    setView((v) => {
      const scale = Math.min(MAX, Math.max(1, v.scale * factor));
      const k = scale / v.scale;
      return clamp(scale, px - (px - v.x) * k, py - (py - v.y) * k);
    });
  };
  const toggle = (x: number, y: number) => (view.scale > 1 ? setView({ scale: 1, x: 0, y: 0 }) : zoomAt(x, y, 2.4));

  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`${alt}. ${view.scale > 1 ? "Zoomed in. Press to zoom out." : "Press to zoom in."}`}
      onKeyDown={(e) => {
        const r = ref.current!.getBoundingClientRect();
        const step = 80;
        if (e.key === "Enter" || e.key === " ") toggle(r.left + r.width / 2, r.top + r.height / 2);
        else if (e.key === "+" || e.key === "=") zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.5);
        else if (e.key === "-") zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.5);
        else if (view.scale > 1 && e.key.startsWith("Arrow")) {
          const dx = e.key === "ArrowLeft" ? step : e.key === "ArrowRight" ? -step : 0;
          const dy = e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0;
          setView((v) => clamp(v.scale, v.x + dx, v.y + dy));
          e.stopPropagation();
        } else return;
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        gesture.current.moved = false;
        if (view.scale > 1 || pointers.current.size === 2) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setMoving(true);
        }
        if (pointers.current.size === 2) gesture.current.distance = spread().d;
      }}
      onPointerMove={(e) => {
        const before = pointers.current.get(e.pointerId);
        if (!before) return;
        const now = { x: e.clientX, y: e.clientY };
        if (Math.hypot(now.x - before.x, now.y - before.y) > 2) gesture.current.moved = true;
        pointers.current.set(e.pointerId, now);
        if (pointers.current.size === 2) {
          const s = spread();
          zoomAt(s.x, s.y, s.d / (gesture.current.distance || s.d));
          gesture.current.distance = s.d;
        } else if (view.scale > 1) setView((v) => clamp(v.scale, v.x + now.x - before.x, v.y + now.y - before.y));
      }}
      onPointerUp={(e) => {
        const tapped = pointers.current.size === 1 && !gesture.current.moved;
        pointers.current.delete(e.pointerId);
        if (pointers.current.size === 0) setMoving(false);
        if (!tapped) return;
        if (e.pointerType === "mouse") return toggle(e.clientX, e.clientY);
        const t = e.timeStamp;
        if (t - gesture.current.lastTap < 300) toggle(e.clientX, e.clientY);
        gesture.current.lastTap = t;
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        setMoving(false);
      }}
      className={cn(
        "relative overflow-hidden select-none",
        // Two-finger gestures are ours from the start; a single finger only once zoomed.
        view.scale > 1 ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-zoom-in touch-pan-x touch-pan-y",
        className
      )}
      style={view.scale > 1 ? undefined : { touchAction: "pan-x pan-y" }}
    >
      <Image
        src={src}
        alt=""
        fill
        // Asks for twice the layout width so there is real detail to zoom into.
        sizes={sizes}
        draggable={false}
        loading={priority ? "eager" : "lazy"}
        className={cn(fit === "cover" ? "object-cover" : "object-contain", !moving && "transition-transform duration-500 ease-lux motion-reduce:transition-none")}
        style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
      />
    </div>
  );
}
