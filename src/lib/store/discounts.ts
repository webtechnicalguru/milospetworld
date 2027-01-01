export type StoreCoupon = {
  code: "WELCOME10";
  percentOff: number;
  description: string;
};

/**
 * Store coupon definitions. Client UI uses these for immediate feedback;
 * the orders API recomputes the same discount authoritatively server-side.
 */
export const STORE_COUPONS: Record<string, StoreCoupon> = {
  WELCOME10: {
    code: "WELCOME10",
    percentOff: 10,
    description: "10% off eligible items",
  },
};

export function normalizeCouponCode(code: string | null | undefined): string {
  return (code ?? "").replace(/\s+/g, "").toUpperCase();
}

export function getStoreCoupon(
  code: string | null | undefined,
): StoreCoupon | null {
  return STORE_COUPONS[normalizeCouponCode(code)] ?? null;
}

export function calculateCouponDiscountCents(
  coupon: StoreCoupon,
  baseCents: number,
): number {
  if (baseCents <= 0) return 0;
  return Math.min(
    baseCents,
    Math.round((baseCents * coupon.percentOff) / 100),
  );
}
