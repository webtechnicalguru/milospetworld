import { describe, expect, it } from "vitest";
import {
  calculateCouponDiscountCents,
  getStoreCoupon,
  normalizeCouponCode,
} from "@/lib/store/discounts";

describe("store discounts", () => {
  it("normalizes coupon code input", () => {
    expect(normalizeCouponCode("  welcome10 \n")).toBe("WELCOME10");
    expect(normalizeCouponCode("not a real code")).toBe("NOTAREALCODE");
  });

  it("accepts the welcome coupon case-insensitively", () => {
    expect(getStoreCoupon("welcome10")?.code).toBe("WELCOME10");
    expect(getStoreCoupon(" WELCOME10 ")?.percentOff).toBe(10);
  });

  it("rejects unknown coupon codes", () => {
    expect(getStoreCoupon("SAVE50")).toBeNull();
    expect(getStoreCoupon("")).toBeNull();
  });

  it("calculates percentage discounts in cents without exceeding the base", () => {
    const coupon = getStoreCoupon("WELCOME10");
    expect(coupon).not.toBeNull();
    expect(calculateCouponDiscountCents(coupon!, 6100)).toBe(610);
    expect(calculateCouponDiscountCents(coupon!, 999)).toBe(100);
    expect(calculateCouponDiscountCents(coupon!, 0)).toBe(0);
    expect(calculateCouponDiscountCents(coupon!, -100)).toBe(0);
  });
});
