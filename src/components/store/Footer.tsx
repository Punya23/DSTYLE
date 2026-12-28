import Link from "next/link";
import { NewsletterSignup } from "@/components/store/NewsletterSignup";
import { COMPANY } from "@/lib/company";
import { Wordmark } from "./Wordmark";

const FOOTER_NAV = {
  Shop: [
    { label: "All Collections", href: "/collections" },
    { label: "Bridal", href: "/collections/bridal" },
    { label: "Festive", href: "/collections/festive" },
    { label: "Cocktail", href: "/collections/cocktail" },
    { label: "Pret", href: "/collections/pret" },
    { label: "New Arrivals", href: "/collections?tags=new" },
  ],
  "Customer Care": [
    { label: "Contact", href: "/contact" },
    { label: "Track Order", href: "/track" },
    { label: "Shipping & Delivery", href: "/policies/shipping" },
    { label: "Returns & Refunds", href: "/policies/returns" },
    { label: "Size Guide", href: "/size-guide" },
    { label: "FAQs", href: "/faq" },
  ],
  House: [
    { label: "About Dstyle", href: "/about" },
    { label: "The Atelier", href: "/about#the-atelier" },
    { label: "Style Quiz", href: "/style-quiz" },
    { label: "Press & Collaborations", href: "/contact" },
  ],
};

const LEGAL_LINKS = [
  { label: "Privacy", href: "/policies/privacy" },
  { label: "Terms", href: "/policies/terms" },
  { label: "Cookies", href: "/policies/cookies" },
];

// 44px targets on touch, a tighter rhythm from `sm` up.
const LINK = "link-reveal inline-flex min-h-11 items-center font-sans text-[14px] text-brand-ivory/80 transition-colors duration-300 hover:text-brand-ivory [@media(pointer:fine)]:min-h-8";

export function Footer() {
  return (
    <footer className="relative bg-brand-ink text-brand-ivory">
      <div className="shell grid grid-cols-2 gap-x-8 gap-y-12 pt-16 pb-12 md:grid-cols-3 lg:grid-cols-[minmax(0,5fr)_repeat(3,minmax(0,2.4fr))] lg:pt-24 lg:pb-16">
        <div className="col-span-2 max-w-[26rem] md:col-span-3 lg:col-span-1">
          <p className="font-display text-[1.9rem] leading-[1.1] text-balance">New pieces and fittings, by letter.</p>
          <NewsletterSignup />
        </div>
        {Object.entries(FOOTER_NAV).map(([section, links]) => (
          <nav key={section} aria-label={section}>
            <h2 className="mb-3 font-sans text-[14px] font-medium text-brand-champagne">{section}</h2>
            <ul>
              {links.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className={LINK}>
                    {link.label}
                  </Link>
                </li>
              ))}
              {section === "House" && (
                <li>
                  <a href={COMPANY.instagram} target="_blank" rel="noopener noreferrer" className={LINK}>
                    Instagram
                  </a>
                </li>
              )}
            </ul>
          </nav>
        ))}
      </div>

      <div className="shell pb-8">
        <Wordmark className="h-auto w-full text-brand-ivory/95" />
        <div className="mt-8 flex flex-col gap-x-8 gap-y-2 font-sans text-[13px] text-brand-ivory/70 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {COMPANY.name}. Designed and made in Mumbai.
          </p>
          <div className="flex gap-6">
            {LEGAL_LINKS.map((link) => (
              <Link key={link.label} href={link.href} className={LINK}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
