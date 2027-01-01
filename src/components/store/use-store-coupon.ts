"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getStoreCoupon,
  normalizeCouponCode,
  type StoreCoupon,
} from "@/lib/store/discounts";

const STORAGE_KEY = "mpw-store-coupon";
const EVENT_NAME = "mpw-store-coupon-changed";

function readStoredCoupon(): StoreCoupon | null {
  if (typeof window === "undefined") return null;
  try {
    return getStoreCoupon(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Shared applied-coupon state, persisted for checkout and cart pages. */
export function useStoreCoupon() {
  const [coupon, setCoupon] = useState<StoreCoupon | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const sync = () => setCoupon(readStoredCoupon());
    queueMicrotask(() => {
      sync();
      setHydrated(true);
    });

    const onCustom = () => sync();
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) sync();
    };
    window.addEventListener(EVENT_NAME, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const apply = useCallback((input: string) => {
    const normalized = normalizeCouponCode(input);
    if (!normalized) {
      return { ok: false as const, message: "Enter a discount code." };
    }
    const next = getStoreCoupon(normalized);
    if (!next) {
      return {
        ok: false as const,
        message: "That discount code is not valid.",
      };
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, next.code);
      window.dispatchEvent(new CustomEvent(EVENT_NAME));
    } catch {
      // State below still applies the discount for this page.
    }
    setCoupon(next);
    return {
      ok: true as const,
      coupon: next,
      message: `${next.code} applied — ${next.description}.`,
    };
  }, []);

  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(EVENT_NAME));
    } catch {
      // State below still clears this page.
    }
    setCoupon(null);
  }, []);

  return { coupon, hydrated, apply, clear };
}
