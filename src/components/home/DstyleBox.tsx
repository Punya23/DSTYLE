"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";

/**
 * The closing scene: a couture box that opens as the page scrolls past it.
 *
 * A short all-keyframe clip is sought to match scroll position. It is fetched
 * only as the section approaches, and the still underneath (the open box) is
 * the whole experience for reduced motion, data saver or a failed download.
 */
/** The wide cut plays where the `wide:` variant in globals.css applies. */
const WIDE = "(min-width: 64rem), (orientation: landscape) and (max-height: 37.5rem)";

export function DstyleBox() {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const video = videoRef.current;
    const connection = (navigator as { connection?: { saveData?: boolean } }).connection;
    if (!section || !video || connection?.saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let url = "";
    const abort = new AbortController();
    const follow = () => {
      raf = 0;
      if (!video.duration || video.seeking) return;
      const r = section.getBoundingClientRect();
      // Opens between the box entering the screen and sitting in the middle of it.
      const progress = Math.min(1, Math.max(0, (innerHeight * 0.8 - r.top) / (innerHeight * 0.62 + Math.max(0, r.height - innerHeight))));
      const target = progress * (video.duration - 0.05);
      if (Math.abs(target - video.currentTime) > 0.02) video.currentTime = target;
    };
    const request = () => {
      raf ||= requestAnimationFrame(follow);
    };

    const io = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        try {
          const shape = matchMedia(WIDE).matches ? "wide" : "tall";
          const res = await fetch(`/atelier/film/dstyle-box-${shape}.mp4`, { signal: abort.signal });
          if (!res.ok) return;
          // A blob, so every seek is local and instant.
          url = URL.createObjectURL(await res.blob());
          video.src = url;
          video.addEventListener("seeked", request);
          video.addEventListener(
            "loadeddata",
            () => {
              follow();
              video.style.opacity = "1";
            },
            { once: true }
          );
          window.addEventListener("scroll", request, { passive: true });
        } catch {
          /* offline or left the page: the still stays */
        }
      },
      { rootMargin: "120% 0px" }
    );
    io.observe(section);
    return () => {
      abort.abort();
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", request);
      video.removeEventListener("seeked", request);
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <section ref={sectionRef} aria-labelledby="box-title" className="relative overflow-hidden bg-[#6b2436] text-brand-ivory">
      <div className="relative aspect-[4/5] w-full wide:aspect-[16/9] sideways:max-h-[calc(100svh-3.5rem)]">
        <Image src="/atelier/film/dstyle-box-tall" alt="An open ivory Dstyle box: folded burgundy silk with a gold lotus, and a card looped with gold thread" fill sizes="(min-width: 1024px) 1px, (orientation: landscape) and (max-height: 600px) 1px, 100vw" className="object-cover wide:hidden" />
        <Image src="/atelier/film/dstyle-box-wide" alt="" aria-hidden fill sizes="(min-width: 1024px) 100vw, (orientation: landscape) and (max-height: 600px) 100vw, 1px" className="hidden object-cover wide:block" />
        <video ref={videoRef} muted playsInline preload="none" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-0" />
      </div>
      <div className="bg-brand-wine px-5 py-14 text-center sm:px-8 lg:py-20">
        <h2 id="box-title" className="display-1 text-balance">
          Your story, <span className="italic">stitched in couture.</span>
        </h2>
        <Link href="/collections" transitionTypes={["nav-forward"]} className="btn-ivory mt-8">
          Explore the Collection
        </Link>
        <p className="mt-8 font-sans text-[13px] text-brand-ivory/75">The Dstyle Box is a proposed packaging concept.</p>
      </div>
    </section>
  );
}
