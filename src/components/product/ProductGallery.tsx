"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, ChevronLeft, ChevronRight, Play } from "lucide-react";
import Image from "next/image";
import { isVideoUrl, videoUrl, videoPosterUrl } from "@/lib/media";
import { MediaPlaceholder } from "@/components/store/MediaPlaceholder";
import { ViewTransition } from "@/lib/view-transition";
import { VIDEO_KIND_LABELS } from "@/lib/product-schema";
import type { ProductImage, ProductVideo } from "@/types";

interface ProductGalleryProps {
  images: ProductImage[];
  /** Reels, 360° spins and ramp-walk clips, shown after the stills. */
  videos?: ProductVideo[];
  productName: string;
  transitionName?: string;
}

/** One slide — a still or a clip. Videos carry a poster so they never flash black. */
interface Slide {
  id: string;
  url: string;
  alt: string;
  isVideo: boolean;
  poster?: string;
  label?: string;
}

function GalleryMedia({
  url,
  alt,
  poster,
  priority,
  className,
  sizes,
}: {
  url: string;
  alt: string;
  poster?: string;
  priority?: boolean;
  className?: string;
  sizes?: string;
}) {
  if (isVideoUrl(url)) {
    return (
      <video
        src={videoUrl(url)}
        poster={videoPosterUrl(url, poster)}
        autoPlay
        muted
        loop
        playsInline
        controls
        className={className ?? "absolute inset-0 w-full h-full object-cover object-center"}
      />
    );
  }

  return (
    <Image
      src={url}
      alt={alt}
      fill
      className={className ?? "object-cover"}
      sizes={sizes ?? "(max-width: 1024px) 100vw, 50vw"}
      priority={priority}
    />
  );
}

