"use client";

import { useState } from "react";
import Link from "next/link";
import { CraftExplorer } from "@/components/product/CraftExplorer";
import { cn, formatPrice } from "@/lib/utils";
import { useUIStore } from "@/store/ui";

export interface CraftPiece {
  slug: string;
  name: string;
  price: number;
  material: string | null;
}

/** "Explore the Craft" on the homepage: the same explorer as the product page, across a few pieces. */
export function CraftFeature({ pieces }: { pieces: CraftPiece[] }) {
  const [index, setIndex] = useState(0);
  const openEnquiry = useUIStore((s) => s.openEnquiry);
  const piece = pieces[index];
  if (!piece) return null;

  return (
    <section aria-labelledby="craft-title" className="bg-brand-purple px-5 py-16 text-brand-ivory sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-28">
      <div className="mb-8 lg:mb-14">
        <h2 id="craft-title" className="display-1">
          Explore <span className="italic">the</span> Craft
        </h2>
        <p className="mt-4 max-w-[48ch] font-sans text-[16px] leading-relaxed text-brand-ivory/85">
          Come as close as you would in the atelier. Every photograph is the piece itself.
        </p>
        <div className="-mx-5 mt-6 flex gap-x-6 overflow-x-auto px-5 hide-scrollbar sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-wrap lg:px-0">
          {pieces.map((p, i) => (
            <button
              key={p.slug}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={cn("min-h-11 shrink-0 border-b font-sans text-[14px] transition-opacity", i === index ? "border-brand-champagne" : "border-transparent opacity-70 hover:opacity-100")}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <CraftExplorer key={piece.slug} slug={piece.slug} productName={piece.name} material={piece.material}>
        <p className="font-sans text-[16px] tabular-nums">{formatPrice(piece.price)}</p>
        <Link href={`/products/${piece.slug}`} className="btn-ivory w-full">
          View this piece
        </Link>
        <button type="button" onClick={() => openEnquiry({ intent: "appointment", productName: piece.name })} className="btn-line-ivory w-full">
          Consult Dipti Shah
        </button>
      </CraftExplorer>
    </section>
  );
}
