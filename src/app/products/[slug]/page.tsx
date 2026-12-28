import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getPocProductBySlug, getRelatedPocProducts } from "@/lib/poc-products";
import { ProductGallery } from "@/components/product/ProductGallery";
import { ProductActions, ProductMobileBar } from "@/components/product/ProductActions";
import { CraftExplorer } from "@/components/product/CraftExplorer";
import { ProductTrust } from "@/components/product/ProductTrust";
import { ProductOffers, type StoreOffer } from "@/components/product/ProductOffers";
import {
  ProductTabs,
  type TabReview,
  type TabSize,
  type TabSpec,
} from "@/components/product/ProductTabs";
import { AppointmentButton } from "@/components/store/AppointmentButton";
import { ProductRail } from "@/components/store/ProductRail";
import { TrackProductView, RecentlyViewedStrip } from "@/components/store/RecentlyViewed";
import { JsonLd } from "@/components/JsonLd";
import { CRAFT } from "@/data/craft";
import { RETURN_WINDOW_DAYS } from "@/lib/account";
import { fromPrice } from "@/lib/inventory";
import { discountPercent } from "@/lib/pricing";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { getStoreConfig } from "@/lib/settings";
import { productSchema, breadcrumbSchema } from "@/lib/structured-data";
import { formatPrice } from "@/lib/utils";
import type { ProductImage, ProductVideo, SKU, Product } from "@/types";

/**
 * Two reels are attached to the wrong garment in the catalogue: one shows a
 * silver sequinned lehenga on the gold Tassel-Work page, the other a red bridal
 * lehenga on the teal Mirror-Work page. A customer must not be shown a different
 * piece from the one they are buying, so the pages skip them. Remove this once
 * the two rows are deleted or re-assigned in the admin panel.
 */
const MISFILED_CLIPS: Record<string, string> = {
  "tassel-work-lehenga": "/hero/hero.mp4",
  "auspicious-hue-lehenga": "/products/festive-lehenga.mp4",
};

/** `null` stays `null`; a Prisma `Decimal` becomes a plain number. */
function toMoney(v: unknown): number | null {
  return v == null ? null : Number(v);
}

function serializeSkus(skus: Array<{ price: unknown } & Record<string, unknown>>): SKU[] {
  return skus.map((s) => ({ ...s, price: Number(s.price), mrp: toMoney(s.mrp) })) as SKU[];
}

function serializeProducts(
  products: Array<{ basePrice: unknown; skus: Array<{ price: unknown } & Record<string, unknown>>; [key: string]: unknown }>
): Product[] {
  return products.map((p) => ({
    ...p,
    basePrice: Number(p.basePrice),
    mrp: toMoney(p.mrp),
    skus: serializeSkus(p.skus),
  })) as unknown as Product[];
}

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Wrapped in React's `cache()` because this runs twice per render — once in
 * `generateMetadata` and once in the page body. Next dedupes `fetch()` calls
 * automatically but knows nothing about a Prisma call, so without this every
 * product page issued the same four-table join to Postgres twice.
 */
const getProductFromDb = cache(async (slug: string) => {
  return prisma.product.findUnique({
    where: { slug, isVisible: true },
    include: {
      images: { orderBy: { sortOrder: "asc" } },
      videos: { orderBy: { sortOrder: "asc" } },
      skus: { orderBy: [{ sortOrder: "asc" }, { size: "asc" }] },
      collection: { select: { id: true, name: true, slug: true } },
    },
  });
});

/**
 * Prerender every visible product at build time and refresh on a 5-minute
 * window.
 *
 * Before this the PDP was `ƒ` — server-rendered per request — and a measured
 * cold request took 2.5s of sequential Postgres round trips before a single
 * byte reached the browser. It is the second-most-visited route on the site and
 * the one a paid campaign lands on; it cannot be paying for a database render
 * per visitor at launch traffic.
 *
 * `dynamicParams` stays at its default (`true`), so a product added after the
 * build still renders on demand and is cached from then on. Admin edits do not
 * wait out the window — `refreshStorefront()` in the admin product routes calls
 * `revalidatePath("/products/[slug]", "page")`.
 */
export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const products = await prisma.product.findMany({
      where: { isVisible: true },
      select: { slug: true },
    });
    return products.map((p) => ({ slug: p.slug }));
  } catch {
    // No database reachable at build time — every page just renders on demand.
    return [];
  }
}

