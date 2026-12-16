"use client";

import { usePathname } from "next/navigation";
import { PageTransition } from "./PageTransition";
import { SearchOverlay } from "./SearchOverlay";
import { StylistConcierge } from "./StylistConcierge";

/**
 * Renders the storefront chrome (nav + footer) around page content — except on
 * the /admin routes, which supply their own sidebar shell. Nav and footer are
 * passed in as elements from the server layout so this stays RSC-safe.
 */
export function ConditionalChrome({
  nav,
  footer,
  children,
}: {
  nav: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  if (isAdmin) {
    return <main className="relative z-10 w-full min-w-0">{children}</main>;
  }

  return (
    <>
      <a
        href="#main"
        className="fixed top-2 left-2 z-[70] -translate-y-24 bg-brand-ivory px-5 py-3 font-sans text-[14px] text-brand-ink focus:translate-y-0"
      >
        Skip to content
      </a>
      {nav}
      <main id="main" tabIndex={-1} className="relative z-10 w-full min-w-0 bg-brand-ivory outline-none">
        <PageTransition>{children}</PageTransition>
      </main>
      {footer}
      <SearchOverlay />
      <StylistConcierge />
    </>
  );
}
