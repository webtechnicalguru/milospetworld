"use client";

import { useState } from "react";
import { CheckCircle2, Tag, X } from "lucide-react";
import { trackStoreEvent } from "@/lib/analytics";
import { useStoreCoupon } from "./use-store-coupon";

/** Discount-code input with immediate validation and cart-total feedback. */
export function CouponBox({ compact = false }: { compact?: boolean }) {
  const { coupon, hydrated, apply, clear } = useStoreCoupon();
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  function submit() {
    const result = apply(input);
    setMessage(
      result.ok
        ? { kind: "success", text: result.message }
        : { kind: "error", text: result.message },
    );
    if (result.ok) {
      trackStoreEvent("coupon_apply", {
        couponCode: result.coupon.code,
      });
    }
  }

  if (!hydrated) {
    return <div className="h-11 rounded-lg bg-muted/60" aria-hidden="true" />;
  }

  if (coupon) {
    return (
      <div className="rounded-lg border border-primary/25 bg-primary-soft/50 p-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-charcoal">
              {coupon.code} applied
            </p>
            <p className="text-xs text-muted-foreground">
              {coupon.description} — bump deals excluded.
            </p>
          </div>
          <button
            type="button"
            aria-label="Remove discount code"
            className="rounded-full p-1 text-muted-foreground transition hover:bg-white hover:text-charcoal"
            onClick={() => {
              clear();
              setMessage(null);
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <label htmlFor={compact ? "cart-coupon" : "checkout-coupon"} className="sr-only">
          Discount code
        </label>
        <input
          id={compact ? "cart-coupon" : "checkout-coupon"}
          className="h-11 min-w-0 flex-1 rounded-[var(--radius-control)] border border-border bg-white px-3 text-sm uppercase outline-none focus:border-primary"
          placeholder="Discount code"
          autoComplete="off"
          value={input}
          onChange={(e) => {
            setInput(e.target.value.toUpperCase());
            setMessage(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button
          type="button"
          onClick={submit}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] bg-charcoal px-4 text-sm font-bold text-white transition hover:bg-primary"
        >
          <Tag className="h-4 w-4" />
          Apply
        </button>
      </div>
      {message && (
        <p
          className={`mt-2 text-xs font-medium ${
            message.kind === "success" ? "text-primary" : "text-red-600"
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
