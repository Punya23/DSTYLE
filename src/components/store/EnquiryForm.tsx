"use client";

import { useId, useState } from "react";
import { COMPANY, whatsappUrl } from "@/lib/company";
import { contactSchema } from "@/lib/account-schemas";
import type { EnquirySubject } from "@/store/ui";
import { cn } from "@/lib/utils";

const OCCASIONS = ["My wedding", "A wedding I'm attending", "A festival or puja", "A cocktail or reception", "Family outfits", "Children's wear", "Something else"];
const BUDGETS = ["Not sure yet", "Under ₹30,000", "₹30,000 to ₹60,000", "₹60,000 to ₹1,00,000", "Above ₹1,00,000"];
const TIMES = ["Any time", "Morning", "Afternoon", "Early evening"];

const FIELD =
  "w-full border-0 border-b border-brand-ink/30 bg-transparent px-0 py-2.5 font-sans text-base text-brand-ink placeholder:text-brand-grey-dark focus:border-brand-ink focus:outline-none focus-visible:outline-none aria-invalid:border-brand-wine";
const LABEL = "block font-sans text-[13px] text-brand-ink-soft";

/** Longest side of the reference picture we send. Plenty to read a neckline from. */
const MAX_SIDE = 1400;

/** Re-encodes a picked photo as a small JPEG. This also drops EXIF, GPS included. */
async function toReference(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

/**
 * Atelier enquiry: appointments, pre-bookings and custom work.
 *
 * Posts to the existing `/api/contact`, so it inherits that route's validation,
 * rate limits, honeypot and email delivery. It asks for a time; it never claims
 * one has been booked, because there is no calendar behind it.
 */
export function EnquiryForm({ subject }: { subject: EnquirySubject }) {
  const uid = useId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "reading" | "sending" | "sent">("idle");
  const [reference, setReference] = useState<{ name: string; data: string } | null>(null);

  const about = subject.productName
    ? `${subject.productName}${subject.size ? `, size ${subject.size}` : ""}`
    : null;
  const whatsapp = whatsappUrl(
    about ? `Hello Dstyle, I'd like to ask about the ${about}.` : "Hello Dstyle, I'd like to book an atelier appointment."
  );

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setState("reading");
    try {
      setReference({ name: file.name, data: await toReference(file) });
      setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== "reference")));
    } catch {
      setErrors((prev) => ({ ...prev, reference: "That file could not be opened as a picture. Try a JPEG or PNG." }));
    } finally {
      setState("idle");
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const when = f.date ? new Date(`${f.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "Not given";
    const lines = [
      about && `Piece: ${about}`,
      `Request: ${{ appointment: "Atelier appointment", prebook: "Pre-book", custom: "Custom enquiry" }[subject.intent]}`,
      `Occasion: ${f.occasion}`,
      `Event date: ${when}`,
      `Budget: ${f.budget}`,
      `Preferred time to talk: ${f.time}`,
      f.notes.trim() && `\n${f.notes.trim()}`,
    ].filter(Boolean);

    const parsed = contactSchema.safeParse({
      name: f.name,
      email: f.email,
      phone: f.phone,
      topic: subject.intent === "custom" ? "Custom couture" : "Atelier appointment",
      message: lines.join("\n"),
      company: f.company,
      reference: reference?.data,
    });
    const found: Record<string, string> = {};
    if (!parsed.success) for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
    if (!f.phone.trim()) found.phone = "Add a number we can reach you on";
    setErrors(found);
    if (!parsed.success || found.phone) {
      const first = ["name", "phone", "email", "message"].find((k) => found[k]);
      if (first) document.getElementById(`${uid}-${first === "message" ? "notes" : first}`)?.focus();
      return;
    }

    setState("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "We couldn't send that just now. Please try again.");
      setState("sent");
    } catch (err) {
      setState("idle");
      setErrors({ form: err instanceof TypeError ? "You seem to be offline. Check your connection and try again." : (err as Error).message });
    }
  }

  if (state === "sent") {
    return (
      <div role="status" className="py-10">
        <h3 className="display-3 text-brand-ink">Your request is with the house.</h3>
        <p className="body-copy mt-3 max-w-[46ch]">
          We reply {COMPANY.responseWindow} to agree a time. Nothing is booked until you hear from us.
        </p>
      </div>
    );
  }

  const text = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={`${uid}-${name}`} className={LABEL}>
        {label}
      </label>
      <input
        id={`${uid}-${name}`}
        name={name}
        className={FIELD}
        aria-invalid={Boolean(errors[name]) || undefined}
        aria-describedby={errors[name] ? `${uid}-${name}-error` : undefined}
        {...props}
      />
      {errors[name] && (
        <p id={`${uid}-${name}-error`} className="mt-1.5 font-sans text-[13px] text-brand-wine">
          {errors[name]}
        </p>
      )}
    </div>
  );
  const select = (name: string, label: string, options: string[]) => (
    <div>
      <label htmlFor={`${uid}-${name}`} className={LABEL}>
        {label}
      </label>
      <select id={`${uid}-${name}`} name={name} className={cn(FIELD, "cursor-pointer")}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </div>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      {about && <p className="font-sans text-[14px] text-brand-ink sm:col-span-2">About: {about}</p>}
      {text("name", "Your name", { autoComplete: "name" })}
      {text("phone", "Phone", { type: "tel", autoComplete: "tel", inputMode: "tel" })}
      {text("email", "Email", { type: "email", autoComplete: "email" })}
      {select("occasion", "What are you dressing for?", OCCASIONS)}
      {text("date", "Event date, if you know it", { type: "date" })}
      {select("budget", "Budget", BUDGETS)}
      <div className="sm:col-span-2">
        <label htmlFor={`${uid}-notes`} className={LABEL}>
          What would you like to wear?
        </label>
        <textarea
          id={`${uid}-notes`}
          name="notes"
          rows={3}
          maxLength={1500}
          placeholder="Colours, fabrics, a silhouette you love"
          className={cn(FIELD, "resize-y")}
        />
      </div>
      {select("time", "Best time to talk", TIMES)}
      <div>
        <span className={LABEL}>Reference picture (optional)</span>
        <div className="flex min-h-11 items-center gap-4">
          <label className="link-quiet cursor-pointer text-brand-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-gold">
            {reference ? "Change picture" : "Add a picture"}
            <input type="file" accept="image/*" className="sr-only" onChange={onPick} />
          </label>
          {reference && (
            <>
              <span className="min-w-0 truncate font-sans text-[13px] text-brand-ink-soft">{reference.name}</span>
              <button type="button" onClick={() => setReference(null)} className="link-quiet text-brand-ink-soft">
                Remove
              </button>
            </>
          )}
        </div>
        {errors.reference && <p className="mt-1 font-sans text-[13px] text-brand-wine">{errors.reference}</p>}
      </div>

      {/* Honeypot, same contract as the contact form. */}
      <div aria-hidden className="absolute h-0 w-0 overflow-hidden opacity-0">
        <input name="company" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="sm:col-span-2">
        {(errors.form || errors.message) && (
          <p role="alert" className="mb-4 font-sans text-[14px] text-brand-wine">
            {errors.form ?? errors.message}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="submit" disabled={state !== "idle"} className="btn-primary">
            {state === "sending" ? "Sending" : state === "reading" ? "Reading your picture" : "Request an appointment"}
          </button>
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="link-quiet text-brand-ink">
              Message us on WhatsApp
            </a>
          ) : (
            <a href={COMPANY.instagram} target="_blank" rel="noopener noreferrer" className="link-quiet text-brand-ink">
              Message us on Instagram
            </a>
          )}
        </div>
      </div>
    </form>
  );
}
