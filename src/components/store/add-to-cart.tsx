"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShoppingCart, Truck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/store/format";
import { calculateCouponDiscountCents } from "@/lib/store/discounts";
import { trackStoreEvent } from "@/lib/analytics";
import { useCart } from "./cart-provider";
import { useStoreCoupon } from "./use-store-coupon";

interface VariantOption {
  id: string;
  cjVid: string;
  label: string | null;
  options: Record<string, string>;
  priceCents: number;
  compareAtCents: number | null;
  stock: number | null;
  imageUrl: string | null;
}

const COLOR_SWATCHES: Record<string, string> = {
  black: "#171a1c",
  blue: "#2f66b3",
  brown: "#83552f",
  beige: "#d7c3a0",
  camouflage: "linear-gradient(135deg, #5a6541 0%, #b79b67 38%, #263320 68%, #735133 100%)",
  "dark green": "#284f3d",
  gray: "#8f9698",
  grey: "#8f9698",
  green: "#3f7a4d",
  khaki: "#a89264",
  orange: "#df7f2d",
  pink: "#e88ca8",
  purple: "#73569e",
  red: "#b93e3e",
  white: "#ffffff",
  yellow: "#e6bf45",
};

function colorSwatch(choice: string): string | null {
  const normalized = choice.trim().toLowerCase();
  return COLOR_SWATCHES[normalized] ?? null;
}

