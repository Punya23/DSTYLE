import Link from "next/link";
import { ProductCard } from "@/components/store/ProductCard";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";

/**
 * Column spans for the desktop grid, repeating every seven pieces. Every row
 * adds up to twelve however many pieces are new, because the last card of an
 * unfinished row simply leaves its space as margin.
 */
const SPANS = ["lg:col-span-5", "lg:col-span-4 lg:mt-24", "lg:col-span-3 lg:mt-52", "lg:col-span-3", "lg:col-span-3 lg:mt-24", "lg:col-span-3", "lg:col-span-3 lg:mt-24"];

export function NewArrivals({ products }: { products: Product[] }) {
  if (products.length === 0) return null;
  return (
    <section aria-labelledby="new-title" className="bg-brand-ivory px-4 py-16 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-32">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 lg:mb-16">
        <h2 id="new-title" className="display-1 text-brand-ink">
          The Digital <span className="italic">Atelier</span>
        </h2>
        <Link href="/collections?tags=new" transitionTypes={["nav-forward"]} className="link-quiet text-brand-ink">
          All new arrivals
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 sideways:grid-cols-4 lg:grid-cols-12 lg:gap-x-7 lg:gap-y-20">
        {products.map((p, i) => (
          <div key={p.id} className={cn(i === 0 && "col-span-2 sideways:col-span-1", SPANS[i % SPANS.length])}>
            <ProductCard product={p} sizes={i === 0 ? "(min-width: 1024px) 40vw, 100vw" : "(min-width: 1024px) 30vw, 50vw"} />
          </div>
        ))}
      </div>
    </section>
  );
}
