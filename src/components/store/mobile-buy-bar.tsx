"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCart } from "./cart-provider";
import { formatPrice } from "@/lib/store/format";
import { buttonClasses } from "@/components/ui/button";

type SelectedVariant = {
  variantId: string;
  variantLabel: string | null;
  priceCents: number;
  compareAtCents?: number | null;
  imageUrl: string | null;
};

/** Sticky bottom buy bar — mobile only. Follows the variant selected above. */
export function MobileBuyBar({
  productId,
  productSlug,
  productName,
  variantId,
  variantLabel,
  priceCents,
  compareAtCents,
  imageUrl,
}: {
  productId: string;
  productSlug: string;
  productName: string;
  variantId: string;
  variantLabel: string | null;
  priceCents: number;
  compareAtCents?: number | null;
  imageUrl: string | null;
}) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);
  const [show, setShow] = useState(false);
  const [selected, setSelected] = useState<SelectedVariant>({
    variantId,
    variantLabel,
    priceCents,
    compareAtCents,
    imageUrl,
  });

  useEffect(() => {
    const onVariant = (e: Event) => {
      const detail = (e as CustomEvent<SelectedVariant>).detail;
      if (!detail?.variantId) return;
      setSelected(detail);
      setAdded(false);
    };
    window.addEventListener("mpw-variant-selected", onVariant);
    return () => window.removeEventListener("mpw-variant-selected", onVariant);
  }, []);

  useEffect(() => {
    const updateVisibility = () => {
      const buyBox = document.getElementById("product-buy-box");
      setShow(!buyBox || buyBox.getBoundingClientRect().bottom < 0);
    };
    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility);
    return () => {
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, []);

  if (!show) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-charcoal">{productName}</p>
          <p className="truncate text-sm font-semibold text-primary">
            {formatPrice(selected.priceCents)}
            {selected.compareAtCents && selected.compareAtCents > selected.priceCents ? (
              <span className="ml-1 text-xs font-semibold text-muted-foreground line-through">
                {formatPrice(selected.compareAtCents)}
              </span>
            ) : null}
            {selected.variantLabel ? (
              <span className="ml-1 text-xs font-medium text-muted-foreground">
                · {selected.variantLabel}
              </span>
            ) : null}
          </p>
        </div>
        {added ? (
          <>
            <span className="shrink-0 rounded-full bg-primary-soft px-3 py-1.5 text-sm font-bold text-primary">
              Added ✓
            </span>
            <Link
              href="/store/checkout"
              className={buttonClasses({ size: "lg", className: "shrink-0" })}
            >
              Checkout
            </Link>
          </>
        ) : (
          <button
            type="button"
            className={buttonClasses({ size: "lg", className: "shrink-0" })}
            onClick={() => {
              addItem({
                variantId: selected.variantId,
                productId,
                productSlug,
                name: productName,
                variantLabel: selected.variantLabel,
                priceCents: selected.priceCents,
                imageUrl: selected.imageUrl,
              });
              setAdded(true);
            }}
          >
            Add to Cart
          </button>
        )}
      </div>
    </div>
  );
}