export function AddToCart({
  productId,
  productSlug,
  productName,
  fallbackImageUrl = null,
  variants,
  fitNote = null,
  sizeGuideHref = null,
}: {
  productId: string;
  productSlug: string;
  productName: string;
  fallbackImageUrl?: string | null;
  variants: VariantOption[];
  fitNote?: string | null;
  sizeGuideHref?: string | null;
}) {
  const router = useRouter();
  const { addItem } = useCart();
  const { coupon } = useStoreCoupon();
  const [variantId, setVariantIdState] = useState(
    () => variants.find((v) => (v.stock ?? 1) > 0)?.id ?? variants[0]?.id ?? "",
  );
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [showAddedModal, setShowAddedModal] = useState(false);

  // Notify the gallery when the selected variant has its own image.
  function setVariantId(id: string) {
    setVariantIdState(id);
    const v = variants.find((x) => x.id === id);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("mpw-variant-image", { detail: v?.imageUrl ?? null }));
      if (v) {
        window.dispatchEvent(
          new CustomEvent("mpw-variant-selected", {
            detail: {
              variantId: v.id,
              variantLabel: v.label,
              priceCents: v.priceCents,
              compareAtCents: v.compareAtCents,
              imageUrl: v.imageUrl ?? fallbackImageUrl,
            },
          }),
        );
      }
    }
  }

  const variant = variants.find((v) => v.id === variantId) ?? variants[0];
  const outOfStock = variant ? (variant.stock ?? 1) <= 0 : true;
  const couponUnitDiscountCents =
    coupon && variant ? calculateCouponDiscountCents(coupon, variant.priceCents) : 0;
  const couponUnitPriceCents = variant
    ? Math.max(0, variant.priceCents - couponUnitDiscountCents)
    : 0;
  const compareAtCents =
    variant?.compareAtCents && variant.compareAtCents > variant.priceCents
      ? variant.compareAtCents
      : null;
  const saleSavingsCents = compareAtCents && variant ? compareAtCents - variant.priceCents : 0;
  const saleDiscountPercent =
    compareAtCents && saleSavingsCents > 0
      ? Math.round((saleSavingsCents / compareAtCents) * 100)
      : 0;
  const activeUnitPriceCents =
    variant && couponUnitDiscountCents > 0 ? couponUnitPriceCents : (variant?.priceCents ?? 0);
  const totalSavingsCents =
    compareAtCents && activeUnitPriceCents > 0 ? compareAtCents - activeUnitPriceCents : 0;

  useEffect(() => {
    if (!showAddedModal) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowAddedModal(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [showAddedModal]);

  // Group options into selectable dimensions when variants expose them.
  const optionKeys = Array.from(new Set(variants.flatMap((v) => Object.keys(v.options ?? {}))));

  /**
   * Select one option while preserving the shopper's other dimensions. The
   * naive "first matching variant" approach resets Size when Color changes
   * (and vice versa), making some combinations effectively impossible.
   */
  function selectOption(key: string, choice: string) {
    const wanted: Record<string, string | undefined> = {};
    for (const k of optionKeys) wanted[k] = variant?.options?.[k];
    wanted[key] = choice;

    const exact = variants.find((v) => optionKeys.every((k) => v.options?.[k] === wanted[k]));
    if (exact) {
      setVariantId(exact.id);
      return;
    }

    const fallback = variants.find((v) => v.options?.[key] === choice);
    if (fallback) setVariantId(fallback.id);
  }

  function choiceAvailable(key: string, choice: string): boolean {
    return variants.some((v) => {
      if ((v.stock ?? 1) <= 0 || v.options?.[key] !== choice) return false;
      return optionKeys.every((other) => {
        if (other === key) return true;
        const selected = variant?.options?.[other];
        return !selected || v.options?.[other] === selected;
      });
    });
  }

  function doAdd() {
    if (!variant || outOfStock) return;
    addItem(
      {
        variantId: variant.id,
        productId,
        productSlug,
        name: productName,
        variantLabel: variant.label,
        priceCents: variant.priceCents,
        imageUrl: variant.imageUrl ?? fallbackImageUrl,
      },
      qty,
    );
  }

  function handleAdd() {
    doAdd();
    setAdded(true);
    setShowAddedModal(true);
    setTimeout(() => setAdded(false), 1600);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-honey/35 bg-gradient-to-br from-honey-light/80 to-white p-4">
        {variant && coupon && couponUnitDiscountCents > 0 ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-black uppercase tracking-[0.14em] text-muted-foreground">
                  Your price
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                  <p className="text-3xl font-black tracking-tight text-primary">
                    {formatPrice(couponUnitPriceCents)}
                  </p>
                  <p className="text-sm font-semibold text-muted-foreground">
                    {compareAtCents && (
                      <>
                        Regular <span className="line-through">{formatPrice(compareAtCents)}</span>
                        <span className="mx-1">·</span>
                      </>
                    )}
                    Sale <span className="line-through">{formatPrice(variant.priceCents)}</span>
                  </p>
                </div>
              </div>
              {compareAtCents && totalSavingsCents > 0 && (
                <span className="shrink-0 rounded-full bg-honey px-2.5 py-1 text-xs font-black text-charcoal">
                  SAVE {Math.round((totalSavingsCents / compareAtCents) * 100)}%
                </span>
              )}
            </div>
            <p className="mt-2 inline-flex rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">
              {coupon.code} applied — extra {formatPrice(couponUnitDiscountCents)} off
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-black uppercase tracking-[0.14em] text-muted-foreground">
                  {compareAtCents ? "Sale price" : "Price"}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                  <p className="text-3xl font-black tracking-tight text-primary">
                    {variant ? formatPrice(variant.priceCents) : "—"}
                  </p>
                  {compareAtCents && (
                    <p className="text-base font-semibold text-muted-foreground line-through">
                      {formatPrice(compareAtCents)}
                    </p>
                  )}
                </div>
              </div>
              {compareAtCents && saleDiscountPercent > 0 && (
                <span className="shrink-0 rounded-full bg-honey px-2.5 py-1 text-xs font-black text-charcoal">
                  {saleDiscountPercent}% OFF
                </span>
              )}
            </div>
            {compareAtCents && saleSavingsCents > 0 && (
              <p className="mt-1 text-xs font-bold text-charcoal">
                You save {formatPrice(saleSavingsCents)} vs the regular price
              </p>
            )}
            <p className="mt-2 text-xs font-medium text-muted-foreground">
              Free US shipping included · Sale price applies automatically
            </p>
          </div>
        )}
      </div>

      {optionKeys.length > 0 && (
        <div className="space-y-3">
          {optionKeys.map((key) => {
            const choices = Array.from(
              new Set(variants.map((v) => v.options?.[key]).filter((x): x is string => Boolean(x))),
            );
            if (choices.length <= 1) return null;

            // Many options → dropdown; few → buttons
            if (choices.length > 4) {
              return (
                <div key={key}>
                  <label
                    htmlFor={`opt-${key}`}
                    className="mb-1.5 block text-sm font-semibold capitalize text-charcoal"
                  >
                    {key}
                  </label>
                  <select
                    id={`opt-${key}`}
                    value={variant?.options?.[key] ?? ""}
                    onChange={(e) => selectOption(key, e.target.value)}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-white px-3 text-sm font-medium text-charcoal outline-none focus:border-primary"
                  >
                    {choices.map((choice) => {
                      const available = choiceAvailable(key, choice);
                      return (
                        <option key={choice} value={choice} disabled={!available}>
                          {choice}
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            }

            return (
              <div key={key}>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold capitalize text-charcoal">{key}</p>
                  {key.toLowerCase() === "size" && sizeGuideHref && (
                    <a
                      href={sizeGuideHref}
                      className="text-xs font-bold text-primary underline-offset-2 hover:underline"
                    >
                      Check size guide
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {choices.map((choice) => {
                    const available = choiceAvailable(key, choice);
                    const active = variant?.options?.[key] === choice;
                    const swatch = key.toLowerCase().includes("color") ? colorSwatch(choice) : null;
                    return (
                      <button
                        key={choice}
                        type="button"
                        disabled={!available}
                        aria-pressed={active}
                        onClick={() => selectOption(key, choice)}
                        className={`inline-flex items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-sm font-medium transition ${
                          active
                            ? "border-primary bg-primary text-white"
                            : "border-border bg-white hover:border-primary/40"
                        } disabled:opacity-40`}
                      >
                        {swatch && (
                          <span
                            aria-hidden
                            className="h-4 w-4 shrink-0 rounded-full border border-black/20 shadow-inner"
                            style={{ background: swatch }}
                          />
                        )}
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {variants.length > 1 &&
        optionKeys.length === 0 &&
        (variants.length > 4 ? (
          <div>
            <label
              htmlFor="variant-select"
              className="mb-1.5 block text-sm font-semibold text-charcoal"
            >
              Options
            </label>
            <select
              id="variant-select"
              value={variant?.id ?? ""}
              onChange={(e) => setVariantId(e.target.value)}
              className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-white px-3 text-sm font-medium text-charcoal outline-none focus:border-primary"
            >
              {variants.map((v) => (
                <option key={v.id} value={v.id} disabled={(v.stock ?? 1) <= 0}>
                  {v.label ?? v.id.slice(0, 8)}
                  {(v.stock ?? 1) <= 0 ? " — out of stock" : ""}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <p className="mb-1.5 text-sm font-semibold text-charcoal">Options</p>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariantId(v.id)}
                  className={`rounded-[var(--radius-control)] border px-3 py-1.5 text-sm font-medium transition ${
                    variant?.id === v.id
                      ? "border-primary bg-primary text-white"
                      : "border-border bg-white hover:border-primary/40"
                  }`}
                >
                  {v.label ?? v.id.slice(0, 8)}
                </button>
              ))}
            </div>
          </div>
        ))}

      {variant?.label && (
        <p aria-live="polite" className="text-xs font-medium text-muted-foreground">
          Selected: <span className="font-bold text-charcoal">{variant.label}</span>
        </p>
      )}

      {fitNote && (
        <p className="rounded-lg border border-primary/15 bg-soft-green px-3 py-2 text-xs font-medium leading-relaxed text-charcoal">
          <span className="font-bold text-primary">Fit tip:</span> {fitNote}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center rounded-[var(--radius-control)] border border-border bg-white">
          <button
            type="button"
            aria-label="Decrease quantity"
            className="px-3 py-2 text-lg leading-none"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
          >
            −
          </button>
          <span className="w-8 text-center text-sm font-semibold">{qty}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            className="px-3 py-2 text-lg leading-none"
            onClick={() => setQty((q) => Math.min(10, q + 1))}
          >
            +
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <Button
          size="lg"
          className="w-full font-bold shadow-md sm:flex-1"
          disabled={!variant || outOfStock}
          onClick={handleAdd}
        >
          <ShoppingCart className="h-5 w-5" aria-hidden />
          {outOfStock ? "Out of Stock" : added ? "Added to Cart ✓" : "Add to Cart"}
        </Button>
        <Button
          size="lg"
          variant="honey"
          className="w-full font-bold shadow-md sm:flex-1"
          disabled={!variant || outOfStock}
          onClick={() => {
            if (variant) {
              trackStoreEvent("buy_now", {
                productSlug,
                productId,
                variantId: variant.id,
                valueCents: variant.priceCents * qty,
                quantity: qty,
                metadata: { itemName: productName, variantLabel: variant.label },
              });
            }
            doAdd();
            router.push("/store/checkout");
          }}
        >
          <Zap className="h-5 w-5" aria-hidden />
          Buy Now
        </Button>
      </div>
      {!outOfStock && (
        <div className="space-y-2 rounded-xl border border-primary/15 bg-soft-green/70 px-3 py-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
            <span className="inline-block h-2 w-2 rounded-full bg-primary" />
            In stock — ready to ship
          </p>
          <div className="grid gap-1.5 text-xs text-muted-foreground">
            <p className="flex items-start gap-1.5">
              <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span>
                {productSlug ===
                "pet-harness-luxury-dog-leash-set-chest-dog-nylon-camouflage--066496"
                  ? "US warehouse · typically 3–5 business days after dispatch"
                  : "Ships in 7–12 business days"}{" "}
                · Free US shipping
              </span>
            </p>
            <p className="flex items-start gap-1.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              <span>Secure PayPal checkout · 30-day returns</span>
            </p>
          </div>
        </div>
      )}

      {/* Post-add modal — continue shopping or checkout */}
      {showAddedModal && variant && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Added to cart"
        >
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-charcoal/50 backdrop-blur-[2px]"
            onClick={() => setShowAddedModal(false)}
          />
          <div className="relative w-full max-w-sm rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xl text-primary">
                ✓
              </span>
              <div className="min-w-0">
                <p className="font-bold text-charcoal">Added to cart</p>
                <p className="truncate text-sm text-muted-foreground">
                  {qty}× {productName}
                  {variant.label ? ` — ${variant.label}` : ""}
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-2">
              <Button
                size="lg"
                className="w-full"
                onClick={() => {
                  setShowAddedModal(false);
                  router.push("/store/checkout");
                }}
              >
                Proceed to checkout
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="w-full"
                onClick={() => setShowAddedModal(false)}
              >
                Continue shopping
              </Button>
            </div>
            <Link
              href="/store/cart"
              onClick={() => setShowAddedModal(false)}
              className="mt-3 block w-full text-center text-xs font-medium text-muted-foreground underline-offset-2 hover:text-charcoal hover:underline"
            >
              View cart
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
