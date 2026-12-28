"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { CRAFT, craftImage } from "@/data/craft";
import { useDialog } from "@/hooks/use-dialog";
import { availabilityFor, fromPrice } from "@/lib/inventory";
import { flyToBag } from "@/lib/fly-to-bag";
import { isVideoUrl } from "@/lib/media";
import type { ProductCardData } from "@/lib/product-select";
import { cn, formatPrice, variantLabel } from "@/lib/utils";
import { useCartStore } from "@/store/cart";
import { useUIStore } from "@/store/ui";

/**
 * Quick view, also used by "Shop the look": photographs, price, live sizes and
 * the bag, without leaving the page. Opened with `openQuickView(product)`.
 */
export function QuickView() {
  const product = useUIStore((s) => s.quickView);
  const close = useUIStore((s) => s.closeQuickView);
  const reduced = useReducedMotion();
  const panelRef = useDialog<HTMLDivElement>(product !== null, close);

  return (
    <AnimatePresence>
      {product && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="fixed inset-0 z-50 bg-brand-ink/45"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={product.name}
            tabIndex={-1}
            initial={reduced ? { opacity: 0 } : { x: "100%" }}
            animate={reduced ? { opacity: 1 } : { x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col overflow-y-auto overscroll-contain bg-brand-ivory outline-none"
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="sticky top-0 z-10 -mb-12 grid h-12 w-12 shrink-0 place-items-center self-end bg-brand-ivory text-brand-ink"
            >
              <X size={20} strokeWidth={1.4} aria-hidden />
            </button>
            <QuickViewBody key={product.id} product={product} onClose={close} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function QuickViewBody({ product, onClose }: { product: ProductCardData; onClose: () => void }) {
  const sizes = availabilityFor(product.skus);
  // The exact variant, not its size: "M" can exist in two colours.
  const [skuId, setSkuId] = useState(() => (sizes.length === 1 && sizes[0].available ? sizes[0].skuId : ""));
  const manyColours = new Set(sizes.map((s) => s.color)).size > 1;
  const [error, setError] = useState("");
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const openEnquiry = useUIStore((s) => s.openEnquiry);
  const galleryRef = useRef<HTMLDivElement>(null);

  const stills = product.images.filter((i) => !isVideoUrl(i.url));
  const detail = CRAFT[product.slug]?.points[0];
  const chosen = sizes.find((s) => s.skuId === skuId);
  const anyAvailable = sizes.some((s) => s.available);

  const added = useRef(false);

  const add = async () => {
    // The panel is still sliding away after the first tap.
    if (added.current) return;
    if (!chosen) {
      setError("Choose a size first");
      return;
    }
    added.current = true;
    addItem(
      {
        skuId: chosen.skuId,
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        image: stills[0]?.url ?? "",
        size: chosen.size,
        color: chosen.color,
        price: chosen.price,
        quantity: 1,
        stock: chosen.stock,
      },
      { silent: true }
    );
    const image = galleryRef.current?.querySelector("img");
    onClose();
    await flyToBag(image);
    openCart();
  };

  return (
    <>
      <div ref={galleryRef} tabIndex={0} aria-label="Photographs" className="flex shrink-0 snap-x snap-mandatory gap-1 overflow-x-auto overscroll-x-contain bg-brand-ivory-deep hide-scrollbar">
        {stills.map((img, i) => (
          <div key={img.id} className="fit-screen relative aspect-[4/5] w-[92%] shrink-0 snap-start [--fit-gap:2rem]">
            <Image src={img.url} alt={img.altText ?? product.name} fill sizes="(min-width: 520px) 480px, 92vw" loading={i < 2 ? "eager" : "lazy"} /* the second one peeks in from the edge */ className="object-cover object-top" />
          </div>
        ))}
        {detail && (
          <div className="fit-screen relative aspect-[4/5] w-[92%] shrink-0 snap-start [--fit-gap:2rem]">
            <Image src={craftImage(product.slug, detail.id)} alt={`${product.name}: ${detail.label.toLowerCase()}`} fill sizes="(min-width: 520px) 480px, 92vw" className="object-cover" />
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <h2 className="display-3 text-brand-ink">{product.name}</h2>
        <p className="mt-2 font-sans text-[16px] text-brand-ink tabular-nums">{formatPrice(chosen?.price ?? fromPrice(product.skus))}</p>

        <fieldset className="mt-6">
          <legend className="mb-3 font-sans text-[13px] text-brand-ink-soft">Size</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <button
                key={s.skuId}
                type="button"
                disabled={!s.available}
                aria-pressed={skuId === s.skuId}
                onClick={() => {
                  setSkuId(s.skuId);
                  setError("");
                }}
                className={cn(
                  "min-h-12 min-w-12 border px-4 font-sans text-[14px] transition-colors",
                  skuId === s.skuId ? "border-brand-ink bg-brand-ink text-brand-ivory" : "border-brand-ink/30 text-brand-ink hover:border-brand-ink",
                  !s.available && "cursor-not-allowed border-brand-line text-brand-grey-dark line-through hover:border-brand-line"
                )}
              >
                {manyColours ? variantLabel(s) : s.size}
              </button>
            ))}
          </div>
          <p aria-live="polite" className="mt-3 min-h-5 font-sans text-[13px] text-brand-wine">
            {error || (chosen?.lowStock ? `Only ${chosen.stock} left in this size` : "")}
          </p>
        </fieldset>

        <div className="mt-auto grid gap-2.5 pt-4">
          {anyAvailable ? (
            <button type="button" onClick={add} className="btn-primary min-h-13">
              Add to Bag
            </button>
          ) : (
            <button type="button" onClick={() => openEnquiry({ intent: "prebook", productName: product.name })} className="btn-primary min-h-13">
              Sold out. Ask about this piece
            </button>
          )}
          <Link href={`/products/${product.slug}`} onClick={onClose} className="btn-secondary min-h-13">
            View full details
          </Link>
        </div>
      </div>
    </>
  );
}
