import { LazyEnquiry } from "./LazyEnquiry";

/**
 * Custom couture and family styling. The house's public profile lists custom
 * clothing, family attire and children's wear; anything beyond that is offered
 * here as a question to ask, not as a service we claim.
 */
export function MadeForYou() {
  return (
    <section id="appointment" data-no-float aria-labelledby="custom-title" className="scroll-mt-20 bg-brand-ivory px-5 py-16 sm:px-8 lg:px-[clamp(1.25rem,5vw,5rem)] lg:py-32">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-24">
        <div>
          <h2 id="custom-title" className="display-1 text-brand-ink">
            Made <span className="italic">Especially</span> for You.
          </h2>
          <p className="mt-6 max-w-[40ch] font-sans text-[16px] leading-relaxed text-brand-ink-soft">
            A bridal piece of your own, something for one evening, or a whole family dressed to belong together, children included. Tell the house what you have in mind and Dipti&rsquo;s team will tell you what is possible, and when.
          </p>
        </div>
        <LazyEnquiry />
      </div>
    </section>
  );
}
