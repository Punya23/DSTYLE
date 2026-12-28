"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Mic, X } from "lucide-react";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart";
import { useAuthModal } from "@/store/auth-modal";
import { useDialog } from "@/hooks/use-dialog";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { availabilityFor, fromPrice, isSoldOut } from "@/lib/inventory";
import { COMPANY, whatsappUrl } from "@/lib/company";
import { formatPrice, cn, variantLabel } from "@/lib/utils";
import { isVideoUrl } from "@/lib/media";
import type { Product } from "@/types";

/**
 * The Dstyle Concierge.
 *
 * Laid out as a letter rather than a chat: the stylist's words in the display
 * face, the customer's as quiet lines, and the pieces as a small shop you can
 * buy from without leaving. Everything shown about a piece (photograph, price,
 * sizes, stock) comes from the live catalogue, never from the model.
 */

const STARTERS = [
  "I am attending a wedding",
  "Help me find a bridal outfit",
  "Show me festive looks",
  "I need something for a cocktail evening",
  "Help me choose my size",
  "Find something within my budget",
  "I want a custom outfit",
];

type Offline = { collection: string | null; reply: string; handoff?: boolean };

/** What we say when the model can't be reached. Honest, and still useful. */
function offlineReply(text: string): Offline {
  const t = text.toLowerCase();
  if (/(custom|bespoke|alter|made for me|made to)/.test(t)) return { collection: null, reply: "Custom pieces start with a conversation. Tell the house what you have in mind and someone will write back.", handoff: true };
  if (/(size|fit|measure|bust|waist)/.test(t)) return { collection: null, reply: "Our size guide has body measurements for every size. If you fall between two, the house can advise on the cut.", handoff: true };
  if (/(brid|dulhan|my wedding|shaadi)/.test(t)) return { collection: "bridal", reply: "Here is where I would begin, from the bridal collection." };
  if (/(cocktail|party|reception|evening|club|date)/.test(t)) return { collection: "cocktail", reply: "For the evening, I would start with these." };
  if (/(festi|diwali|sangeet|mehndi|wedding|guest|puja|celebrat|navratri|karwa)/.test(t)) return { collection: "festive", reply: "These carry well through a long day of celebrations." };
  if (/(everyday|casual|pret|work|daily|simple|office)/.test(t)) return { collection: "pret", reply: "Easier pieces, for days that don't need an occasion." };
  return { collection: null, reply: "Here are a few pieces from across the house. Tell me the occasion and I can narrow it down." };
}

const COLLECTION_LABEL: Record<string, string> = { bridal: "Bridal", festive: "Festive", cocktail: "Cocktail", pret: "Pret" };

type Msg =
  | { role: "bot"; text: string; products?: Product[]; collection?: string | null; handoff?: boolean }
  | { role: "user"; text: string };

