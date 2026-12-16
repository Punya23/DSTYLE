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
    <form onSubmit={onSubmit} className="mt-6">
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
          className="min-h-12 min-w-0 flex-1 border-b border-brand-ivory/50 bg-transparent font-sans text-base text-brand-ivory placeholder:text-brand-ivory/60 focus:border-brand-ivory focus:outline-none"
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
          className="btn-ivory min-h-12 shrink-0 disabled:opacity-50"
        >
          {status === "saving" ? "…" : "Join"}
        </button>
      </div>
      {message && (
        <p
          className={`mt-2 text-[13px] font-sans ${
            status === "error" ? "text-brand-rose" : "text-brand-champagne"
          }`}
        >
          {message}
        </p>
      )}
    </form>
  );
}
