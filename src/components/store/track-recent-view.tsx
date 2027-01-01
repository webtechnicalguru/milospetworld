"use client";

import { useEffect } from "react";
import { trackStoreEvent } from "@/lib/analytics";

const KEY = "mpw-recent-products";
const MAX = 8;

export type RecentProduct = {
  slug: string;
  name: string;
  imageUrl: string | null;
  priceCents: number;
  productId?: string;
  variantId?: string;
};

/** Records the viewed product in localStorage (call on every PDP). */
export function TrackRecentView({ product }: { product: RecentProduct }) {
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      const list: RecentProduct[] = raw ? JSON.parse(raw) : [];
      const next = [
        product,
        ...list.filter((p) => p.slug !== product.slug),
      ].slice(0, MAX);
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage unavailable — ignore
    }

    trackStoreEvent("view_item", {
      productSlug: product.slug,
      productId: product.productId,
      variantId: product.variantId,
      valueCents: product.priceCents,
      quantity: 1,
      metadata: { itemName: product.name },
    });
  }, [product]);
  return null;
}
