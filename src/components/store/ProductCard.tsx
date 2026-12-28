"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useSession } from "next-auth/react";
import { CRAFT, craftImage } from "@/data/craft";
import { availabilityFor } from "@/lib/inventory";
import { isVideoUrl, videoUrl, videoPosterUrl } from "@/lib/media";
import { cn, formatPrice } from "@/lib/utils";
import { discountPercent } from "@/lib/pricing";
import { useAuthModal } from "@/store/auth-modal";
import { useUIStore } from "@/store/ui";
import { useWishlist } from "@/hooks/useWishlist";
import { ViewTransition } from "@/lib/view-transition";
import type { ProductCardData } from "@/lib/product-select";

interface ProductCardProps {
  /** Exactly the columns `productCardSelect` returns — see `@/lib/product-select`. */
  product: ProductCardData;
  /**
   * Above-the-fold card. Loads eagerly at high fetch priority instead of
   * lazily. Deliberately *not* wired to `<Image preload>`: a grid has several
   * LCP candidates depending on viewport, and Next 16 warns against preloading
   * in that case (it would inject one `<link rel=preload>` per card).
   */
  priority?: boolean;
  /** Denser variant for rails, the wishlist and account grids. */
  compact?: boolean;
  /** `sizes` for layouts whose cards aren't a quarter of the page. */
  sizes?: string;
}

/**
 * Widths the card actually renders at across every grid that mounts it
 * (collections 2-col / 4-col, the rails, account grids). Rounded up to the
 * widest of the overlapping layouts so no breakpoint ever gets served an image
 * narrower than its box.
 */
const SIZES_DEFAULT = "(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 72vw";
const SIZES_COMPACT = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 60vw";

/**
 * Units left across every size before the card calls a piece scarce.
 *
 * Card-level scarcity is about the *piece* being almost gone, not one size:
 * in a couture catalogue a size rarely runs past three units, so a per-size
 * test would flag everything at once and say nothing. Per-size warnings belong
 * on the product page, where the shopper is choosing a size.
 */
const LOW_STOCK_UNITS = 3;

