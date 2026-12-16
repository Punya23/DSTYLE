import type { ProductImage } from "@/types";

function productImages(
  slug: string,
  files: string[],
  alt: string,
  extra?: ProductImage[]
): ProductImage[] {
  const photos = files.map((file, i) => ({
    id: `${slug}-img-${i}`,
    url: `/products/${slug}/${file}`,
    altText: `${alt} — view ${i + 1}`,
    sortOrder: i,
    isPrimary: i === 0,
  }));
  return extra ? [...photos, ...extra.map((e, i) => ({ ...e, sortOrder: photos.length + i }))] : photos;
}

export const COLLECTION_BANNERS: Record<string, string> = {
  bridal: "/collections/bridal.jpg",
  festive: "/collections/festive.jpg",
  cocktail: "/collections/cocktail.jpg",
  pret: "/collections/pret.jpg",
};

/** Build multi-angle image sets per POC product */
export function getPocProductImages(slug: string, name: string): ProductImage[] {
  switch (slug) {
    case "tassel-work-lehenga":
      return productImages(slug, ["01.jpg", "02.jpg", "03.jpg"], name, [
        {
          id: `${slug}-video`,
          url: "/hero/hero.mp4",
          altText: `${name} — film`,
          sortOrder: 3,
          isPrimary: false,
        },
      ]);
    case "auspicious-hue-lehenga":
      return productImages(slug, ["01.jpg", "02.jpg"], name, [
        {
          id: `${slug}-video`,
          url: "/products/festive-lehenga.mp4",
          altText: `${name} — film`,
          sortOrder: 2,
          isPrimary: false,
        },
      ]);
    case "ivory-zardozi-saree":
      return productImages(slug, ["01.jpg", "02.jpg"], name);
    case "emerald-anarkali":
      return productImages(slug, ["01.jpg", "02.jpg", "03.jpg"], name);
    case "sand-organza-dupatta":
      return productImages(slug, ["01.jpg", "02.jpg", "03.jpg"], name);
    case "rose-gold-sharara":
      return productImages(slug, ["01.jpg", "02.jpg"], name);
    default:
      return [];
  }
}
