"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { formatPrice } from "@/lib/utils";
import { useUIStore } from "@/store/ui";

/**
 * The first screen: "The First Thread" film, resolving into the campaign hero.
 *
 * The hero is the page. It is plain server-rendered HTML with one eager image,
 * and everything about the film is layered over it, so a visitor who never sees
 * the film (repeat visit, reduced motion, data saver, slow line, no JS) simply
 * gets the hero at once.
 *
 * Whether to play is decided by a tiny inline script before first paint, which
 * is what stops repeat visitors seeing a flash of film. From then on the state
 * lives in `<html data-film>`, and CSS in globals.css reads it:
 *
 *   play    film covers the hero, and a short scroll runway exists below it
 *   scrub   the visitor scrolled: the rest of the film follows their scroll
 *   end     fading out after a scrub; the runway stays so nothing jumps
 *   (none)  hero only
 */

const SEEN_KEY = "dstyle:film";
const SOUND_KEY = "dstyle:sound";
/** If the film can't start in this long, the visitor gets the shop instead. */
const START_DEADLINE_MS = 3500;

/**
 * Shared by the photograph and the film, which ends on that photograph: framed
 * differently, the hero would jump as the film goes. Upright screens keep the top
 * of the picture, because cropping there lifts her face into the headline.
 */
const FRAMING = "h-full w-full object-cover object-[50%_60%] portrait:object-top";

const DECIDE = `(function(){try{var d=document.documentElement,c=navigator.connection||{};
if(localStorage.getItem("${SEEN_KEY}")||location.hash||matchMedia("(prefers-reduced-motion: reduce)").matches||c.saveData||/2g|3g/.test(c.effectiveType||"")||(navigator.deviceMemory||8)<3)return;
d.dataset.film="play"}catch(e){}})()`;

interface OpeningProps {
  /** The piece in the photograph. Omitted if it is ever unpublished. */
  look: { name: string; slug: string; price: number } | null;
}

function setFilmState(state: "play" | "scrub" | "end" | null) {
  if (state) document.documentElement.dataset.film = state;
  else delete document.documentElement.dataset.film;
}

