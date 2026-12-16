import { CraftFeature, type CraftPiece } from "@/components/home/CraftFeature";
import { DstyleBox } from "@/components/home/DstyleBox";
import { House } from "@/components/home/House";
import { MadeForYou } from "@/components/home/MadeForYou";
import { Making } from "@/components/home/Making";
import { NewArrivals } from "@/components/home/NewArrivals";
import { OccasionIndex, type Occasion } from "@/components/home/OccasionIndex";
import { Opening } from "@/components/home/Opening";
import { ShopTheLook } from "@/components/home/ShopTheLook";
import { Worlds, hasRoom, type World } from "@/components/home/Worlds";
import { CRAFT, craftImage } from "@/data/craft";
import { POC_PRODUCTS } from "@/data/poc-products";
import { getCollectionsData } from "@/lib/collections";
import { fromPrice } from "@/lib/inventory";
import type { Product } from "@/types";

// Re-generate the homepage at most once a minute so newly-featured products
// (added via the admin panel) appear without a redeploy, while staying fast.
export const revalidate = 60;

/** The garment standing in the hero courtyard. */
const HERO_LOOK = "gold-zardozi-bridal-lehenga";

/** Studied on the homepage, in this order; any that are unpublished drop out. */
const CRAFT_PIECES = ["gold-zardozi-bridal-lehenga", "champagne-rose-embellished-set", "royal-blue-embellished-saree", "sage-pearl-coord", "citrine-floral-anarkali-set"];

/** Which real close-up waits behind the cloth for each occasion. */
const OCCASION_DETAIL: Record<string, { slug: string; id: string }> = {
  bridal: { slug: "champagne-rose-embellished-set", id: "bustier" },
  festive: { slug: "citrine-floral-anarkali-set", id: "threadwork" },
  cocktail: { slug: "royal-blue-embellished-saree", id: "buti" },
  pret: { slug: "peach-striped-embroidered-set", id: "frill" },
};

const FALLBACK_COLLECTIONS = [
  { slug: "bridal", name: "Bridal" },
  { slug: "festive", name: "Festive" },
  { slug: "cocktail", name: "Cocktail" },
  { slug: "pret", name: "Pret" },
];

export default async function HomePage() {
  const live = await getCollectionsData();
  // `getCollectionsData` answers with nothing when the database is unreachable;
  // the demo catalogue stands in so the page is never an empty shell.
  const products: Product[] = live.products.length > 0 ? live.products : POC_PRODUCTS;
  const collections = live.collections.length > 0 ? live.collections : FALLBACK_COLLECTIONS;
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  const worlds: World[] = collections.map((c) => ({
    slug: c.slug,
    name: c.name,
    products: products
      .filter((p) => p.collection?.slug === c.slug)
      .sort((a, b) => fromPrice(b.skus) - fromPrice(a.skus)),
  }));

  const occasions: Occasion[] = worlds
    .filter((w) => w.products.length > 0)
    .map((w) => {
      const pick = OCCASION_DETAIL[w.slug];
      const piece = pick && bySlug.get(pick.slug);
      const point = pick && CRAFT[pick.slug]?.points.find((x) => x.id === pick.id);
      return {
        slug: w.slug,
        name: w.name,
        href: hasRoom(w.slug) ? `#${w.slug}` : `/collections/${w.slug}`,
        count: w.products.length,
        from: Math.min(...w.products.map((p) => fromPrice(p.skus))),
        detail: piece && point ? { src: craftImage(pick.slug, pick.id), alt: `${piece.name}, ${point.label.toLowerCase()}`, piece: piece.name } : null,
      };
    });

  // Merchandised "new" wins; without it the newest pieces are the honest answer.
  // This is the only place on the page that uses `ProductCard`, whose
  // view-transition name must be unique per page.
  const tagged = products.filter((p) => p.tags.includes("new"));
  const arrivals = (tagged.length > 0 ? tagged : products.slice(0, 7)).toSorted((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

  const studies: CraftPiece[] = CRAFT_PIECES.flatMap((slug) => {
    const p = bySlug.get(slug);
    return p ? [{ slug, name: p.name, price: fromPrice(p.skus), material: p.material }] : [];
  });

  const hero = bySlug.get(HERO_LOOK);

  return (
    <>
      <Opening look={hero ? { name: hero.name, slug: hero.slug, price: fromPrice(hero.skus) } : null} />
      <OccasionIndex occasions={occasions} />
      <Worlds worlds={worlds} />
      <NewArrivals products={arrivals} />
      <CraftFeature pieces={studies} />
      <Making />
      <House />
      <MadeForYou />
      <ShopTheLook products={products} />
      <DstyleBox />
    </>
  );
}
