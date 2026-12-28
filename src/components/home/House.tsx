"use client";

import Image from "next/image";
import Link from "next/link";
import { COMPANY } from "@/lib/company";
import { useUIStore } from "@/store/ui";

/**
 * Set to a site path once the house approves a portrait of Dipti Shah, e.g.
 * "/atelier/house/dipti-shah". Until then the section stands on her name and the
 * tools of the trade; it must never show a stand-in face.
 */
const PORTRAIT: string | null = null;

export function House() {
  const openEnquiry = useUIStore((s) => s.openEnquiry);
  return (
    <section aria-labelledby="house-title" className="bg-brand-ivory-deep">
      <div className="grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="relative aspect-[4/3] sideways:aspect-[21/9] lg:aspect-auto lg:min-h-[88svh]">
          <Image
            src={PORTRAIT ?? "/atelier/making/table"}
            alt={PORTRAIT ? "Dipti Shah, founder and designer of Dstyle" : "Silk swatches, thread and a measuring tape on a linen-covered table (illustration)"}
            fill
            sizes="(min-width: 1024px) 58vw, 100vw"
            className="object-cover"
          />
        </div>
        <div className="flex flex-col justify-center px-5 py-14 sm:px-8 lg:px-[clamp(2rem,5vw,5rem)]">
          <p className="eyebrow">Behind the House</p>
          <h2 id="house-title" className="mt-4 font-display text-[clamp(3.2rem,8vw,7.5rem)] leading-[0.86] tracking-[-0.02em] text-brand-ink uppercase">
            Dipti
            <br />
            Shah
          </h2>
          <p className="mt-5 font-sans text-[15px] text-brand-ink">Founder &amp; Designer</p>
          <p className="mt-6 max-w-[42ch] font-sans text-[16px] leading-relaxed text-brand-ink-soft">
            Dstyle is designed by Dipti Shah in {COMPANY.locality}: bridal, festive, cocktail and everyday pieces, and custom clothing for individuals and families.
          </p>
          <div className="mt-8 flex flex-col items-start gap-1">
            <Link href="/about#the-atelier" className="btn-primary mb-3">
              Explore the Atelier
            </Link>
            <button type="button" onClick={() => openEnquiry({ intent: "appointment" })} className="link-quiet text-brand-ink">
              Book an appointment
            </button>
            <a href={COMPANY.instagram} target="_blank" rel="noopener noreferrer" className="link-quiet text-brand-ink">
              Follow on Instagram
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