export function Opening({ look }: OpeningProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<() => void>(() => {});
  const [playing, setPlaying] = useState(false);
  const [line, setLine] = useState(false);
  const [sound, setSound] = useState(false);
  const openEnquiry = useUIStore((s) => s.openEnquiry);

  /** `keepRunway` once someone has scrolled into it: removing it then would yank the page. */
  const finish = useCallback((keepRunway: boolean) => {
    stopRef.current();
    stopRef.current = () => {};
    videoRef.current?.pause();
    setPlaying(false);
    setLine(false);
    // The film's own buttons are about to be hidden; don't strand focus on one.
    if (document.activeElement?.closest(".film-layer")) document.getElementById("main")?.focus({ preventScroll: true });
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* storage blocked: the film will simply offer itself again */
    }
    setFilmState(keepRunway ? "end" : null);
  }, []);

  /** `scrubbable` is false on a replay, where a scroll just means "I'm done". */
  const start = useCallback(
    (scrubbable: boolean, withSound: boolean) => {
      const video = videoRef.current;
      const section = sectionRef.current;
      if (!video || !section) return;
      stopRef.current(); // never two runs at once

      setPlaying(true);
      setFilmState("play");
      const shape = window.innerWidth / window.innerHeight >= 1 ? "wide" : "tall";
      const size = shape === "wide" ? (window.innerWidth * Math.min(devicePixelRatio, 2) > 1500 ? "1600" : "1280") : "720";
      const src = `/atelier/film/first-thread-${shape}-${size}.mp4`;
      if (!video.src.endsWith(src)) video.src = src;
      video.preload = "auto";
      video.currentTime = 0;
      video.muted = !withSound;

      let raf = 0;
      let scrub: { time: number; from: number } | null = null;
      const deadline = window.setTimeout(() => {
        // Still on frame one: it never started. (readyState dips on every seek, so
        // it can't tell "not loaded" from "being scrubbed".)
        if (video.currentTime === 0) finish(scrub !== null);
      }, START_DEADLINE_MS);

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const length = video.duration || 9.4;
        // The line joins once the whole name is in frame, even cropped to a
        // 360x800 phone (film.py: S3 + 2.7 s), and leaves as the film dissolves
        // into the hero.
        setLine(video.currentTime > 7.2 && video.currentTime < length - 1.15);
        if (!scrub) return;
        const end = section.offsetTop + section.offsetHeight - window.innerHeight;
        const progress = Math.min(1, Math.max(0, (window.scrollY - scrub.from) / Math.max(1, end - scrub.from)));
        const target = scrub.time + (length - 0.05 - scrub.time) * progress;
        // Seeking while a seek is pending only queues work the eye never sees.
        if (!video.seeking && Math.abs(target - video.currentTime) > 0.03) video.currentTime = target;
        if (progress >= 1) finish(true);
      };
      const onScroll = () => {
        if (scrub || window.scrollY < 4) return;
        if (!scrubbable) {
          finish(false);
          return;
        }
        scrub = { time: video.currentTime, from: window.scrollY };
        video.pause();
        setFilmState("scrub");
      };
      const onEnded = () => finish(false);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") finish(scrub !== null);
      };

      stopRef.current = () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(deadline);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("keydown", onKey);
        video.removeEventListener("ended", onEnded);
      };

      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("keydown", onKey);
      video.addEventListener("ended", onEnded);
      raf = requestAnimationFrame(tick);
      video.play().catch((err: DOMException) => {
        // Our own pause() on the first scroll also rejects this; that run is alive.
        if (err.name !== "AbortError") finish(scrub !== null);
      });
    },
    [finish]
  );

  useEffect(() => {
    if (document.documentElement.dataset.film !== "play") return;
    // Browsers refuse to autoplay with sound, so the first run is always muted;
    // a saved "sound on" applies from the next time the visitor presses play.
    const id = requestAnimationFrame(() => start(true, false));
    return () => cancelAnimationFrame(id);
  }, [start]);

  // Leaving the page ends the film. Deferred by a tick because development
  // unmounts and remounts every component once, which is not leaving.
  const leaving = useRef(0);
  useEffect(() => {
    window.clearTimeout(leaving.current);
    return () => {
      stopRef.current();
      leaving.current = window.setTimeout(() => setFilmState(null));
    };
  }, []);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    if (videoRef.current) videoRef.current.muted = !next;
    try {
      localStorage.setItem(SOUND_KEY, next ? "on" : "off");
    } catch {
      /* preference just won't persist */
    }
  };

  const replay = () => {
    let on = false;
    try {
      on = localStorage.getItem(SOUND_KEY) === "on";
    } catch {
      /* default: muted */
    }
    setSound(on);
    window.scrollTo(0, 0);
    start(false, on);
  };

  const common = { alt: "Model in the Gold Zardozi Bridal Lehenga, standing in a sandstone courtyard", sizes: "100vw" };
  const wide = getImageProps({ ...common, src: "/atelier/hero/court-wide", width: 2400, height: 1350 }).props;
  const tall = getImageProps({ ...common, src: "/atelier/hero/court-tall", width: 1080, height: 1920, loading: "eager", fetchPriority: "high" }).props;

  return (
    <section ref={sectionRef} data-site-hero className="film-runway relative bg-brand-ink" aria-label="The House of Dstyle">
      <script dangerouslySetInnerHTML={{ __html: DECIDE }} />
      <div className="sticky top-0 h-[100svh] min-h-[340px] overflow-hidden">
        <picture>
          <source media="(min-aspect-ratio: 1/1)" srcSet={wide.srcSet} sizes="100vw" />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- the alt text is in the spread props */}
          <img {...tall} className={`absolute inset-0 ${FRAMING}`} />
        </picture>
        <div aria-hidden className="hero-shade absolute inset-0" />

        <div inert={playing} className="shell relative flex h-full flex-col justify-between pt-[calc(var(--chrome-h,112px)+0.5rem)] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-brand-ivory landscape:justify-end landscape:pb-[clamp(2rem,7vh,5rem)]">
          <div className="hero-words max-w-[46rem] landscape:max-w-[52vw]">
            <h1 className="hero-title font-display text-[clamp(2.6rem,11.5vw,4rem)] leading-[0.95] tracking-[-0.02em] text-balance landscape:text-[clamp(2.75rem,7vw,8rem)]">
              The House <span className="italic">of</span> Dstyle
            </h1>
            <p className="hero-aside mt-6 hidden font-sans text-[16px] leading-relaxed text-brand-ivory/90 landscape:block">
              Indian couture by Dipti Shah.
              <br />
              Handcrafted in Mumbai.
            </p>
          </div>

          <div className="hero-actions landscape:mt-9">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
              <Link href="/collections" transitionTypes={["nav-forward"]} className="btn-ivory">
                Explore Collections
              </Link>
              <button type="button" onClick={() => openEnquiry({ intent: "appointment" })} className="btn-line-ivory">
                Book an Atelier Appointment
              </button>
            </div>
            <div className="hero-aside mt-2 flex items-center justify-between gap-6 landscape:mt-8 landscape:justify-start landscape:gap-8">
              {/* Upright screens: under the actions, clear of the garment. */}
              <p className="font-sans text-[14px] leading-snug text-brand-ivory/90 landscape:hidden">
                Indian couture by <span className="whitespace-nowrap">Dipti Shah.</span>
                <br />
                Handcrafted in Mumbai.
              </p>
              <span className="hidden font-sans text-[12px] text-brand-ivory/75 landscape:inline">Scroll to discover</span>
              <button type="button" onClick={replay} className="link-quiet shrink-0 whitespace-nowrap text-brand-ivory/80">
                Watch the film
              </button>
            </div>
          </div>

          {look && (
            <Link
              href={`/products/${look.slug}`}
              className="hero-aside absolute right-[clamp(1.25rem,5vw,5rem)] bottom-[clamp(2rem,7vh,5rem)] hidden max-w-[15rem] text-right font-sans text-[13px] leading-snug landscape:block"
            >
              <span className="block text-brand-ivory/85">{look.name}</span>
              <span className="block tabular-nums text-brand-ivory/85">{formatPrice(look.price)}</span>
              <span className="mt-1.5 inline-block border-b border-brand-ivory/50 pb-0.5 hover:border-brand-ivory">Shop this look</span>
            </Link>
          )}
        </div>

        {/* ---------------- The film --------------------------------------- */}
        <div className="film-layer absolute inset-0 z-10 bg-[#1d0710]" aria-hidden={!playing}>
          <video ref={videoRef} muted playsInline preload="none" className={FRAMING} />
          <p className={`film-line ${line ? "is-in" : ""}`}>Every masterpiece begins with a thread.</p>
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
            <button type="button" onClick={toggleSound} aria-pressed={sound} tabIndex={playing ? 0 : -1} className="film-button">
              {sound ? "Sound on" : "Sound off"}
            </button>
            <button type="button" onClick={() => finish(document.documentElement.dataset.film === "scrub")} tabIndex={playing ? 0 : -1} className="film-button">
              Skip the film
            </button>
          </div>
        </div>
      </div>
      {look && (
        <Link href={`/products/${look.slug}`} className="relative z-[1] flex items-baseline justify-between gap-4 bg-brand-ivory px-5 py-3.5 font-sans text-[13px] text-brand-ink landscape:hidden">
          <span className="min-w-0 truncate">{look.name}</span>
          <span className="shrink-0 border-b border-brand-ink/40">Shop this look</span>
        </Link>
      )}
    </section>
  );
}
