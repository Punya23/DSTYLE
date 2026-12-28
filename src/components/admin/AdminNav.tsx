"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Layers,
  LogOut,
  Undo2,
  Ticket,
  Settings,
  LayoutGrid,
  Star,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Collections", href: "/admin/collections", icon: LayoutGrid },
  { label: "Inventory", href: "/admin/inventory", icon: Layers },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag },
  { label: "Returns", href: "/admin/returns", icon: Undo2 },
  { label: "Reviews", href: "/admin/reviews", icon: Star },
  { label: "Coupons", href: "/admin/coupons", icon: Ticket },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({
  email,
}: {
  email: string | null | undefined;
}) {
  const pathname = usePathname() ?? "/admin";

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-[240px] shrink-0 bg-brand-ink text-white flex-col sticky top-0 h-screen">
        <div className="px-5 py-6 border-b border-white/[0.08]">
          <Link href="/admin" className="block">
            <span className="font-display text-[1.35rem] tracking-[0.22em] uppercase">
              Dstyle
            </span>
          </Link>
          <p className="mt-1 text-[10px] font-sans font-medium tracking-[0.16em] uppercase text-brand-champagne/60">
            Operations
          </p>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-3 px-3 py-2.5 text-[11px] font-sans font-medium tracking-[0.14em] uppercase transition-colors",
                  active
                    ? "bg-white/[0.08] text-white"
                    : "text-white/50 hover:text-white hover:bg-white/[0.04]"
                )}
              >
                <Icon
                  size={15}
                  className={cn(
                    "transition-colors",
                    active ? "text-brand-champagne" : "group-hover:text-brand-champagne"
                  )}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="px-3 pb-5 border-t border-white/[0.08] pt-4">
          {email && (
            <p className="px-3 mb-3 text-[11px] font-sans text-white/35 truncate" title={email}>
              {email}
            </p>
          )}
          <Link
            href="/"
            className="flex items-center gap-3 px-3 py-2 text-[10px] font-sans tracking-[0.14em] uppercase text-white/40 hover:text-brand-champagne transition-colors"
          >
            View store
          </Link>
          <Link
            href="/api/auth/signout"
            className="flex items-center gap-3 px-3 py-2 text-[10px] font-sans tracking-[0.14em] uppercase text-white/40 hover:text-white transition-colors"
          >
            <LogOut size={14} />
            Sign out
          </Link>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="md:hidden sticky top-0 z-20 bg-brand-ink text-white">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-display text-lg tracking-[0.2em] uppercase">Dstyle</span>
            <span className="text-[9px] font-sans tracking-[0.16em] uppercase text-brand-champagne/70">
              Ops
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="text-[10px] font-sans tracking-[0.14em] uppercase text-white/50">
              Store
            </Link>
            <Link
              href="/api/auth/signout"
              aria-label="Sign out"
              className="text-white/50 hover:text-white transition-colors"
            >
              <LogOut size={16} />
            </Link>
          </div>
        </div>
        <nav className="flex gap-1 px-2 pb-2 overflow-x-auto hide-scrollbar border-t border-white/10 pt-2">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-1.5 shrink-0 px-3 py-1.5 text-[10px] font-sans font-medium tracking-[0.14em] uppercase transition-colors",
                  active
                    ? "bg-white text-brand-ink"
                    : "text-white/60 hover:text-white bg-white/[0.06]"
                )}
              >
                <Icon size={13} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
