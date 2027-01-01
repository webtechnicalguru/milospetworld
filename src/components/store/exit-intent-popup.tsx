"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X, Mail, Tag, CheckCircle2 } from "lucide-react";
import { trackStoreEvent } from "@/lib/analytics";
import { useStoreCoupon } from "./use-store-coupon";

// Recovery links already contain a saved-cart incentive; never interrupt them.
const SUPPRESS_PATHS = ["/store/recover"];

function popupContext(pathname: string): "checkout" | "cart" | "store" {
  if (pathname.startsWith("/store/checkout")) return "checkout";
  if (pathname.startsWith("/store/cart")) return "cart";
  return "store";
}

/** Exit-intent discount rescue. Shows once per session per funnel context. */
export function ExitIntentPopup() {
  const pathname = usePathname();
  const { apply } = useStoreCoupon();
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<"idle" | "loading" | "done" | "error">("idle");

  useEffect(() => {
    if (SUPPRESS_PATHS.some((p) => pathname.startsWith(p))) return;
    const context = popupContext(pathname);
    const key = `mpw-exit-popup:${context}`;
    if (sessionStorage.getItem(key)) return;

    let shown = false;
    const show = (trigger: string) => {
      if (shown) return;
      shown = true;
      sessionStorage.setItem(key, "1");
      trackStoreEvent("exit_popup_show", {
        metadata: { context, trigger },
      });
      setOpen(true);
    };

    // Desktop: true exit intent — the pointer leaves through the top of the
    // viewport, normally toward the tab close/control area.
    const onLeave = (e: MouseEvent) => {
      if (e.clientY <= 0) show("mouseleave");
    };
    document.addEventListener("mouseleave", onLeave);

    // Mobile has no reliable close-tab signal. Use a strong abandonment
    // heuristic instead: after meaningful engagement, a fast scroll all the
    // way back to the top often precedes tapping Back. No timer and no popup
    // merely for reading/scrolling down the page.
    let maxY = window.scrollY;
    let lastY = window.scrollY;
    const startedAt = Date.now();
    const onScroll = () => {
      const y = window.scrollY;
      maxY = Math.max(maxY, y);
      const fastReturnToTop = lastY - y > 220;
      if (
        Date.now() - startedAt > 8000 &&
        maxY > 450 &&
        y < 120 &&
        fastReturnToTop
      ) {
        show("mobile-scroll-exit");
      }
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  function applyDiscount() {
    const result = apply("WELCOME10");
    if (!result.ok) return;
    setApplied(true);
    trackStoreEvent("exit_popup_apply", {
      couponCode: result.coupon.code,
      metadata: { context: popupContext(pathname) },
    });
  }

  if (!open) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.includes("@") || emailState === "loading") return;
    setEmailState("loading");
    try {
      const res = await fetch("/api/store/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setEmailState("done");
        if (!applied) applyDiscount();
      } else {
        setEmailState("error");
      }
    } catch {
      setEmailState("error");
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-charcoal/50 backdrop-blur-[2px]"
        onClick={() => setOpen(false)}
      />
      <div className="relative w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <button
          type="button"
          aria-label="Close popup"
          onClick={() => setOpen(false)}
          className="absolute right-3 top-3 z-10 rounded-full bg-white/80 p-1.5 text-charcoal transition hover:bg-soft-green"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="bg-gradient-to-br from-primary-soft via-cream to-honey-light px-6 pb-6 pt-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white">
            <Tag className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-2xl font-black tracking-tight text-charcoal">
            Wait — before you go
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Take <strong>10% off this order</strong> with{" "}
            <strong>WELCOME10</strong>. Apply it now and it will stay ready in
            your cart and checkout.
          </p>

          {applied ? (
            <div className="mt-5 rounded-xl bg-primary-soft px-4 py-3">
              <p className="flex items-center justify-center gap-2 text-sm font-bold text-primary">
                <CheckCircle2 className="h-5 w-5" />
                10% off applied
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Your total updates automatically before payment.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={applyDiscount}
              className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-[var(--radius-control)] bg-primary px-5 text-base font-black text-white shadow-sm transition hover:bg-primary-dark"
            >
              Apply 10% off now
            </button>
          )}

          <div className="mt-5 border-t border-charcoal/10 pt-4">
            {emailState === "done" ? (
              <p className="text-xs font-semibold text-primary">
                You&apos;re on the list — the code is also on its way to your inbox.
              </p>
            ) : (
              <form onSubmit={submit} className="flex gap-2">
                <input
                  type="email"
                  required
                  placeholder="Email me the code too"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-[var(--radius-control)] border border-border bg-white px-3 text-sm outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={emailState === "loading"}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] bg-charcoal px-3 text-xs font-bold text-white transition hover:bg-primary disabled:opacity-60"
                >
                  <Mail className="h-4 w-4" />
                  {emailState === "loading" ? "…" : "Send"}
                </button>
              </form>
            )}
            {emailState === "error" && (
              <p className="mt-2 text-xs text-red-600">
                Something went wrong — you can still use the apply button above.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-4 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-charcoal hover:underline"
          >
            {applied ? "Continue" : "No thanks, I'll pay full price"}
          </button>
        </div>
      </div>
    </div>
  );
}
