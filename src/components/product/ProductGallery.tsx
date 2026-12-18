"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { useDialog } from "@/hooks/use-dialog";
import { isVideoUrl, videoUrl, videoPosterUrl } from "@/lib/media";
import { MediaPlaceholder } from "@/components/store/MediaPlaceholder";
import { ViewTransition } from "@/lib/view-transition";
import { VIDEO_KIND_LABELS } from "@/lib/product-schema";
import { cn } from "@/lib/utils";
import type { ProductImage, ProductVideo } from "@/types";
import { ZoomPane } from "./ZoomPane";

interface ProductGalleryProps {
  images: ProductImage[];
  /** Reels, 360° spins and ramp-walk clips, shown after the stills. */
  videos?: ProductVideo[];
  productName: string;
  transitionName?: string;
}

/** One slide — a still or a clip. */
interface Slide {
  id: string;
  url: string;
  alt: string;
  isVideo: boolean;
  poster?: string;
}

/**
 * Editorial gallery. One list of photographs, laid out twice by CSS alone: a
 * swipeable strip on phones, a tall two-column spread from `lg` up that scrolls
 * past the fixed purchase panel. Nothing sits on top of the garment; the count
 * and captions live underneath. Any photograph opens full-screen to zoom.
 */
export function ProductGallery({ images, videos = [], productName, transitionName }: ProductGalleryProps) {
  const stripRef = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const [open, setOpen] = useState<number | null>(null);

  // Stills first in the order the admin arranged them, then the clips — the
  // shopper sees the garment before the motion.
  const slides = useMemo<Slide[]>(
    () => [
      ...images.map((img) => ({ id: img.id, url: img.url, alt: img.altText ?? productName, isVideo: isVideoUrl(img.url) })),
      ...[...videos]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((video) => ({
          id: video.id,
          url: video.url,
          alt: `${productName}, ${VIDEO_KIND_LABELS[video.kind]}`,
          isVideo: true,
          poster: videoPosterUrl(video.url, video.posterUrl),
        })),
    ],
    [images, videos, productName]
  );
  const stills = slides.filter((s) => !s.isVideo);

  if (slides.length === 0) {
    return (
      <div className="relative aspect-[3/4] overflow-hidden">
        <MediaPlaceholder className="h-full w-full" />
      </div>
    );
  }

  const onScroll = () => {
    const el = stripRef.current;
    if (!el) return;
    // A sideways phone shows several slides at once, so measure a slide, not the strip.
    const slide = (el.firstElementChild as HTMLElement | null)?.offsetWidth || el.clientWidth;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setCurrent(atEnd ? el.children.length - 1 : Math.round(el.scrollLeft / slide));
  };

  return (
    <>
      <ul
        ref={stripRef}
        onScroll={onScroll}
        tabIndex={0}
        aria-label={`Photographs of the ${productName}`}
        data-gallery
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain hide-scrollbar lg:grid lg:grid-cols-2 lg:gap-3 lg:overflow-visible"
      >
        {slides.map((slide, i) => {
          const still = stills.indexOf(slide);
          const frame = slide.isVideo ? (
            <video
              src={videoUrl(slide.url)}
              poster={videoPosterUrl(slide.url, slide.poster)}
              muted
              loop
              playsInline
              controls
              preload="none"
              aria-label={slide.alt}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <button type="button" onClick={() => setOpen(still)} aria-label={`Open ${slide.alt} full screen`} className="absolute inset-0 cursor-zoom-in">
              <Image
                src={slide.url}
                alt={slide.alt}
                fill
                sizes={i === 0 ? "(min-width: 1024px) 58vw, 100vw" : "(min-width: 1024px) 30vw, 100vw"}
                loading={i === 0 ? "eager" : "lazy"}
                fetchPriority={i === 0 ? "high" : undefined}
                className={cn("object-cover", i === 0 && "object-[50%_12%]")}
              />
            </button>
          );
          const box = <div className={cn("fit-screen relative overflow-hidden bg-brand-ivory-deep [--fit-gap:8.5rem]", i === 0 ? "aspect-[3/4] lg:aspect-[4/5]" : "aspect-[3/4]")}>{frame}</div>;
          return (
            <li key={slide.id} className={cn("w-full shrink-0 snap-start sideways:w-auto", i === 0 && "lg:col-span-2", i === slides.length - 1 && i > 0 && i % 2 === 1 && "lg:col-span-2")}>
              {i === 0 && transitionName ? (
                <ViewTransition name={transitionName} share="morph">
                  {box}
                </ViewTransition>
              ) : (
                box
              )}
            </li>
          );
        })}
      </ul>

      {slides.length > 1 && (
        <div className="flex items-center justify-between px-5 pt-3 font-sans text-[13px] text-brand-ink-soft sm:px-8 lg:hidden">
          <span aria-live="polite" className="tabular-nums">
            {current + 1} of {slides.length}
          </span>
          <span>Tap to zoom</span>
        </div>
      )}

      <Lightbox stills={stills} index={open} onIndex={setOpen} />
    </>
  );
}

function Lightbox({ stills, index, onIndex }: { stills: Slide[]; index: number | null; onIndex: (i: number | null) => void }) {
  const ref = useDialog<HTMLDivElement>(index !== null, () => onIndex(null));
  const count = stills.length;

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") onIndex((index + 1) % count);
      else if (e.key === "ArrowLeft") onIndex((index - 1 + count) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, count, onIndex]);

  const slide = index === null ? null : stills[index];
  return (
    <AnimatePresence>
      {slide && index !== null && (
        <motion.div
          ref={ref}
          role="dialog"
          aria-modal="true"
          aria-label={slide.alt}
          tabIndex={-1}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-[60] flex flex-col bg-brand-ivory outline-none"
        >
          <ZoomPane key={slide.id} src={slide.url} alt={slide.alt} sizes="200vw" fit="contain" priority className="min-h-0 flex-1" />
          <div className="flex items-center justify-between gap-4 px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-brand-ink">
            <span className="min-w-20 font-sans text-[13px] tabular-nums">
              {index + 1} of {count}
            </span>
            {count > 1 && (
              <span className="flex">
                <button type="button" onClick={() => onIndex((index - 1 + count) % count)} aria-label="Previous photograph" className="grid h-12 w-12 place-items-center">
                  <ChevronLeft size={22} strokeWidth={1.4} aria-hidden />
                </button>
                <button type="button" onClick={() => onIndex((index + 1) % count)} aria-label="Next photograph" className="grid h-12 w-12 place-items-center">
                  <ChevronRight size={22} strokeWidth={1.4} aria-hidden />
                </button>
              </span>
            )}
            <button type="button" onClick={() => onIndex(null)} aria-label="Close" className="grid h-12 min-w-20 place-items-center justify-items-end">
              <X size={22} strokeWidth={1.4} aria-hidden />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