export function StylistConcierge() {
  const { stylistOpen, openStylist, closeStylist, openEnquiry } = useUIStore();
  const quickView = useUIStore((s) => s.quickView);
  const enquiry = useUIStore((s) => s.enquiry);
  const searchOpen = useUIStore((s) => s.searchOpen);
  const cartOpen = useCartStore((s) => s.isOpen);
  const authOpen = useAuthModal((s) => s.isOpen);
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const panelRef = useDialog<HTMLDivElement>(stylistOpen, closeStylist);

  // Product pages have "Ask the stylist" in the purchase panel, and nothing may
  // float over the garment there. Elsewhere the button waits until the hero has
  // gone, clears the footer's links and any form marked `data-no-float` (it would
  // sit on the fields), and steps aside for any open drawer.
  const [covered, setCovered] = useState(true);
  useEffect(() => {
    const zones = [...document.querySelectorAll("[data-site-hero], footer, [data-no-float]")];
    const showing = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) showing.add(e.target);
          else showing.delete(e.target);
        }
        setCovered(showing.size > 0);
      },
      { threshold: 0.1 }
    );
    zones.forEach((z) => io.observe(z));
    return () => io.disconnect();
  }, [pathname]);
  // On a phone the button would sit over whatever is being read, so it follows
  // the same habit as the browser's own toolbar: gone on the way down, back on
  // the way up. It is always in the menu.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 12) return;
      setLeaving(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const quietPage = /^\/(products|checkout|reset-password)\b/.test(pathname ?? "");
  const showTrigger = !covered && !quietPage && !stylistOpen && !cartOpen && !searchOpen && !authOpen && !quickView && !enquiry;

  return (
    <>
      {showTrigger && (
        <button
          type="button"
          onClick={openStylist}
          className={cn(
            leaving && "max-sm:hidden",
            "fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 min-h-11 border border-brand-ink/25 bg-brand-ivory px-4 font-sans text-[13px] text-brand-ink transition-colors hover:bg-brand-ink hover:text-brand-ivory sm:right-6 sm:bottom-6"
          )}
        >
          Ask the stylist
        </button>
      )}

      <AnimatePresence>
        {stylistOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeStylist} className="fixed inset-0 z-50 bg-brand-ink/45" />
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="stylist-title"
              tabIndex={-1}
              initial={reduced ? { opacity: 0 } : { x: "100%" }}
              animate={reduced ? { opacity: 1 } : { x: 0 }}
              exit={reduced ? { opacity: 0 } : { x: "100%" }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[560px] flex-col bg-brand-ivory outline-none"
            >
              <Conversation onClose={closeStylist} onHandoff={() => openEnquiry({ intent: "custom" })} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

/** Kept across openings for as long as the page lives, so closing to look at a piece loses nothing. */
let transcript: Msg[] = [];

function Conversation({ onClose, onHandoff }: { onClose: () => void; onHandoff: () => void }) {
  const seed = useUIStore((s) => s.stylistSeed);
  const clearSeed = useUIStore((s) => s.clearStylistSeed);
  const [messages, setMessages] = useState<Msg[]>(transcript);
  const [thinking, setThinking] = useState(false);
  const [input, setInput] = useState("");
  const catalogue = useRef<Promise<Product[]> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    transcript = messages;
    // Follow the conversation once there is one; before that the panel opens at
    // its top, on the question and the first prompts.
    if (messages.length > 0 || thinking) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  const loadCatalogue = useCallback(() => {
    catalogue.current ??= fetch("/api/products?limit=50")
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then((d: { products?: Product[] }) =>
        // Money columns arrive as strings over JSON.
        (d.products ?? []).map((p) => ({ ...p, skus: p.skus.map((s) => ({ ...s, price: Number(s.price) })) }))
      )
      .catch(() => {
        catalogue.current = null; // let the next question try again
        return [];
      });
    return catalogue.current;
  }, []);

  const ask = useCallback(
    async (text: string) => {
      // One question at a time: a second would be answered without the first's reply.
      if (busy.current) return;
      busy.current = true;
      const history: Msg[] = [...transcript, { role: "user", text }];
      transcript = history;
      setMessages(history);
      setInput("");
      setThinking(true);

      const products = await loadCatalogue();
      let answer: { reply: string; collection: string | null; slugs: string[]; handoff: boolean };
      try {
        const res = await fetch("/api/stylist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history.slice(-12).map((m) => ({ role: m.role === "user" ? "user" : "assistant", text: m.text })) }),
        });
        const data = res.ok ? await res.json() : null;
        if (!data?.reply) throw new Error("offline");
        answer = { reply: data.reply, collection: data.collection ?? null, slugs: data.productSlugs ?? [], handoff: Boolean(data.handoff) };
      } catch {
        const o = offlineReply(text);
        answer = { reply: o.reply, collection: o.collection, slugs: [], handoff: Boolean(o.handoff) };
        if (!o.handoff) {
          answer.slugs = products
            .filter((p) => (!o.collection || p.collection?.slug === o.collection) && !isSoldOut(p.skus))
            .slice(0, 3)
            .map((p) => p.slug);
        }
      }
      const picks = answer.slugs.flatMap((slug) => products.find((p) => p.slug === slug) ?? []);
      const next: Msg[] = [...history, { role: "bot", text: answer.reply, products: picks, collection: answer.collection, handoff: answer.handoff }];
      transcript = next;
      busy.current = false;
      if (!alive.current) return;
      setThinking(false);
      setMessages(next);
    },
    [loadCatalogue]
  );

  // Opened with a question already asked, from a product page or the quiz.
  useEffect(() => {
    if (!seed) return;
    clearSeed();
    queueMicrotask(() => void ask(seed));
  }, [seed, clearSeed, ask]);

  const voice = useSpeechRecognition({ lang: "en-IN", onInterim: setInput, onFinal: (t) => void ask(t) });
  const whatsapp = whatsappUrl("Hello Dstyle, I've been talking to the stylist and would like to continue with the house.");

  return (
    <>
      <header className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 sm:px-9 sm:pt-8">
        <h2 id="stylist-title" className="eyebrow pt-3.5">
          Your Personal Stylist
        </h2>
        <button type="button" onClick={onClose} aria-label="Close the stylist" className="-mr-3 grid h-11 w-11 place-items-center text-brand-ink">
          <X size={20} strokeWidth={1.4} aria-hidden />
        </button>
      </header>

      <div ref={scrollRef} aria-live="polite" className="flex-1 overflow-y-auto overscroll-contain px-5 pb-8 sm:px-9">
        <p className="mt-3 font-display text-[clamp(2.2rem,7vw,3.1rem)] leading-[1.02] tracking-[-0.015em] text-brand-ink text-balance">
          What are you dressing for?
        </p>

        {messages.length === 0 && !thinking && (
          <ul className="mt-7">
            {STARTERS.map((s) => (
              <li key={s} className="border-b border-brand-line">
                <button type="button" onClick={() => void ask(s)} className="min-h-12 w-full text-left font-sans text-[16px] text-brand-ink underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current">
                  {s}
                </button>
              </li>
            ))}
            <li className="pt-5">
              <Link href="/style-quiz" onClick={onClose} className="link-quiet text-brand-ink-soft">
                Or take the five-question style quiz
              </Link>
            </li>
          </ul>
        )}

        <div className="mt-8 space-y-8">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <p key={i} className="border-l border-brand-gold pl-4 font-sans text-[15px] leading-relaxed text-brand-ink-soft">
                <span className="sr-only">You asked: </span>
                {m.text}
              </p>
            ) : (
              <div key={i}>
                <p className="font-sans text-[17px] leading-[1.6] text-brand-ink">{m.text}</p>
                {m.products && m.products.length > 0 && (
                  <ul className="mt-5 space-y-5">
                    {m.products.map((p) => (
                      <Recommendation key={p.id} product={p} onClose={onClose} />
                    ))}
                  </ul>
                )}
                {(m.collection || m.handoff) && (
                  <div className="mt-4 flex flex-wrap gap-x-6">
                    {m.collection && COLLECTION_LABEL[m.collection] && (
                      <Link href={`/collections/${m.collection}`} onClick={onClose} className="link-quiet text-brand-ink">
                        See all {COLLECTION_LABEL[m.collection]}
                      </Link>
                    )}
                    {m.handoff && (
                      <button type="button" onClick={onHandoff} className="link-quiet text-brand-ink">
                        Ask the house directly
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          )}
          {thinking && <p className="font-sans text-[15px] text-brand-ink-soft italic">Looking through the collection</p>}
        </div>
      </div>

      <footer className="shrink-0 border-t border-brand-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-9">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = input.trim();
            if (t && !thinking) void ask(t);
          }}
          className="flex items-center gap-1"
        >
          <label htmlFor="stylist-input" className="sr-only">
            Tell the stylist about the occasion, your budget, colours or size
          </label>
          <input
            id="stylist-input"
            value={input}
            maxLength={600}
            onChange={(e) => setInput(e.target.value)}
            placeholder="The occasion, a colour, a budget"
            className="min-h-12 min-w-0 flex-1 bg-transparent font-sans text-base text-brand-ink placeholder:text-brand-grey-dark focus:outline-none"
          />
          {voice.supported && (
            <button
              type="button"
              onClick={() => (voice.listening ? voice.stop() : voice.start())}
              aria-pressed={voice.listening}
              aria-label={voice.listening ? "Stop listening" : "Speak to the stylist"}
              className={cn("grid h-11 w-11 shrink-0 place-items-center", voice.listening ? "bg-brand-wine text-brand-ivory" : "text-brand-ink")}
            >
              <Mic size={18} strokeWidth={1.4} aria-hidden />
            </button>
          )}
          <button type="submit" disabled={!input.trim() || thinking} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center bg-brand-ink text-brand-ivory disabled:opacity-35">
            <ArrowUp size={18} strokeWidth={1.6} aria-hidden />
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-x-5">
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="link-quiet text-brand-ink-soft">
              Continue with the designer on WhatsApp
            </a>
          ) : (
            <a href={COMPANY.instagram} target="_blank" rel="noopener noreferrer" className="link-quiet text-brand-ink-soft">
              Continue with the designer on Instagram
            </a>
          )}
          {messages.length > 0 && (
            <button type="button" onClick={() => setMessages([])} className="link-quiet text-brand-ink-soft">
              Start again
            </button>
          )}
        </div>
      </footer>
    </>
  );
}

