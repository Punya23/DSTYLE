import Image from "next/image";
import Link from "next/link";
import { CRAFT, craftImage } from "@/data/craft";
import { availabilityFor, fromPrice } from "@/lib/inventory";
import { isVideoUrl } from "@/lib/media";
import { cn, formatPrice } from "@/lib/utils";
import type { Product } from "@/types";
import { LightStrip } from "./LightStrip";

interface WorldCopy {
  title: string;
  headline: string;
  line: string;
  /** Colour of the words over the scene, and of the surface the pieces sit on. */
  dark: boolean;
  surface: string;
  /** Slug of the garment photographed in the scene. */
  wearing: string;
  scene: string;
}

/** The sets are rendered; the model and garment in each are the house's own photograph, laid in unaltered. */
const WORLDS: Record<string, WorldCopy> = {
  bridal: {
    title: "A Timeless Heirloom",
    headline: "Heirloom Gold",
    line: "For the moments that become memories.",
    dark: true,
    surface: "bg-brand-wine text-brand-ivory",
    wearing: "tassel-work-lehenga",
    scene: "in a candlelit palace hall with an antique mirror and velvet drapes",
  },
  festive: {
    title: "A Celebration of Colour",
    headline: "The Festive Edit",
    line: "Silk, colour and fresh marigold.",
    dark: false,
    surface: "bg-brand-ivory text-brand-ink",
    wearing: "coral-silk-drape-set",
    scene: "in a sunlit courtyard strung with marigolds",
  },
  cocktail: {
    title: "After Dark",
    headline: "Cocktail Hour",
    line: "Made for one good light.",
    dark: true,
    surface: "bg-brand-black text-brand-ivory",
    wearing: "royal-blue-embellished-saree",
    scene: "in a black studio beside a single blade of light",
  },
  pret: {
    title: "Effortless Elegance",
    headline: "Everyday, Elevated.",
    line: "Couture hands, everyday ease.",
    dark: false,
    surface: "bg-brand-paper text-brand-ink",
    wearing: "sand-organza-dupatta",
    scene: "in an ivory atelier by a tall window",
  },
};

/** Whether a collection has a room of its own on the homepage. */
/** `sizes` for the two scenes: the wide one shows where the `wide:` variant in globals.css applies. */
const WIDE_ONLY = "(min-width: 1024px) 100vw, (orientation: landscape) and (max-height: 600px) 100vw, 1px";
const TALL_ONLY = "(min-width: 1024px) 1px, (orientation: landscape) and (max-height: 600px) 1px, 100vw";

export function hasRoom(slug: string): boolean {
  return slug in WORLDS;
}

export interface World {
  slug: string;
  name: string;
  products: Product[];
}

export function Worlds({ worlds }: { worlds: World[] }) {
  const rooms = worlds.filter((w) => WORLDS[w.slug] && w.products.length > 0);
  return rooms.map((w) => <Room key={w.slug} world={w} copy={WORLDS[w.slug]} others={rooms} />);
}