export function ProductCard({ product, priority = false, compact = false, sizes }: ProductCardProps) {
  const { data: session } = useSession();
  const openAuth = useAuthModal((s) => s.open);
  const openQuickView = useUIStore((s) => s.openQuickView);
  const { isWishlisted, toggle } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  // Second views only start downloading once a pointer or finger reaches the
  // card, so scrolling past a grid costs one photograph per piece.
  const [touched, setTouched] = useState(false);

  const primary = product.images.find((i) => i.isPrimary) ?? product.images[0];
  const primaryIsVideo = primary ? isVideoUrl(primary.url) : false;
  const second = primaryIsVideo ? undefined : product.images.find((i) => i.url !== primary?.url && !isVideoUrl(i.url));
  const study = CRAFT[product.slug]?.points;
  // With no second photograph, the close-up is the second genuine view.
  const detail = study?.[0] && { url: craftImage(product.slug, study[0].id), label: study[0].label };
  const hover = second?.url ?? detail?.url;
  const frames = [second?.url, detail?.url].filter((u): u is string => Boolean(u));

  // The card advertises the cheapest size. That size's own compare-at wins over
  // the product-level one so a per-size markdown is never overstated; the
  // product MRP is the fallback for catalogues that only price at the top level.
  const cheapest = product.skus.length ? product.skus.reduce((lo, s) => (s.price < lo.price ? s : lo)) : null;
  const price = cheapest?.price ?? product.basePrice;
  const mrp = cheapest?.mrp ?? product.mrp ?? null;
  const discount = discountPercent(price, mrp);

  const variants = availabilityFor(product.skus);
  const colours = [...new Set(variants.map((v) => v.color).filter(Boolean))].join(", ");
  const unitsLeft = variants.reduce((n, v) => n + (v.available ? v.stock : 0), 0);
  // One line, the one that most changes the decision. "New" is not it.
  const notice =
    variants.length > 0 && unitsLeft === 0
      ? "Sold out"
      : unitsLeft > 0 && unitsLeft <= LOW_STOCK_UNITS
        ? `Last ${unitsLeft === 1 ? "piece" : `${unitsLeft} pieces`}`
        : discount !== null
          ? `${discount}% off`
          : null;

  const imageSizes = sizes ?? (compact ? SIZES_COMPACT : SIZES_DEFAULT);
  const href = `/products/${product.slug}`;

  return (
    <article className="group relative w-full" onTouchStart={() => setTouched(true)} onPointerEnter={() => setTouched(true)}>
      <div className={cn("relative overflow-hidden bg-brand-ivory-deep", compact ? "aspect-[4/5]" : "aspect-[3/4]")}>
        <Link
          href={href}
          aria-label={product.name}
          draggable={false}
          className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain hide-scrollbar [@media(hover:hover)]:overflow-hidden"
        >
          <span className="relative block h-full w-full shrink-0 snap-start">
            {!primary ? (
              <span className="absolute inset-0 grid place-items-center font-display text-5xl text-brand-gold-deep">
                {product.name.charAt(0)}
              </span>
            ) : primaryIsVideo ? (
              <video
                src={videoUrl(primary.url)}
                poster={videoPosterUrl(primary.url)}
                autoPlay
                muted
                loop
                playsInline
                // The poster paints immediately; the clip only starts fetching
                // once the browser decides the card is worth it.
                preload="none"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <ViewTransition name={`product-${product.id}`} share="morph">
                  <Image
                    src={primary.url}
                    alt={primary.altText ?? product.name}
                    fill
                    sizes={imageSizes}
                    loading={priority ? "eager" : "lazy"}
                    fetchPriority={priority ? "high" : undefined}
                    className="object-cover object-top"
                  />
                </ViewTransition>
                {hover && touched && (
                  /* Pointer devices only: `hidden` until the pointer can hover. */
                  <Image
                    src={hover}
                    alt=""
                    aria-hidden
                    fill
                    sizes={imageSizes}
                    loading="eager"
                    className="hidden object-cover object-top opacity-0 transition-opacity duration-700 ease-lux group-hover:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:block"
                  />
                )}
              </>
            )}
          </span>
          {frames.map((url) => (
            <span key={url} className="relative block h-full w-full shrink-0 snap-start bg-brand-ivory-deep [@media(hover:hover)]:hidden">
              {touched && <Image src={url} alt="" fill sizes={imageSizes} className="object-cover object-top" />}
            </span>
          ))}
        </Link>

        {!compact && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between opacity-0 transition-opacity duration-500 ease-lux group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:flex">
            <button
              type="button"
              onClick={() => openQuickView(product)}
              aria-label={`Quick view: ${product.name}`}
              className="pointer-events-auto min-h-11 bg-brand-ivory px-5 font-sans text-[13px] text-brand-ink transition-colors hover:bg-brand-ink hover:text-brand-ivory"
            >
              Quick view
            </button>
            {touched && second && detail && (
              <span className="relative block h-28 w-[5.6rem] overflow-hidden">
                <Image src={detail.url} alt="" aria-hidden fill sizes="90px" loading="lazy" className="object-cover" />
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-start justify-between gap-2 sm:mt-4">
        <div className="min-w-0">
          <h3>
            <Link
              href={href}
              className={cn("product-title block text-[14px] sm:text-[15px]", compact ? "line-clamp-1" : "line-clamp-2")}
            >
              {product.name}
            </Link>
          </h3>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 font-sans text-[14px] text-brand-ink tabular-nums">
            {formatPrice(price)}
            {/* Gated on `discount`, not on `mrp`, so a compare-at that doesn't
                actually beat the price never renders a pointless strikethrough. */}
            {discount !== null && mrp !== null && <s className="price-was text-[12px]">{formatPrice(mrp)}</s>}
          </p>
        </div>
        <button
          type="button"
          onClick={() => (session?.user ? toggle(product.id) : openAuth())}
          aria-pressed={wishlisted}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className="-mt-2.5 -mr-2.5 grid h-11 w-11 shrink-0 place-items-center text-brand-ink"
        >
          <Heart size={18} strokeWidth={1.3} aria-hidden className={cn("transition-colors", wishlisted ? "fill-brand-wine stroke-brand-wine" : "fill-transparent")} />
        </button>
      </div>

      {!compact && (
        <div className="mt-1.5 font-sans text-[12px] leading-relaxed text-brand-ink-soft">
          <p>
            {variants.map((v, i) => (
              <span key={v.skuId}>
                {i > 0 && " "}
                {v.available ? (
                  <span className="mr-1.5">{v.size === "Free" ? "Free size" : v.size}</span>
                ) : (
                  <s className="mr-1.5 text-brand-grey-dark" aria-label={`${v.size}, sold out`}>{v.size}</s>
                )}
              </span>
            ))}
            {colours && <span className="text-brand-grey-dark">{colours}</span>}
          </p>
          {notice && <p className="text-brand-wine">{notice}</p>}
          {/* Touch has no hover, so the same shortcut sits in the flow. */}
          <button
            type="button"
            onClick={() => openQuickView(product)}
            aria-label={`Choose a size: ${product.name}`}
            className="link-quiet text-brand-ink [@media(hover:hover)]:hidden"
          >
            Choose size
          </button>
        </div>
      )}
    </article>
  );
}
