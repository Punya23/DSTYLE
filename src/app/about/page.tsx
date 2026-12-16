import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AppointmentButton } from "@/components/store/AppointmentButton";
import { craftImage } from "@/data/craft";
import { COMPANY } from "@/lib/company";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description:
    "The story of Dstyle — Indian couture by designer Dipti Shah, hand-finished in a Mumbai atelier.",
  path: "/about",
});

/**
 * Every statement here is either the house's own (its site copy and its public
 * profile) or visible in the photograph beside it. Training, dyes, size ranges
 * and founding dates were removed from this page because the catalogue doesn't
 * support them; put them back only with something to stand on.
 */
const WORK = [
  { slug: "gold-zardozi-bridal-lehenga", id: "yoke", title: "Embroidery", body: "Beads, cord, sequins and gold thread, worked into raised leaves on the yoke of a bridal skirt." },
  { slug: "champagne-rose-embellished-set", id: "bustier", title: "Embellishment", body: "Set stones and beaded lattice on a bustier made to be looked at closely." },
  { slug: "teal-mirror-drape", id: "waist", title: "Cut", body: "One seam at the waist. Where the cloth is enough, it is left alone." },
];

export default function AboutPage() {
  return (
    <div className="bg-brand-ivory pt-[var(--chrome-h,100px)] sm:pt-[var(--chrome-h,112px)]">
      <header className="grid lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="flex flex-col justify-end px-5 py-14 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-24">
          <h1 className="display-1 text-brand-ink">
            The House <span className="italic">of</span> Dstyle
          </h1>
          <p className="mt-6 max-w-[44ch] font-sans text-[17px] leading-relaxed text-brand-ink-soft">
            Dstyle was born from a simple belief: that Indian women deserve fashion that honours their heritage while celebrating who they are today.
          </p>
        </div>
        <div className="relative aspect-[4/5] lg:aspect-auto lg:min-h-[80svh]">
          <Image src="/atelier/worlds/bridal-tall" alt="Tassel-Work Lehenga in a candlelit palace hall" fill loading="eager" fetchPriority="high" sizes="(min-width: 1024px) 46vw, 100vw" className="object-cover" />
        </div>
      </header>

      <section className="px-5 py-16 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-28">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
          <p className="font-display text-[clamp(1.8rem,3.6vw,3.2rem)] leading-[1.12] text-brand-ink italic text-balance">
            &ldquo;Fashion is not just what you wear. It is how you carry your story.&rdquo;
          </p>
          <div className="space-y-5 font-sans text-[16px] leading-relaxed text-brand-ink-soft">
            <p>
              The house is led by its founder and designer, Dipti Shah, in {COMPANY.locality}. Its collections run from bridal couture to everyday pret, for women who can wear a lehenga to a wedding and own the room, and carry the same confidence in a simple kurta.
            </p>
            <p>
              Pieces are made in small quantities. Stock is counted size by size, and what each page shows is what we have.
            </p>
          </div>
        </div>
      </section>

      <section id="the-atelier" aria-labelledby="atelier-title" className="scroll-mt-24 bg-brand-wine px-5 py-16 text-brand-ivory sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-28">
        <h2 id="atelier-title" className="display-1">
          The Atelier
        </h2>
        <ul className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-6 lg:mt-16 lg:gap-10">
          {WORK.map((w) => (
            <li key={w.id}>
              <Link href={`/products/${w.slug}#craft`} className="group block">
                <span className="relative block aspect-[4/5] overflow-hidden">
                  <Image src={craftImage(w.slug, w.id)} alt="" fill sizes="(min-width: 640px) 33vw, 100vw" className="object-cover transition-transform duration-[1400ms] ease-lux group-hover:scale-[1.04] motion-reduce:transition-none" />
                </span>
                <span className="mt-4 block font-display text-[1.7rem]">{w.title}</span>
              </Link>
              <p className="mt-1.5 max-w-[38ch] font-sans text-[15px] leading-relaxed text-brand-ivory/85">{w.body}</p>
            </li>
          ))}
        </ul>
        <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 lg:mt-16">
          <AppointmentButton className="btn-ivory">Book an appointment</AppointmentButton>
          <Link href="/collections" className="link-quiet">
            Browse the collections
          </Link>
        </div>
      </section>
    </div>
  );
}
