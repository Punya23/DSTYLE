import Image from "next/image";
import Link from "next/link";
import { craftImage } from "@/data/craft";
import { cn } from "@/lib/utils";

/**
 * Four atelier still lifes lead to one photograph of finished work. The still
 * lifes are illustrations (rendered in `scripts/film/still.py`) and say so; the
 * embroidery at the end is real.
 */
const STEPS = [
  { src: "/atelier/making/sketch", alt: "Pencil drawing of a lotus motif on textured paper", title: "Drawn", line: "A motif starts as a line on paper.", className: "lg:col-span-4" },
  { src: "/atelier/making/cut", alt: "Shears resting on burgundy silk beside chalk lines", title: "Cut", line: "Chalk first, then shears.", className: "lg:col-span-3 lg:mt-40" },
  { src: "/atelier/making/thread", alt: "Spools of gold, burgundy and purple thread with a needle and sequins", title: "Threaded", line: "Gold thread, beads and sequins are matched to the cloth.", className: "lg:col-span-5 lg:mt-16" },
  { src: "/atelier/making/hoop", alt: "A half-finished gold lotus on silk, held in a wooden hoop", title: "Embroidered", line: "Petal by petal, with the needle still in the cloth.", className: "lg:col-span-5 lg:-mt-10" },
  { src: craftImage("champagne-rose-embellished-set", "bustier"), alt: "The finished beaded bustier of the Champagne Rose Jeweled Lehenga", title: "Finished", line: "The bustier of the Champagne Rose Jeweled Lehenga.", className: "lg:col-span-5 lg:col-start-7 lg:mt-24", href: "/products/champagne-rose-embellished-set" },
];

export function Making() {
  return (
    <section aria-labelledby="making-title" className="bg-brand-paper px-5 py-16 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-32">
      <h2 id="making-title" className="display-1 max-w-[12ch] text-brand-ink">
        Made by hand. <span className="italic">Remembered forever.</span>
      </h2>
      <p className="mt-5 font-sans text-[16px] text-brand-ink-soft">Handcrafted in Mumbai.</p>

      <ol className="mt-12 grid grid-cols-2 gap-x-4 gap-y-10 sideways:grid-cols-5 lg:mt-20 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-16">
        {STEPS.map((step, i) => {
          const picture = (
            <span className="relative block aspect-[4/5] overflow-hidden bg-brand-ivory-deep">
              <Image src={step.src} alt={step.alt} fill sizes="(min-width: 1024px) 40vw, 50vw" className="object-cover" />
            </span>
          );
          return (
            <li key={step.title} className={cn(i === STEPS.length - 1 && "col-span-2 sideways:col-span-1", step.className)}>
              {step.href ? <Link href={step.href}>{picture}</Link> : picture}
              <h3 className="mt-3 font-display text-[1.5rem] leading-tight text-brand-ink lg:text-[1.9rem]">{step.title}</h3>
              <p className="mt-1 max-w-[36ch] font-sans text-[14px] leading-relaxed text-brand-ink-soft">{step.line}</p>
            </li>
          );
        })}
      </ol>
      <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 lg:mt-16">
        <Link href="/about" className="btn-secondary">
          Discover Our Story
        </Link>
        <p className="font-sans text-[13px] text-brand-grey-dark">The atelier still lifes are illustrations. The finished embroidery is photographed.</p>
      </div>
    </section>
  );
}