async function getRelatedFromDb(productId: string, collectionId: string | null) {
  return prisma.product.findMany({
    where: {
      isVisible: true,
      NOT: { id: productId },
      ...(collectionId ? { collectionId } : {}),
    },
    take: 4,
    include: {
      // These 4 products only ever render as `ProductCard`s in "You may also
      // like", which reads at most 2 images and never touches video — same
      // reasoning as the homepage rails' query.
      images: { orderBy: { sortOrder: "asc" }, take: 2 },
      skus: { orderBy: [{ sortOrder: "asc" }, { size: "asc" }] },
      collection: { select: { id: true, name: true, slug: true } },
    },
  });
}

/**
 * Rating summary for the product page. Feeds both the JSON-LD block and the
 * Reviews tab, so the star average a shopper reads and the one Google reads are
 * the same aggregate. Absent when the piece has no reviews.
 */
async function getRatingSummary(productId: string) {
  try {
    const [agg, latest] = await Promise.all([
      prisma.review.aggregate({
        where: { productId, isHidden: false },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      prisma.review.findMany({
        where: { productId, isHidden: false },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          rating: true,
          title: true,
          body: true,
          createdAt: true,
          user: { select: { name: true } },
        },
      }),
    ]);

    if (agg._count.rating === 0 || agg._avg.rating === null) return null;
    return {
      rating: { average: agg._avg.rating, count: agg._count.rating },
      reviews: latest.map((r) => ({
        id: r.id,
        rating: r.rating,
        title: r.title,
        body: r.body,
        createdAt: r.createdAt,
        author: r.user.name ?? "Verified buyer",
      })),
    };
  } catch {
    return null;
  }
}

/** One fixed locale, resolved on the server, so no date is re-formatted client-side. */
const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/**
 * Coupons a shopper could actually redeem against this piece right now:
 * switched on, inside their window, not fully redeemed, and either unscoped or
 * scoped to this product or its collection. Every field of the rendered offer
 * is a column on the row — nothing is composed here, so a store with no live
 * coupons shows no offers block at all.
 */
async function getLiveOffers(
  productId: string,
  collectionId: string | null
): Promise<StoreOffer[]> {
  try {
    const now = new Date();
    const rows = await prisma.coupon.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          {
            OR: [
              { AND: [{ productIds: { isEmpty: true } }, { collectionIds: { isEmpty: true } }] },
              { productIds: { has: productId } },
              ...(collectionId ? [{ collectionIds: { has: collectionId } }] : []),
            ],
          },
        ],
      },
      // Soonest to expire first, so a code about to lapse is the one on screen.
      orderBy: [{ expiresAt: "asc" }, { createdAt: "desc" }],
      take: 8,
      select: {
        id: true,
        code: true,
        description: true,
        type: true,
        value: true,
        maxDiscount: true,
        minOrder: true,
        buyQty: true,
        getQty: true,
        expiresAt: true,
        usageLimit: true,
        usageCount: true,
        firstOrderOnly: true,
      },
    });

    return rows
      // A fully redeemed code is dead; Prisma can't compare two columns in the
      // filter, so the cap is applied here.
      .filter((c) => c.usageLimit == null || c.usageCount < c.usageLimit)
      .slice(0, 3)
      .map((c) => {
        // Mirrors `describe()` in lib/coupons.ts — the label a shopper sees at
        // checkout when the same code is applied.
        const value = Number(c.value);
        let label: string;
        switch (c.type) {
          case "PERCENT":
            label = `${value}% off`;
            break;
          case "FIXED":
            label = `${formatPrice(value)} off`;
            break;
          case "FREE_SHIPPING":
            label = "Free shipping";
            break;
          case "BUY_X_GET_Y":
            label = `Buy ${c.buyQty ?? 0} get ${c.getQty ?? 0} free`;
            break;
          default:
            label = "Discount applied";
        }

        const terms: string[] = [];
        if (c.minOrder != null) terms.push(`Minimum order ${formatPrice(Number(c.minOrder))}`);
        if (c.type === "PERCENT" && c.maxDiscount != null) {
          terms.push(`Up to ${formatPrice(Number(c.maxDiscount))}`);
        }
        if (c.firstOrderOnly) terms.push("First order only");
        if (c.expiresAt) terms.push(`Ends ${DATE_FORMAT.format(c.expiresAt)}`);

        return { id: c.id, code: c.code, label, description: c.description, terms };
      });
  } catch {
    // No database (the POC catalogue path) — there are no live coupons to show.
    return [];
  }
}

