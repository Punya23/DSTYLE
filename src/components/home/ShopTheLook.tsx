"use client";

import Image from "next/image";
import { craftImage } from "@/data/craft";
import { COMPANY } from "@/lib/company";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui";
import type { Product } from "@/types";

/**
 * Photographs and the piece worn in each. All of them come from the catalogue
 * or the house's own shoots. Event pictures with clients and children in them
 * are left out until there is permission to use them.
 */
const LOOKS: { src: string; slug: string; alt: string; shape: string; className: string }[] = [
  { src: "/lookbook/01.jpg", slug: "tassel-work-lehenga", alt: "Bride lifting a sheer gold dupatta", shape: "aspect-[4/5] lg:aspect-auto lg:grow", className: "col-span-2 sideways:col-span-1 lg:col-span-5 lg:row-span-2" },
  { src: craftImage("ivory-sequin-cutout-set", "tie"), slug: "ivory-sequin-cutout-set", alt: "Hands resting on a satin top with lines of sequins, tied at the back", shape: "aspect-[4/5]", className: "lg:col-span-3" },
  { src: craftImage("blush-sequin-floral-lehenga", "side"), slug: "blush-sequin-floral-lehenga", alt: "Blush puff-sleeved blouse and organza skirt in profile", shape: "aspect-[4/5]", className: "lg:col-span-4" },
  { src: craftImage("peach-striped-embroidered-set", "back"), slug: "peach-striped-embroidered-set", alt: "Peach corset set seen from behind", shape: "aspect-[4/5]", className: "lg:col-span-4" },
  { src: craftImage("emerald-mirrorwork-shirt-dress", "fringe"), slug: "emerald-mirrorwork-shirt-dress", alt: "Bottle-green shirt dress mid-step, fringe swinging", shape: "aspect-[4/5]", className: "lg:col-span-3" },
  { src: "/products/champagne-rose-embellished-set/02.jpg", slug: "champagne-rose-embellished-set", alt: "Jewelled bustier and rose brocade panel, hand raised to the light", shape: "aspect-[4/5] lg:aspect-auto lg:grow", className: "col-span-2 sideways:col-span-1 lg:col-span-7" },
  { src: "/lookbook/02.jpg", slug: "auspicious-hue-lehenga", alt: "Teal mirror-work halter choli", shape: "aspect-[4/5]", className: "col-span-2 sideways:col-span-1 lg:col-span-5" },
];

export function ShopTheLook({ products }: { products: Product[] }) {
  const openQuickView = useUIStore((s) => s.openQuickView);
  const looks = LOOKS.flatMap((look) => {
    const product = products.find((p) => p.slug === look.slug);
    return product ? [{ ...look, product }] : [];
  });
  if (looks.length === 0) return null;

  return (
    <section aria-labelledby="look-title" className="bg-brand-paper px-4 py-16 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-28">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4 lg:mb-14">
        <h2 id="look-title" className="display-1 text-brand-ink">
          Shop <span className="italic">the</span> Look
        </h2>
        <a href={COMPANY.instagram} target="_blank" rel="noopener noreferrer" className="link-quiet text-brand-ink">
          {COMPANY.instagramHandle} on Instagram
        </a>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 sideways:grid-cols-4 lg:grid-cols-12 lg:gap-5">
        {looks.map((look) => (
          <li key={look.src} className={look.className}>
            <button type="button" onClick={() => openQuickView(look.product)} className="group flex h-full w-full flex-col text-left" aria-label={`Shop the look: ${look.product.name}`}>
              <span className={cn("relative block w-full overflow-hidden bg-brand-ivory-deep", look.shape)}>
                <Image
                  src={look.src}
                  alt={look.alt}
                  fill
                  sizes="(min-width: 1024px) 45vw, 50vw"
                  className="object-cover object-top transition-transform duration-[1400ms] ease-lux group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </span>
              <span className="mt-2.5 font-sans text-[14px] text-brand-ink underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">{look.product.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
