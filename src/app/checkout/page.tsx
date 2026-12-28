"use client";

import { useRef, useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import Image from "next/image";
import Script from "next/script";
import Link from "next/link";
import { CreditCard, Truck, Plus } from "lucide-react";
import { useCartStore } from "@/store/cart";
import { useCartQuote } from "@/hooks/use-cart-quote";
import { CouponField, PriceBreakdown } from "@/components/store/PriceBreakdown";
import { formatPrice, cn, variantLabel } from "@/lib/utils";
import { orderRef } from "@/lib/account";
import { formatAddress, type SavedAddress } from "@/lib/address";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

declare global {
  interface Window {
    Razorpay: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

interface Address {
  name: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
}

type PayMethod = "razorpay" | "cod";

/** How a finished checkout ended. `refunded`: paid, but it could not go ahead. */
type Outcome = { orderId: string; refunded: boolean; notice: string | null };

const REQUIRED: (keyof Address)[] = ["name", "line1", "city", "state", "pincode", "phone"];

export default function CheckoutPage() {
  const { data: session } = useSession();
  const { items, couponCode, clearCart } = useCartStore();

  const [address, setAddress] = useState<Address>({
    name: session?.user?.name ?? "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
  });
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  // `null` means "use the form below" — either a new address, or the only
  // option available before anything has been saved.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveAddress, setSaveAddress] = useState(true);
  const [method, setMethod] = useState<PayMethod>("razorpay");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // The last order request and its key. Sending the same thing again (a double
  // click, a retry after a dropped connection) reuses the key, so the server
  // returns the first order instead of making a second.
  const attempt = useRef<{ request: string; key: string } | null>(null);
  // The bag they were told they had just ordered. Pressing again for it means yes.
  const repeatOf = useRef<string | null>(null);

  // The bill is priced server-side, so GST, shipping and the coupon shown here
  // are the exact figures the order will be created with.
  const {
    quote,
    loading: quoteLoading,
    couponError,
    codBlocked,
    problems,
    settled,
    refresh,
  } = useCartQuote(method);

  // Pull the address book once the shopper is known to be signed in, and
  // pre-select their default so returning customers can pay in one click.
  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    fetch("/api/addresses")
      .then((res) => (res.ok ? res.json() : { addresses: [] }))
      .then((json) => {
        if (cancelled) return;
        const list = (json.addresses ?? []) as SavedAddress[];
        setSavedAddresses(list);
        const preferred = list.find((a) => a.isDefault) ?? list[0];
        if (preferred) setSelectedId(preferred.id);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [session?.user]);

  const set = (field: keyof Address, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }));
    setError(null);
  };

  const selectedAddress = savedAddresses.find((a) => a.id === selectedId) ?? null;

  const handlePlaceOrder = async () => {
    setError(null);

    if (!selectedAddress) {
      const missing = REQUIRED.find((f) => !address[f].trim());
      if (missing) {
        setError("Please fill in all required delivery details.");
        return;
      }
    }
    if (method === "cod" && codBlocked) {
      setError(codBlocked);
      return;
    }
    if (method === "razorpay" && (!scriptReady || typeof window.Razorpay === "undefined")) {
      setError("Payment is still loading — please try again in a moment.");
      return;
    }

    setLoading(true);
    const body = {
      items: items.map((i) => ({ skuId: i.skuId, quantity: i.quantity })),
      ...(selectedAddress ? { addressId: selectedAddress.id } : { address, saveAddress }),
      paymentMethod: method,
      couponCode,
      // Only the server's own figure. The first-paint estimate can be off.
      expectedTotal: settled ? quote.total : undefined,
    };
    const request = JSON.stringify(body);
    if (attempt.current?.request !== request) {
      attempt.current = { request, key: crypto.randomUUID() };
    }

    try {
      const res = await fetch("/api/payment/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...body,
          idempotencyKey: attempt.current.key,
          confirmRepeat: repeatOf.current === JSON.stringify(body.items),
        }),
      });
      const data = await res.json();

      if (res.status === 401) {
        setError("Please sign in to complete your order.");
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Could not place your order. Please try again.");
        if (data.retry) attempt.current = null;
        if (data.repeat) repeatOf.current = JSON.stringify(body.items);
        // Stock, price or coupon moved: show the bag as it is now.
        if (res.status === 409 && !data.repeat) refresh();
        setLoading(false);
        return;
      }

      // Confirmed already: cash on delivery, or a retry of an order that went through.
      if (data.cod || data.paid) {
        clearCart();
        setOutcome({ orderId: data.orderId, refunded: false, notice: null });
        setLoading(false);
        return;
      }

      // Razorpay online payment
      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "Dstyle",
        description: "Indian Couture",
        order_id: data.razorpayOrderId,
        prefill: {
          name: selectedAddress?.name ?? address.name,
          email: session?.user?.email ?? undefined,
          contact: selectedAddress?.phone ?? address.phone,
        },
        theme: { color: "#0a0a0a" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verify = await fetch("/api/payment/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(response),
            });
            const vdata = await verify.json();
            if (verify.ok && vdata.success) {
              clearCart();
              setOutcome({ orderId: vdata.orderId, refunded: false, notice: vdata.notice ?? null });
            } else if (vdata.refunded) {
              // The bag stays: whatever is still in stock can be ordered again.
              setOutcome({ orderId: vdata.orderId, refunded: true, notice: vdata.error });
            } else {
              setError(UNCONFIRMED);
            }
          } catch {
            setError(UNCONFIRMED);
          } finally {
            setLoading(false);
          }
        },
      });

      rzp.on("payment.failed", () => {
        setError(
          "That payment did not go through. You can try again. If your bank shows a charge, it is returned automatically."
        );
        setLoading(false);
      });

      rzp.open();
      setLoading(false);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  if (outcome) {
    return (
      <div className="pt-[72px] min-h-screen flex items-center justify-center px-6 bg-brand-ivory">
        <div className="text-center max-w-md">
          <div className="mx-auto mb-8 grid place-items-center h-16 w-16 rounded-full border border-brand-gold text-brand-gold-deep text-2xl">
            {outcome.refunded ? "!" : "✓"}
          </div>
          <p className="text-[11px] font-sans tracking-luxe uppercase text-brand-gold-deep mb-3">
            {outcome.refunded ? "Order not completed" : "Order confirmed"} · {orderRef(outcome.orderId)}
          </p>
          <h1 className="font-display italic text-4xl md:text-5xl text-brand-ink mb-5">
            {outcome.refunded ? "We're sorry." : "Thank you."}
          </h1>
          {outcome.notice && (
            <p className="mb-5 border border-brand-gold/40 bg-brand-gold/5 px-4 py-3 font-sans text-[14px] text-brand-ink leading-relaxed">
              {outcome.notice}
            </p>
          )}
          {!outcome.refunded && (
            <p className="font-sans text-[14px] text-brand-ink-soft leading-relaxed mb-9">
              A confirmation email is on its way. Our atelier will begin preparing your pieces with
              care.
            </p>
          )}
          <Link href={`/account/orders/${outcome.orderId}`}>
            <Button size="lg">View My Order</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="pt-[72px] min-h-screen flex items-center justify-center px-6 bg-brand-ivory">
        <div className="text-center max-w-md">
          <h1 className="font-display italic text-4xl text-brand-ink mb-4">Your bag is empty</h1>
          <p className="font-sans text-[14px] text-brand-grey-dark mb-8">Discover our latest couture and festive edits.</p>
          <Link href="/collections">
            <Button size="lg">Explore Collections</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onReady={() => setScriptReady(true)}
      />

      <div className="pt-[72px] min-h-screen bg-brand-ivory">
        <div className="max-w-[1100px] mx-auto px-6 lg:px-12 py-14 grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-12 lg:gap-16">
          {/* Address + payment */}
          <div>
            <p className="text-[11px] font-sans tracking-luxe uppercase text-brand-gold-deep mb-2">Checkout</p>
            <h1 className="font-display italic text-4xl text-brand-ink mb-9">Delivery Details</h1>

            {savedAddresses.length > 0 && (
              <div className="mb-8 space-y-3">
                {savedAddresses.map((saved) => (
                  <button
                    key={saved.id}
                    onClick={() => {
                      setSelectedId(saved.id);
                      setError(null);
                    }}
                    className={cn(
                      "w-full flex items-start gap-4 px-5 py-4 border text-left transition-colors",
                      selectedId === saved.id
                        ? "border-brand-gold bg-brand-gold/5"
                        : "border-brand-ivory-deep bg-white hover:border-brand-gold/50"
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1 shrink-0 h-4 w-4 rounded-full border grid place-items-center",
                        selectedId === saved.id ? "border-brand-gold" : "border-[#ccc]"
                      )}
                    >
                      {selectedId === saved.id && (
                        <span className="h-2 w-2 rounded-full bg-brand-gold" />
                      )}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="text-[13px] font-sans font-medium text-brand-ink">
                          {saved.name}
                        </span>
                        {saved.isDefault && (
                          <span className="text-[11px] font-sans tracking-luxe uppercase text-brand-gold-deep">
                            Default
                          </span>
                        )}
                      </span>
                      <span className="block text-[11px] font-sans text-brand-grey-dark mt-0.5 leading-relaxed">
                        {formatAddress(saved)}
                      </span>
                      <span className="block text-[11px] font-sans text-brand-grey-dark">{saved.phone}</span>
                    </span>
                  </button>
                ))}

                <button
                  onClick={() => {
                    setSelectedId(null);
                    setError(null);
                  }}
                  className={cn(
                    "w-full flex items-center gap-4 px-5 py-4 border text-left transition-colors",
                    selectedId === null
                      ? "border-brand-gold bg-brand-gold/5"
                      : "border-brand-ivory-deep bg-white hover:border-brand-gold/50"
                  )}
                >
                  <span className={cn("shrink-0", selectedId === null ? "text-brand-gold-deep" : "text-brand-grey-dark")}>
                    <Plus size={18} strokeWidth={1.5} />
                  </span>
                  <span className="text-[13px] font-sans font-medium text-brand-ink">
                    Deliver to a new address
                  </span>
                </button>
              </div>
            )}

            <div className={cn("space-y-5", selectedAddress && "hidden")}>
              <Input label="Full Name" value={address.name} onChange={(e) => set("name", e.target.value)} placeholder="As on ID" required />
              <Input label="Address Line 1" value={address.line1} onChange={(e) => set("line1", e.target.value)} placeholder="House / Flat / Building" required />
              <Input label="Address Line 2" value={address.line2} onChange={(e) => set("line2", e.target.value)} placeholder="Street / Area (optional)" />
              <div className="grid grid-cols-2 gap-4">
                <Input label="City" value={address.city} onChange={(e) => set("city", e.target.value)} placeholder="Mumbai" required />
                <Input label="State" value={address.state} onChange={(e) => set("state", e.target.value)} placeholder="Maharashtra" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Input label="Pincode" value={address.pincode} onChange={(e) => set("pincode", e.target.value)} placeholder="400001" required />
                <Input label="Phone" value={address.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91 98765 43210" required />
              </div>

              <label className="flex items-center gap-2.5 text-[12px] font-sans text-brand-ink-soft cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(e) => setSaveAddress(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#b8935e]"
                />
                Save this address to my address book
              </label>
            </div>

            {/* Payment method */}
            <h2 className="mt-11 mb-5 text-[11px] font-sans font-semibold tracking-luxe uppercase text-brand-ink">
              Payment Method
            </h2>
            <div className="space-y-3">
              <MethodOption
                active={method === "razorpay"}
                onClick={() => { setMethod("razorpay"); setError(null); }}
                icon={<CreditCard size={18} strokeWidth={1.5} />}
                title="Pay Online"
                subtitle="UPI · Cards · Netbanking, secured by Razorpay"
              />
              <MethodOption
                active={method === "cod"}
                onClick={() => { setMethod("cod"); setError(null); }}
                icon={<Truck size={18} strokeWidth={1.5} />}
                title="Cash on Delivery"
                subtitle={codBlocked ?? "Pay when your order arrives"}
                disabled={codBlocked !== null}
              />
            </div>
          </div>

          {/* Order summary */}
          <div className="lg:sticky lg:top-[100px] lg:self-start">
            <div className="border border-brand-ivory-deep bg-white p-7 space-y-6">
              <h2 className="text-[11px] font-sans font-semibold tracking-luxe uppercase text-brand-ink">Order Summary</h2>

              <div className="space-y-4 max-h-[280px] overflow-y-auto">
                {items.map((item) => (
                  <div key={item.skuId} className="flex gap-3">
                    <div className="relative h-20 w-16 bg-brand-ivory-deep shrink-0 overflow-hidden">
                      <Image src={item.image} alt={item.productName} fill className="object-cover" sizes="64px" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-sans text-brand-ink leading-snug font-medium line-clamp-1">{item.productName}</p>
                      <p className="text-[11px] font-sans text-brand-grey-dark mt-0.5">{variantLabel(item)} · Qty {item.quantity}</p>
                      <p className="text-[12px] font-sans text-brand-ink mt-1">{formatPrice(item.price * item.quantity)}</p>
                      <StockProblemNote problem={problems.find((p) => p.skuId === item.skuId)} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-brand-ivory-deep pt-4">
                <CouponField error={couponError} applied={quote.coupon} className="mb-4" />
                <PriceBreakdown quote={quote} loading={quoteLoading} />
              </div>

              {error && (
                <p role="alert" className="text-[12px] font-sans text-brand-wine bg-brand-wine/5 border border-brand-wine/20 px-3 py-2.5 leading-snug">
                  {error}
                </p>
              )}

              <Button className="w-full" size="lg" onClick={handlePlaceOrder} loading={loading} disabled={items.length === 0}>
                {method === "cod" ? "Place Order" : `Pay ${formatPrice(quote.total)}`}
              </Button>

              <p className="text-[12px] font-sans text-brand-grey-dark text-center tracking-wide">
                {method === "cod" ? "Pay in cash when your couture arrives" : "Secured by Razorpay · UPI · Cards · Netbanking"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/** Money may have moved and we could not confirm it. The webhook and the hourly check will. */
const UNCONFIRMED =
  "We couldn't confirm your payment yet. If money left your account, please don't pay again: your order will be confirmed by email shortly, or refunded.";

function StockProblemNote({ problem }: { problem?: { available: number } }) {
  if (!problem) return null;
  return (
    <p className="mt-1 text-[11px] font-sans text-brand-wine">
      {problem.available === 0 ? "Sold out. Please remove it." : `Only ${problem.available} left.`}
    </p>
  );
}

function MethodOption({
  active,
  onClick,
  icon,
  title,
  subtitle,
  disabled = false,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "w-full flex items-center gap-4 px-5 py-4 border text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        active ? "border-brand-gold bg-brand-gold/5" : "border-brand-ivory-deep bg-white hover:border-brand-gold/50"
      )}
    >
      <span className={cn("shrink-0", active ? "text-brand-gold-deep" : "text-brand-grey-dark")}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-sans font-medium text-brand-ink">{title}</span>
        <span className="block text-[11px] font-sans text-brand-grey-dark mt-0.5">{subtitle}</span>
      </span>
      <span className={cn("shrink-0 h-4 w-4 rounded-full border grid place-items-center", active ? "border-brand-gold" : "border-[#ccc]")}>
        {active && <span className="h-2 w-2 rounded-full bg-brand-gold" />}
      </span>
    </button>
  );
}
