"use client";

import { useState } from "react";

/**
 * Footer signup. Hits POST /api/newsletter — the endpoint existed and wrote
 * to NewsletterSubscriber, but nothing in the UI called it. `company` is a
 * honeypot; leave it empty and visually hidden.
 */
export function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");
    setMessage(null);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), company: "" }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setStatus("error");
        setMessage(body?.error ?? "Could not sign you up. Please try again.");
        return;
      }
      setStatus("done");
      setEmail("");
      setMessage("You're on the list.");
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 pt-7 border-t border-white/[0.08]">
      <p className="text-[10px] font-sans font-medium tracking-[0.16em] uppercase text-brand-gold/70 mb-3">
        Atelier notes
      </p>
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="newsletter-email">
          Email
        </label>
        <input
          id="newsletter-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@email.com"
          disabled={status === "saving"}
          className="min-w-0 flex-1 bg-transparent border border-white/15 px-3 py-2.5 text-[13px] font-sans text-white placeholder:text-white/30 focus:outline-none focus:border-brand-champagne"
        />
        {/* Honeypot — bots fill every field; humans never see this. */}
        <input
          type="text"
          name="company"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden
          className="absolute -left-[9999px] h-0 w-0 opacity-0"
        />
        <button
          type="submit"
          disabled={status === "saving"}
          className="shrink-0 px-4 py-2.5 text-[10px] font-sans font-medium tracking-[0.16em] uppercase bg-white text-brand-ink hover:bg-brand-champagne transition-colors disabled:opacity-50"
        >
          {status === "saving" ? "…" : "Join"}
        </button>
      </div>
      {message && (
        <p
          className={`mt-2 text-[11px] font-sans ${
            status === "error" ? "text-red-300" : "text-brand-champagne/80"
          }`}
        >
          {message}
        </p>
      )}
    </form>
  );
}