/** Product photos are absolute Cloudinary URLs; POC fixtures are site-relative. */
function toAbsoluteImage(url: string): string {
  return /^https?:\/\//.test(url) ? url : absoluteUrl(url);
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;

  let product: { name: string; description: string; images: { url: string; altText: string | null }[] } | null =
    null;

  try {
    product = await getProductFromDb(slug);
  } catch {
    // DB unreachable — see the note in the page component. Only this branch
    // may reach for the POC fixtures.
    product = getPocProductBySlug(slug) ?? null;
  }

  // Unknown slug: the page itself will 404, so emit nothing rather than a
  // half-built card for a URL that doesn't exist.
  if (!product) return {};

  return pageMetadata({
    title: product.name,
    description: product.description,
    path: `/products/${slug}`,
    // Up to four images — enough for a rich card without bloating the head.
    images: product.images.slice(0, 4).map((i) => ({
      url: toAbsoluteImage(i.url),
      alt: i.altText ?? product.name,
    })),
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;

  let product: Awaited<ReturnType<typeof getProductFromDb>> | ReturnType<typeof getPocProductBySlug> = null;
  let related: Product[] = [];
  let isActive = true;
  let fromPoc = false;

  /**
   * The POC fixtures are a degradation path for an unreachable database, and
   * nothing else.
   *
   * They used to be reached whenever `getProductFromDb` returned null — but
   * that query filters `isVisible: true`, so a product the admin had
   * deliberately hidden also returned null. Six of the seeded slugs are
   * identical to POC slugs (`tassel-work-lehenga`, `emerald-anarkali`, …), so
   * unpublishing a real piece silently replaced it with a demo listing at the
   * same URL — fake price, fake stock, still buyable. Hidden or deleted now
   * means 404, which is what it always meant everywhere else.
   */
  try {
    product = await getProductFromDb(slug);
    if (product) {
      const rawRelated = await getRelatedFromDb(product.id, product.collectionId);
      related = serializeProducts(rawRelated);
      isActive = true;
    }
  } catch {
    const poc = getPocProductBySlug(slug);
    if (poc) {
      product = poc;
      related = getRelatedPocProducts(slug);
      isActive = poc.isActive;
      fromPoc = true;
    }
  }

  if (!product) notFound();

  const serializedSkus: SKU[] = fromPoc
    ? (product.skus as SKU[])
    : serializeSkus(product.skus as Array<{ price: unknown } & Record<string, unknown>>);
  const images = (product.images as ProductImage[]).filter((i) => MISFILED_CLIPS[product.slug] !== i.url);
  // POC fixtures predate product video, so the field is simply absent there.
  const videos = ((product as { videos?: ProductVideo[] }).videos ?? []) as ProductVideo[];
  const primaryImage = images.find((i) => i.isPrimary) ?? images[0];
  const collectionSlug = product.collection?.slug;

  // Garment attributes, rendered as one spec list — only what's filled in.
  const specs = (
    [
      ["Fabric", (product as { fabric?: string | null }).fabric] as [string, string | null | undefined],
      ["Material", product.material],
      ["Sleeve", (product as { sleeve?: string | null }).sleeve],
      ["Neck", (product as { neck?: string | null }).neck],
      ["Length", (product as { length?: string | null }).length],
      [
        "Colour",
        Array.from(new Set(serializedSkus.map((s) => s.color).filter(Boolean))).join(", "),
      ],
      ["Sizes", Array.from(new Set(serializedSkus.map((s) => s.size))).join(" · ")],
      ["Delivery", (product as { deliveryTime?: string | null }).deliveryTime],
    ]
  ).filter((row): row is [string, string] => Boolean(row[1]));

  // Ratings, coupons and store config only exist for real catalogue rows; the
  // POC catalogue runs with no database at all.
  const [ratings, offers, storeConfig] = await Promise.all([
    fromPoc ? Promise.resolve(null) : getRatingSummary(product.id),
    fromPoc
      ? Promise.resolve<StoreOffer[]>([])
      : getLiveOffers(product.id, (product as { collectionId?: string | null }).collectionId ?? null),
    getStoreConfig(),
  ]);

  // Price row. `mrp` is a Prisma Decimal on the database path and a plain
  // number on the POC path, so it goes through the same money serialiser as
  // every other amount on this page.
  const price = fromPrice(serializedSkus);
  const mrp = toMoney((product as { mrp?: unknown }).mrp);
  const savedPercent = discountPercent(price, mrp);
  const hasPriceRange = new Set(serializedSkus.map((s) => s.price)).size > 1;

  // "Inclusive of all taxes" is only true when GST is switched on, the piece
  // isn't exempt, and its price already contains the tax.
  const taxRow = product as { priceIncludesGst?: boolean; gstExempt?: boolean };
  const taxInclusive =
    storeConfig.gstEnabled &&
    !taxRow.gstExempt &&
    (taxRow.priceIncludesGst ?? storeConfig.pricesIncludeGst);

  const tabSpecs: TabSpec[] = specs.map(([label, value]) => ({ label, value }));

  // One entry per size the piece is cut in; "in stock" is derived from the SKU
  // count, exactly as the size chips derive it.
  const tabSizes: TabSize[] = Array.from(
    serializedSkus
      .reduce((acc, sku) => {
        const previous = acc.get(sku.size);
        acc.set(sku.size, {
          size: sku.size,
          inStock: (previous?.inStock ?? false) || ((sku.isActive ?? true) && sku.stock > 0),
        });
        return acc;
      }, new Map<string, TabSize>())
      .values()
  );

  const tabReviews: TabReview[] = (ratings?.reviews ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    date: DATE_FORMAT.format(r.createdAt),
    author: r.author,
  }));

  const jsonLd = [
    productSchema({
      name: product.name,
      slug: product.slug,
      description: product.description,
      material: product.material,
      images: images.map((i) => ({ url: toAbsoluteImage(i.url) })),
      collectionName: product.collection?.name ?? null,
      skus: serializedSkus.map((s) => ({
        skuCode: s.skuCode,
        size: s.size,
        color: s.color,
        price: s.price,
        stock: s.stock,
      })),
      basePrice: Number(product.basePrice),
      rating: ratings?.rating ?? null,
      reviews: ratings?.reviews,
    }),
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Collections", path: "/collections" },
      ...(product.collection
        ? [{ name: product.collection.name, path: `/collections/${product.collection.slug}` }]
        : []),
      { name: product.name, path: `/products/${product.slug}` },
    ]),
  ];

  return (
    // The floor clears the sticky mobile buy bar *and* the iOS home indicator
    // underneath it, so the last strip is never trapped behind the bar.
    <div className="bg-brand-ivory pt-[var(--chrome-h,100px)] pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pt-[var(--chrome-h,112px)] lg:pb-0">
      <JsonLd data={jsonLd} />

      {/* Private Boutique: photographs on the left three-fifths, one quiet
          purchase panel that stays beside them on the right. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ProductGallery images={images} videos={videos} productName={product.name} transitionName={`product-${product.id}`} />

        <div className="px-5 pt-6 sm:px-8 lg:px-[clamp(2rem,4vw,4.5rem)] lg:pt-8 lg:pb-16">
          <div className="lg:sticky lg:top-[100px]">
            <nav aria-label="Breadcrumb" className="font-sans text-[13px] text-brand-ink-soft">
              <ol className="flex flex-wrap gap-x-2">
                <li>
                  <Link href="/collections" transitionTypes={["nav-back"]} className="inline-flex min-h-11 items-center hover:text-brand-ink lg:min-h-8">
                    Collections
                  </Link>
                </li>
                {product.collection && (
                  <li className="flex items-center gap-x-2">
                    <span aria-hidden>/</span>
                    <Link href={`/collections/${collectionSlug}`} transitionTypes={["nav-back"]} className="inline-flex min-h-11 items-center hover:text-brand-ink lg:min-h-8">
                      {product.collection.name}
                    </Link>
                  </li>
                )}
              </ol>
            </nav>

            <h1 className="mt-2 font-display text-[clamp(2.1rem,3.4vw,3.5rem)] leading-[1.02] tracking-[-0.015em] text-brand-ink text-balance">
              {product.name}
            </h1>

            {/* Wraps rather than overflows: at 320px the price, its compare-at
                and the saving chip do not fit on one line. */}
            <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-sans text-[1.25rem] text-brand-ink tabular-nums">
              {formatPrice(price)}
              {savedPercent != null && mrp != null && (
                <>
                  <s className="price-was text-[14px]">{formatPrice(mrp)}</s>
                  <span className="text-[14px] text-brand-wine">{savedPercent}% off</span>
                </>
              )}
              {hasPriceRange && <span className="text-[14px] text-brand-ink-soft">onwards</span>}
            </p>
            {taxInclusive && <p className="mt-1 font-sans text-[13px] text-brand-ink-soft">Inclusive of GST</p>}

            {product.material && (
              <p className="mt-5 max-w-[46ch] font-sans text-[15px] leading-relaxed text-brand-ink-soft">{product.material}</p>
            )}
            {CRAFT[product.slug] && (
              <a href="#craft" className="link-quiet text-brand-ink">
                Explore the craft
              </a>
            )}

            {/* Laptop / desktop purchase panel */}
            <div className="mt-6 hidden lg:block">
              <ProductActions
                productId={product.id}
                productName={product.name}
                productSlug={product.slug}
                primaryImage={primaryImage}
                skus={serializedSkus}
                isActive={isActive}
                deliveryTime={(product as { deliveryTime?: string | null }).deliveryTime}
                mrp={mrp}
                freeShippingThreshold={storeConfig.freeShippingThreshold}
              />
            </div>
          </div>
        </div>
      </div>

      {CRAFT[product.slug] && (
        <section id="craft" aria-labelledby="craft-title" className="mt-12 scroll-mt-16 bg-brand-purple px-5 py-14 text-brand-ivory sm:px-8 lg:mt-20 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-24">
          <h2 id="craft-title" className="display-1 mb-8 lg:mb-14">
            Explore <span className="italic">the</span> Craft
          </h2>
          <CraftExplorer slug={product.slug} productName={product.name} material={product.material}>
            <AppointmentButton className="btn-line-ivory w-full" productName={product.name}>
              Consult Dipti Shah
            </AppointmentButton>
          </CraftExplorer>
        </section>
      )}

      <div className="grid gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-20 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-24">
        <ProductTabs
          description={product.description}
          specs={tabSpecs}
          fabric={(product as { fabric?: string | null }).fabric}
          material={product.material}
          careInstr={product.careInstr}
          lengthNote={(product as { length?: string | null }).length}
          sizes={tabSizes}
          deliveryTime={(product as { deliveryTime?: string | null }).deliveryTime}
          shippingFlat={storeConfig.shippingFlat}
          freeShippingThreshold={storeConfig.freeShippingThreshold}
          codFee={storeConfig.codEnabled ? storeConfig.codFee : null}
          returnWindowDays={RETURN_WINDOW_DAYS}
          rating={ratings?.rating ?? null}
          reviews={tabReviews}
        />
        <div className="space-y-12">
          {/* Renders nothing at all when no coupon is live for this piece. */}
          <ProductOffers offers={offers} />
          <ProductTrust
            price={price}
            fabric={(product as { fabric?: string | null }).fabric ?? product.material}
            deliveryTime={(product as { deliveryTime?: string | null }).deliveryTime}
            freeShippingThreshold={storeConfig.freeShippingThreshold}
            codFee={storeConfig.codEnabled ? storeConfig.codFee : null}
          />
        </div>
      </div>

      {/* Renders nothing when there is nothing related to show. */}
      <ProductRail products={related} title="You may also like" className="bg-brand-paper" />

      <TrackProductView productId={product.id} />
      <RecentlyViewedStrip excludeId={product.id} excludeIds={related.map((r) => r.id)} className="px-5 py-14 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)]" />

      <ProductMobileBar
        productId={product.id}
        productName={product.name}
        productSlug={product.slug}
        primaryImage={primaryImage}
        skus={serializedSkus}
        isActive={isActive}
        deliveryTime={(product as { deliveryTime?: string | null }).deliveryTime}
        mrp={mrp}
        freeShippingThreshold={storeConfig.freeShippingThreshold}
      />
    </div>
  );
}