function Room({ world, copy, others }: { world: World; copy: WorldCopy; others: World[] }) {
  const worn = world.products.find((p) => p.slug === copy.wearing);
  const titleId = `${world.slug}-title`;
  const alt = `${worn?.name ?? world.name} ${copy.scene}`;

  return (
    <section id={world.slug} aria-labelledby={titleId} className={cn("scroll-mt-16 overflow-clip", copy.surface)}>
      <div className="relative sm:min-h-[560px] wide:aspect-[16/9] wide:max-h-[94svh] wide:w-full sideways:min-h-0">
        <div className="world-scene relative aspect-[4/5] overflow-hidden wide:absolute wide:inset-0 wide:aspect-auto">
          <Image src={`/atelier/worlds/${world.slug}-tall`} alt={alt} fill sizes={TALL_ONLY} className="object-cover wide:hidden" />
          {/* Anchored low enough to keep her feet, high enough to keep her head when a short screen crops it. */}
          <Image src={`/atelier/worlds/${world.slug}-wide`} alt="" aria-hidden fill sizes={WIDE_ONLY} className="hidden object-cover object-[70%_84%] wide:block" />
          <span aria-hidden className={cn("absolute inset-0", copy.dark ? "scene-veil-dark" : "scene-veil-light")} />
          {world.slug === "festive" && (
            <div aria-hidden className="petals pointer-events-none absolute inset-0">
              {Array.from({ length: 7 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          )}
        </div>

        <div className="relative flex flex-col px-5 pt-8 sm:px-8 wide:h-full wide:w-[46%] wide:justify-end wide:px-[clamp(1.25rem,5vw,5rem)] wide:pb-[clamp(2.5rem,8vh,5.5rem)] sideways:pt-4">
          <p className="eyebrow eyebrow-inherit">{copy.title}</p>
          <h2 id={titleId} className="mt-2 font-display text-[clamp(3rem,6.6vw,7rem)] leading-[0.95] tracking-[-0.02em] text-balance sideways:text-[length:min(3rem,11svh)]">
            {copy.headline}
          </h2>
          <p className="mt-4 max-w-[32ch] font-sans text-[16px] leading-relaxed opacity-90 sideways:mt-2 sideways:text-[15px]">{copy.line}</p>
          <div className="mt-6 sideways:mt-4 flex flex-wrap items-center gap-x-7 gap-y-2">
            <Link href={`/collections/${world.slug}`} transitionTypes={["nav-forward"]} className={copy.dark ? "btn-ivory" : "btn-primary"}>
              Explore {world.name}
            </Link>
            {worn && (
              <Link href={`/products/${worn.slug}`} className="link-quiet">
                Shop the {worn.name}
              </Link>
            )}
          </div>
        </div>
      </div>

      {world.slug === "cocktail" && <LightStrip />}

      <div className="px-5 pt-10 pb-14 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:pt-14 lg:pb-24">
        <div className={cn("grid gap-10", world.slug === "bridal" && "lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14")}>
          {world.slug === "bridal" && <Closeup slug="gold-zardozi-bridal-lehenga" id="yoke" products={world.products} />}
          <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto overscroll-x-contain px-5 hide-scrollbar sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:grid lg:auto-cols-[minmax(0,1fr)] lg:grid-flow-col lg:items-start lg:gap-5 lg:overflow-visible lg:px-0">
            {world.products.map((p) => (
              <Piece key={p.id} product={p} dark={copy.dark} />
            ))}
          </ul>
        </div>

        <nav aria-label={`Other rooms, from ${world.name}`} className="mt-10 flex flex-wrap gap-x-6">
          {others.map((o) =>
            o.slug === world.slug ? null : (
              <a key={o.slug} href={`#${o.slug}`} className="link-quiet opacity-85">
                {o.name}
              </a>
            )
          )}
        </nav>
      </div>
    </section>
  );
}

/** A collection piece as it is today: photograph, price, and which sizes are left. */
function Piece({ product, dark }: { product: Product; dark: boolean }) {
  const photo = product.images.find((i) => !isVideoUrl(i.url));
  const sizes = availabilityFor(product.skus);
  const left = sizes.reduce((n, s) => n + (s.available ? s.stock : 0), 0);
  return (
    <li className="w-[58vw] max-w-[260px] shrink-0 snap-start lg:w-auto lg:max-w-none">
      <Link href={`/products/${product.slug}`} className="group block">
        <span className={cn("relative block aspect-[4/5] overflow-hidden", dark ? "bg-black/30" : "bg-brand-ivory-deep")}>
          {photo && (
            <Image
              src={photo.url}
              alt={photo.altText ?? product.name}
              fill
              sizes="(min-width: 1024px) 18vw, 58vw"
              className="object-cover object-top transition-transform duration-[1200ms] ease-lux group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          )}
        </span>
        <span className="mt-3 block font-sans text-[14px] leading-snug">{product.name}</span>
      </Link>
      <p className="mt-1 font-sans text-[14px] tabular-nums">{formatPrice(fromPrice(product.skus))}</p>
      <p className="mt-1 font-sans text-[12px] opacity-80">
        {left === 0
          ? "Sold out"
          : `${sizes.filter((s) => s.available).map((s) => (s.size === "Free" ? "Free size" : s.size)).join(", ")}${left <= 3 ? `, last ${left}` : ""}`}
      </p>
    </li>
  );
}

function Closeup({ slug, id, products }: { slug: string; id: string; products: Product[] }) {
  const point = CRAFT[slug]?.points.find((p) => p.id === id);
  const product = products.find((p) => p.slug === slug);
  if (!point || !product) return null;
  return (
    <Link href={`/products/${slug}#craft`} className="group block">
      <span className="relative block aspect-[4/5] overflow-hidden">
        <Image
          src={craftImage(slug, id)}
          alt={`${product.name}, ${point.label.toLowerCase()} up close`}
          fill
          sizes="(min-width: 1024px) 30vw, 100vw"
          className="object-cover transition-transform duration-[1800ms] ease-lux group-hover:scale-[1.06] motion-reduce:transition-none"
        />
      </span>
      <span className="mt-3 block max-w-[44ch] font-sans text-[14px] leading-relaxed">{point.note}</span>
      <span className="link-quiet">Look closer at the {product.name}</span>
    </Link>
  );
}
