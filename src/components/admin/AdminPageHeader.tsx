import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/**
 * Shared operations header. Sans, not italic display — the storefront owns
 * editorial type; the admin panel is a tool and should read like one.
 */
export function AdminPageHeader({
  kicker,
  title,
  description,
  back,
  action,
}: {
  kicker?: string;
  title: string;
  description?: string;
  back?: { href: string; label: string };
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex items-start justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="mb-4 inline-flex items-center gap-1.5 text-[10px] font-sans tracking-[0.14em] uppercase text-brand-grey-dark hover:text-brand-gold transition-colors"
          >
            <ChevronLeft size={12} />
            {back.label}
          </Link>
        )}
        {kicker && (
          <p className="mb-1 text-[10px] font-sans font-medium tracking-[0.16em] uppercase text-brand-gold">
            {kicker}
          </p>
        )}
        <h1 className="text-[1.75rem] sm:text-[2rem] font-sans font-semibold tracking-[-0.03em] text-brand-ink leading-tight">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-[13px] font-sans text-brand-ink-soft max-w-[52ch]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0 pt-1">{action}</div>}
    </div>
  );
}
