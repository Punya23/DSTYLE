import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Bodoni_Moda, Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/store/NavBar";
import { Footer } from "@/components/store/Footer";
import { CartDrawer } from "@/components/store/CartDrawer";
import { AuthModal } from "@/components/store/AuthModal";
import { ConditionalChrome } from "@/components/store/ConditionalChrome";
import { QuickView } from "@/components/store/QuickView";
import { EnquiryDialog } from "@/components/store/EnquiryDialog";
import { Providers } from "./providers";
import { JsonLd } from "@/components/JsonLd";
import { SITE, absoluteUrl } from "@/lib/seo";
import { organizationSchema, websiteSchema } from "@/lib/structured-data";

// Bodoni Moda: the hairline-and-stem contrast of couture mastheads. The optical
// size axis keeps those hairlines printable at 20px and razor-thin at 120px.
// Display only; prices, filters, forms and the admin panel stay sans.
const bodoni = Bodoni_Moda({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-bodoni",
  display: "swap",
});

// Plus Jakarta Sans — the current enterprise-UI default: geometric, tabular
// figures, and a real medium/semibold that Inter's 500 never quite delivered.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

// IBM Plex Mono — SKU codes, order refs, and anything a staff member copies.
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

const HOME_DESCRIPTION =
  "Hand-embroidered bridal, festive, cocktail and pret couture — crafted in our Mumbai atelier.";

export const metadata: Metadata = {
  // Every relative URL in page metadata (canonicals, OG images) resolves
  // against this, so it must be the real deployed origin in production.
  metadataBase: new URL(absoluteUrl("/")),
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: ["Indian fashion", "designer wear", "bridal", "couture", "lehenga", "saree", "Dstyle"],
  authors: [{ name: SITE.name, url: absoluteUrl("/") }],
  creator: SITE.name,
  publisher: SITE.legalName,
  category: "shopping",
  formatDetection: { telephone: false, address: false, email: false },
  openGraph: {
    type: "website",
    url: absoluteUrl("/"),
    locale: SITE.locale,
    siteName: SITE.name,
    title: `${SITE.name} — ${SITE.tagline}`,
    description: HOME_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    site: SITE.twitter,
    title: `${SITE.name} — ${SITE.tagline}`,
    description: HOME_DESCRIPTION,
  },
  alternates: { canonical: absoluteUrl("/") },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      // Let Google show full-size image previews and untruncated snippets —
      // both matter for a visual catalogue.
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#f8f4ed",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      // The opening film's inline script sets `data-film` before React arrives.
      suppressHydrationWarning
      className={`${bodoni.variable} ${jakarta.variable} ${plexMono.variable}`}
      style={{ fontFamily: "var(--font-jakarta), system-ui, sans-serif" }}
    >
      <head>
        {/* Every image and reel is now served cross-origin from Cloudinary, so
            the LCP image would otherwise pay a cold DNS + TLS handshake before
            its first byte. Opening the connection alongside the HTML removes
            that from the critical path. */}
        <link rel="preconnect" href="https://res.cloudinary.com" crossOrigin="" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
      </head>
      <body className="antialiased bg-brand-ivory text-brand-ink w-full overflow-x-clip">
        {/* Site-wide identity graph. Page-level schemas reference these by @id
            rather than repeating the publisher on every route. */}
        <JsonLd data={[organizationSchema(), websiteSchema()]} />
        <Providers>
          <ConditionalChrome nav={<NavBar />} footer={<Footer />}>
            {children}
          </ConditionalChrome>
          <CartDrawer />
          <QuickView />
          <EnquiryDialog />
          <Suspense fallback={null}>
            <AuthModal />
          </Suspense>
        </Providers>
        {/* Page views and Core Web Vitals. Both no-op off Vercel, so local dev
            and any other host are unaffected. */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