export function ProductGallery({
  images,
  videos = [],
  productName,
  transitionName,
}: ProductGalleryProps) {
  const [selected, setSelected] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const touchStartX = useRef(0);

  // Stills first in the order the admin arranged them, then the clips — the
  // shopper sees the garment before the motion.
  const slides = useMemo<Slide[]>(
    () => [
      ...images.map((img) => ({
        id: img.id,
        url: img.url,
        alt: img.altText ?? productName,
        isVideo: isVideoUrl(img.url),
        poster: undefined,
      })),
      ...[...videos]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((video) => ({
          id: video.id,
          url: video.url,
          alt: `${productName} — ${VIDEO_KIND_LABELS[video.kind]}`,
          isVideo: true,
          // Falls back to a Cloudinary-derived first frame, so the thumbnail
          // strip never has to download video metadata just to draw a square.
          poster: videoPosterUrl(video.url, video.posterUrl),
          label: VIDEO_KIND_LABELS[video.kind],
        })),
    ],
    [images, videos, productName]
  );

  const goTo = (index: number) => setSelected((index + slides.length) % slides.length);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) < 40) return;
    if (diff > 0) goTo(selected + 1);
    else goTo(selected - 1);
  };

  const openLightbox = (index: number) => {
    // Clips keep their own controls; zooming them would swallow the play state.
    if (slides[index]?.isVideo) return;
    setLightboxIndex(index);
    setLightboxOpen(true);
    document.body.style.overflow = "hidden";
  };

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
    document.body.style.overflow = "";
  }, []);

  const prev = useCallback(() => {
    setLightboxIndex((i) => (i - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const next = useCallback(() => {
    setLightboxIndex((i) => (i + 1) % slides.length);
  }, [slides.length]);

  // Every other overlay in the app (Modal, SearchOverlay, FilterDrawer, the
  // nav drawers) dismisses on Escape; this lightbox is hand-rolled rather than
  // built on the shared <Modal>, so it needs the same listener explicitly.
  // Arrow keys ride along — standard lightbox behaviour once a keyboard
  // listener is there anyway.
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, closeLightbox, prev, next]);

  if (slides.length === 0) {
    return (
      <div className="relative aspect-[3/4] sm:aspect-[4/5] lg:aspect-[3/4] overflow-hidden">
        <MediaPlaceholder className="w-full h-full" />
      </div>
    );
  }

  const current = slides[selected] ?? slides[0];
  const isVideo = current.isVideo;

  return (
    <>
      <div className="flex flex-col md:flex-row gap-3 md:gap-4">
        {/* Main */}
        <ViewTransition name={transitionName} share="morph">
        <div
          className={`relative w-full flex-1 aspect-[3/4] md:aspect-[4/5] lg:aspect-[3/4] bg-brand-ivory-deep overflow-hidden touch-pan-y ${
            isVideo ? "" : "cursor-zoom-in group"
          }`}
          onClick={() => openLightbox(selected)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={selected}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0"
            >
              <GalleryMedia
                url={current.url}
                alt={current.alt}
                poster={current.poster}
                priority
                className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </motion.div>
          </AnimatePresence>

          {current.label && (
            <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-sm px-3 py-1.5 text-[10px] font-sans tracking-widest uppercase text-white z-10">
              {current.label}
            </div>
          )}

          {slides.length > 1 && (
            <>
              <div className="absolute top-4 right-4 bg-black/50 backdrop-blur-sm px-3 py-1.5 text-[10px] font-sans tracking-widest uppercase text-white z-10">
                {selected + 1} / {slides.length}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(selected - 1);
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 backdrop-blur-sm p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center z-10"
                aria-label="Previous"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(selected + 1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 backdrop-blur-sm p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center z-10"
                aria-label="Next"
              >
                <ChevronRight size={18} />
              </button>
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                {slides.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(i);
                    }}
                    // The dot itself stays 4px; vertical padding cancelled by an
                    // equal negative margin grows the tap target to 44px tall
                    // without shifting the row. Horizontal growth is capped by
                    // the gap between dots, so it stays modest to avoid
                    // overlapping neighbouring targets.
                    className="flex items-center justify-center px-1 py-5 -my-5"
                    aria-label={`Slide ${i + 1}`}
                  >
                    <span
                      className={`block h-1 rounded-full transition-all ${
                        i === selected ? "w-5 bg-white" : "w-1.5 bg-white/50"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        </ViewTransition>

        {/* Thumbnails */}
        {slides.length > 1 && (
          <div className="flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto md:max-h-[520px] lg:max-h-[600px] hide-scrollbar shrink-0 md:w-[72px] lg:w-20 pb-1 md:pb-0 md:order-first">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setSelected(i)}
                className={`relative shrink-0 h-[72px] w-[58px] sm:h-20 sm:w-16 overflow-hidden border-2 transition-colors duration-300 ${
                  selected === i ? "border-brand-gold" : "border-brand-ivory-deep hover:border-brand-champagne"
                }`}
                aria-label={slide.isVideo ? `Play ${slide.label ?? "video"}` : `View ${i + 1}`}
              >
                {slide.isVideo ? (
                  <>
                    {slide.poster ? (
                      <Image
                        src={slide.poster}
                        alt={slide.alt}
                        fill
                        className="object-cover"
                        sizes="64px"
                      />
                    ) : (
                      <video
                        src={videoUrl(slide.url)}
                        muted
                        playsInline
                        preload="metadata"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                      <Play size={14} fill="currentColor" />
                    </span>
                  </>
                ) : (
                  <Image
                    src={slide.url}
                    alt={slide.alt}
                    fill
                    className="object-cover"
                    sizes="64px"
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4"
            onClick={closeLightbox}
          >
            <button
              type="button"
              className="absolute top-4 right-4 p-3 text-white/70 hover:text-white min-h-[44px] min-w-[44px]"
              onClick={closeLightbox}
              aria-label="Close"
            >
              <X size={22} />
            </button>
            <button
              type="button"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-3 text-white/70"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              aria-label="Previous"
            >
              <ChevronLeft size={28} />
            </button>
            <motion.div
              key={lightboxIndex}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative w-full max-w-lg aspect-[3/4]"
              onClick={(e) => e.stopPropagation()}
            >
              <GalleryMedia
                url={slides[lightboxIndex].url}
                alt={slides[lightboxIndex].alt}
                poster={slides[lightboxIndex].poster}
                className="object-contain"
                sizes="90vw"
              />
            </motion.div>
            <button
              type="button"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-3 text-white/70"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              aria-label="Next"
            >
              <ChevronRight size={28} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