/** One recommended piece, buyable in place. */
function Recommendation({ product, onClose }: { product: Product; onClose: () => void }) {
  const addItem = useCartStore((s) => s.addItem);
  const [added, setAdded] = useState("");
  const photo = product.images.find((i) => !isVideoUrl(i.url));
  const sizes = availabilityFor(product.skus);
  const manyColours = new Set(sizes.map((s) => s.color)).size > 1;
  const label = (s: (typeof sizes)[number]) => (manyColours ? variantLabel(s) : s.size);
  const open = sizes.some((s) => s.available);

  return (
    <li className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4">
      <Link href={`/products/${product.slug}`} onClick={onClose} className="relative block aspect-[4/5] overflow-hidden bg-brand-ivory-deep">
        {photo && <Image src={photo.url} alt={product.name} fill sizes="120px" className="object-cover object-top" />}
      </Link>
      <div className="min-w-0">
        <Link href={`/products/${product.slug}`} onClick={onClose} className="font-sans text-[15px] leading-snug text-brand-ink">
          {product.name}
        </Link>
        <p className="mt-0.5 font-sans text-[14px] text-brand-ink tabular-nums">{formatPrice(fromPrice(product.skus))}</p>
        <p className="mt-2 font-sans text-[13px] text-brand-ink-soft">{open ? "Add a size to your bag" : "Sold out"}</p>
        {open && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sizes.map((s) => (
              <button
                key={s.skuId}
                type="button"
                disabled={!s.available}
                aria-label={s.available ? `Add ${product.name}, size ${label(s)}, to bag` : `Size ${label(s)}, sold out`}
                onClick={() => {
                  addItem(
                    {
                      skuId: s.skuId,
                      productId: product.id,
                      productName: product.name,
                      productSlug: product.slug,
                      image: photo?.url ?? "",
                      size: s.size,
                      color: s.color,
                      price: s.price,
                      quantity: 1,
                      stock: s.stock,
                    },
                    { silent: true }
                  );
                  setAdded(label(s));
                }}
                className={cn(
                  "min-h-11 min-w-11 border px-3 font-sans text-[13px] transition-colors",
                  added === label(s) ? "border-brand-ink bg-brand-ink text-brand-ivory" : "border-brand-ink/30 text-brand-ink hover:border-brand-ink",
                  !s.available && "border-brand-line text-brand-grey-dark line-through hover:border-brand-line"
                )}
              >
                {label(s)}
              </button>
            ))}
          </div>
        )}
        <p role="status" className="mt-1.5 min-h-5 font-sans text-[13px] text-brand-wine">
          {added && `Size ${added} is in your bag`}
        </p>
      </div>
    </li>
  );
}
