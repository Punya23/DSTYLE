"use client";

import { useId, useState } from "react";
import Image from "next/image";
import { CRAFT, craftImage } from "@/data/craft";
import { cn } from "@/lib/utils";
import { ZoomPane } from "./ZoomPane";

interface CraftExplorerProps {
  slug: string;
  productName: string;
  /** Product.material, shown as recorded. */
  material: string | null;
  /** Actions beneath the notes: consult, view the piece. */
  children?: React.ReactNode;
}

/**
 * The garment on the left with a mark on each part worth seeing; the close
 * photograph of that part on the right. Choosing a mark pushes the full-length
 * picture in towards it while the close-up opens from the same spot.
 */
export function CraftExplorer({ slug, productName, material, children }: CraftExplorerProps) {
  const uid = useId();
  const study = CRAFT[slug];
  const [active, setActive] = useState(0);
  // Phones have room for one picture: the whole piece with its marks, until a
  // part is chosen. Wide screens show both and ignore this.
  const [close, setClose] = useState(false);
  if (!study) return null;
  const choose = (i: number) => {
    setActive(i);
    setClose(true);
  };

  const items = [...study.points, ...(study.extra ?? [])];
  const item = items[active] ?? items[0];
  const point = study.points[active];

  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)_minmax(15rem,3.4fr)] lg:items-start xl:gap-x-14">
      <div className={cn("fit-screen relative overflow-hidden bg-brand-ivory-deep", close && "max-lg:hidden")} style={{ aspectRatio: study.aspect }}>
        <div
          className="absolute inset-0 transition-transform duration-[1100ms] ease-lux motion-reduce:transition-none lg:[transform:var(--lean)]"
          style={point ? ({ transformOrigin: `${point.x}% ${point.y}%`, "--lean": "scale(1.12)" } as React.CSSProperties) : undefined}
        >
          <Image src={study.base} alt={`${productName}, full length`} fill sizes="(min-width: 1024px) 34vw, 100vw" className="object-cover" />
          {study.points.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-label={p.label}
              aria-pressed={i === active}
              onClick={() => choose(i)}
              className="craft-mark"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            />
          ))}
        </div>
      </div>

      <figure aria-live="polite" className={cn("min-w-0", !close && "max-lg:hidden")}>
        <div className="craft-open" key={item.id} style={{ transformOrigin: point ? `${point.x}% ${point.y}%` : "50% 50%" }}>
          <ZoomPane src={craftImage(slug, item.id)} alt={`${productName}, ${item.label.toLowerCase()}`} sizes="(min-width: 1024px) 90vw, 200vw" className="fit-screen aspect-[4/5] w-full bg-brand-ivory-deep" />
        </div>
        <figcaption className="mt-4 lg:hidden">
          <span className="font-display text-[1.6rem] leading-tight">{item.label}</span>
          <span className="mt-1.5 block font-sans text-[15px] leading-relaxed opacity-85">{item.note}</span>
          <button type="button" onClick={() => setClose(false)} className="link-quiet mt-1">
            Back to the whole piece
          </button>
        </figcaption>
      </figure>

      <div className="min-w-0 lg:sticky lg:top-28">
        <div role="group" aria-labelledby={`${uid}-parts`} className="-mx-5 flex gap-x-5 overflow-x-auto px-5 hide-scrollbar sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-col lg:px-0">
          <span id={`${uid}-parts`} className="sr-only">
            Parts of the {productName}
          </span>
          {items.map((it, i) => (
            <button
              key={it.id}
              type="button"
              aria-pressed={i === active}
              data-far={close ? undefined : ""}
              onClick={() => choose(i)}
              className={cn(
                "min-h-11 shrink-0 border-b text-left font-sans text-[15px] whitespace-nowrap transition-[border-color,opacity] duration-300 lg:border-current/20 lg:whitespace-normal",
                i === active ? "border-current max-lg:data-far:border-transparent max-lg:data-far:opacity-70" : "border-transparent opacity-70 hover:opacity-100"
              )}
            >
              {it.label}
            </button>
          ))}
        </div>
        <p className="mt-6 hidden font-sans text-[15px] leading-relaxed lg:block">{item.note}</p>
        {material && <p className="mt-4 font-sans text-[14px] leading-relaxed opacity-85">Material: {material}</p>}
        <p className="mt-3 font-sans text-[13px] opacity-75">
          <span className="lg:hidden">{close ? "Pinch or double-tap to zoom." : "Tap a mark to see it up close."}</span>
          <span className="hidden lg:inline">Click the photograph to zoom, drag to move.</span>
        </p>
        {children && <div className="mt-6 flex flex-col items-start gap-2">{children}</div>}
      </div>
    </div>
  );
}
