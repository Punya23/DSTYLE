"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { X, Minus, Plus, Bookmark, Heart, AlertTriangle } from "lucide-react";
import { useCartStore } from "@/store/cart";
import { useDialog } from "@/hooks/use-dialog";
import { useCartQuote } from "@/hooks/use-cart-quote";
import { formatPrice } from "@/lib/utils";
import { CouponField, PriceBreakdown } from "@/components/store/PriceBreakdown";
import type { CartItem } from "@/types";

export function CartDrawer() {
  const {
    items,
    saved,
    isOpen,
    closeCart,
    removeItem,
    updateQuantity,
    saveForLater,
    moveToCart,
    removeSaved,
    hydrateSaved,
  } = useCartStore();

  const { quote, loading, couponError, problems } = useCartQuote();

  const panelRef = useDialog<HTMLDivElement>(isOpen, closeCart);

  // Pull the signed-in shopper's parked items in once the drawer is opened.
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetch("/api/saved")
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items) && data.items.length > 0) {
          hydrateSaved(data.items as CartItem[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, hydrateSaved]);

  const addToWishlist = (productId: string) => {
    void fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId }),
    }).catch(() => {});
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 bg-brand-ink/45"
            onClick={closeCart}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Your bag"
            tabIndex={-1}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.4, ease: [0.25, 1, 0.5, 1] }}
            className="fixed top-0 right-0 bottom-0 z-50 w-full max-w-[480px] bg-brand-ivory flex flex-col outline-none"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 h-[72px] border-b border-brand-ivory-deep">
              <h2 className="font-display text-[1.6rem] text-brand-ink">
                Your Bag <span className="font-sans text-[14px] text-brand-ink-soft tabular-nums">{items.length}</span>
              </h2>
              <button onClick={closeCart} className="-mr-3 grid h-11 w-11 place-items-center text-brand-ink" aria-label="Close bag">
                <X size={20} />
              </button>
            </div>

            {items.length === 0 && saved.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6">
                <p className="font-display text-[2rem] text-brand-ink">Your bag is empty</p>
                <Link href="/collections" onClick={closeCart} className="btn-secondary">
                  Explore Collections
                </Link>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6 sm:px-6">
                  {items.map((item) => {
                    const problem = problems.find((p) => p.skuId === item.skuId);
                    return (
                      <div key={item.skuId} className="flex gap-4">
                        <Link
                          href={`/products/${item.productSlug}`}
                          onClick={closeCart}
                          className="relative h-28 w-[5.6rem] shrink-0 bg-brand-ivory-deep overflow-hidden min-[360px]:h-36 min-[360px]:w-[7.2rem]"
                        >
                          {item.image && (
                            <Image
                              src={item.image}
                              alt={item.productName}
                              fill
                              className="object-cover object-top"
                              sizes="116px"
                            />
                          )}
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link href={`/products/${item.productSlug}`} onClick={closeCart}>
                            <p className="text-[15px] font-sans text-brand-ink leading-snug line-clamp-2">
                              {item.productName}
                            </p>
                          </Link>
                          <p className="text-[13px] font-sans text-brand-ink-soft mt-1">
                            Size: {item.size}
                            {item.color && ` · ${item.color}`}
                          </p>

                          {/* Server-side stock truth, surfaced before checkout. */}
                          {problem && (
                            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-sans text-brand-wine leading-snug">
                              <AlertTriangle size={11} className="shrink-0" />
                              {problem.available === 0
                                ? "Just sold out"
                                : `Only ${problem.available} left`}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-3">
                            <div className="flex items-center border border-brand-ink/25">
                              <button
                                onClick={() => updateQuantity(item.skuId, item.quantity - 1)}
                                className="grid h-11 w-11 place-items-center transition-colors hover:bg-brand-ivory-deep"
                                aria-label="Decrease quantity"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="min-w-8 text-center font-sans text-[14px] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => updateQuantity(item.skuId, item.quantity + 1)}
                                disabled={item.quantity >= item.stock}
                                className="grid h-11 w-11 place-items-center transition-colors hover:bg-brand-ivory-deep disabled:opacity-40"
                                aria-label="Increase quantity"
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                            <p className="text-[15px] font-sans text-brand-ink tabular-nums">
                              {formatPrice(item.price * item.quantity)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 mt-1">
                            <button
                              onClick={() => saveForLater(item.skuId)}
                              className="flex min-h-11 items-center gap-1.5 font-sans text-[13px] whitespace-nowrap text-brand-ink-soft transition-colors hover:text-brand-ink"
                            >
                              <Bookmark size={11} /> Save for later
                            </button>
                            <button
                              onClick={() => {
                                addToWishlist(item.productId);
                                removeItem(item.skuId);
                              }}
                              className="flex min-h-11 items-center gap-1.5 font-sans text-[13px] whitespace-nowrap text-brand-ink-soft transition-colors hover:text-brand-ink"
                            >
                              <Heart size={11} /> Wishlist
                            </button>
                          </div>
                        </div>
                        <button
                          onClick={() => removeItem(item.skuId)}
                          className="-mt-2 -mr-3 grid h-11 w-11 shrink-0 place-items-center self-start text-brand-ink-soft transition-colors hover:text-brand-ink"
                          aria-label="Remove item"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    );
                  })}

                  {/* Saved for later */}
                  {saved.length > 0 && (
                    <div className="pt-2 border-t border-brand-ivory-deep">
                      <p className="pt-5 pb-4 font-sans text-[14px] text-brand-ink">
                        Saved for later ({saved.length})
                      </p>
                      <div className="space-y-4">
                        {saved.map((item) => (
                          <div key={item.skuId} className="flex gap-4">
                            <div className="relative h-16 w-14 shrink-0 bg-brand-ivory-deep overflow-hidden">
                              {item.image && (
                                <Image
                                  src={item.image}
                                  alt={item.productName}
                                  fill
                                  className="object-cover"
                                  sizes="56px"
                                />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[12px] font-sans text-brand-ink leading-snug line-clamp-1">
                                {item.productName}
                              </p>
                              <p className="text-[11px] font-sans text-brand-grey-dark mt-0.5">
                                {item.size} · {formatPrice(item.price)}
                              </p>
                              <div className="flex items-center gap-4 mt-1.5">
                                <button
                                  onClick={() => moveToCart(item.skuId)}
                                  disabled={item.stock === 0}
                                  className="min-h-11 font-sans text-[13px] text-brand-ink underline underline-offset-4 disabled:opacity-40"
                                >
                                  {item.stock === 0 ? "Sold out" : "Move to bag"}
                                </button>
                                <button
                                  onClick={() => removeSaved(item.skuId)}
                                  className="min-h-11 font-sans text-[13px] text-brand-ink-soft underline underline-offset-4 hover:text-brand-wine"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer */}
                {items.length > 0 && (
                  <div className="space-y-4 border-t border-brand-line bg-brand-paper px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                    <CouponField error={couponError} applied={quote.coupon} />
                    <PriceBreakdown quote={quote} loading={loading} />
                    <Link href="/checkout" onClick={closeCart} className="btn-primary min-h-14 w-full">
                      Checkout
                    </Link>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
