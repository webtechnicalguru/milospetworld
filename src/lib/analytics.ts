/**
 * Client-side analytics + Google Ads conversion helpers.
 * The gtag.js tag itself is injected by src/app/layout.tsx when
 * NEXT_PUBLIC_GA_MEASUREMENT_ID or NEXT_PUBLIC_GOOGLE_ADS_ID is set;
 * these helpers no-op when the tag isn't loaded.
 */
const g = globalThis as unknown as {
  gtag?: (...args: unknown[]) => void;
};

function gtag(...args: unknown[]) {
  if (typeof window !== "undefined" && typeof g.gtag === "function") {
    g.gtag(...args);
  }
}

export type StoreFunnelEventName =
  | "view_item"
  | "add_to_cart"
  | "buy_now"
  | "begin_checkout"
  | "payment_start"
  | "coupon_apply"
  | "exit_popup_show"
  | "exit_popup_apply"
  | "purchase";

export type StoreFunnelEventPayload = {
  productSlug?: string;
  productId?: string;
  variantId?: string;
  valueCents?: number;
  quantity?: number;
  couponCode?: string;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
};

const SESSION_KEY = "mpw-store-session-id";

function storeSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return null;
  }
}

function analyticsItems(payload: StoreFunnelEventPayload) {
  const metadataItems = payload.metadata?.items;
  if (Array.isArray(metadataItems)) {
    return metadataItems
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const row = item as Record<string, unknown>;
        return {
          item_id: String(row.itemId ?? row.productId ?? ""),
          item_name: typeof row.name === "string" ? row.name : undefined,
          price:
            typeof row.priceCents === "number" ? row.priceCents / 100 : undefined,
          quantity: typeof row.quantity === "number" ? row.quantity : 1,
        };
      })
      .filter((item) => item?.item_id);
  }
  if (!payload.productSlug && !payload.productId) return undefined;
  const quantity = typeof payload.quantity === "number" ? payload.quantity : 1;
  return [
    {
      item_id: String(payload.productSlug ?? payload.productId),
      item_name:
        typeof payload.metadata?.itemName === "string"
          ? payload.metadata.itemName
          : undefined,
      price:
        typeof payload.valueCents === "number"
          ? payload.valueCents / 100 / quantity
          : undefined,
      quantity,
    },
  ];
}

function pushDataLayer(event: string, payload: StoreFunnelEventPayload) {
  const dl = (globalThis as { dataLayer?: unknown[] }).dataLayer;
  if (!Array.isArray(dl)) return;
  const valueCents =
    typeof payload.valueCents === "number" ? payload.valueCents : undefined;
  const items = analyticsItems(payload);
  dl.push({
    event,
    ...payload,
    value: valueCents != null ? valueCents / 100 : undefined,
    currency: valueCents != null ? "USD" : undefined,
    ecommerce: items
      ? {
          value: valueCents != null ? valueCents / 100 : undefined,
          currency: valueCents != null ? "USD" : undefined,
          items,
        }
      : undefined,
  });
}

function persistStoreEvent(
  event: StoreFunnelEventName,
  payload: StoreFunnelEventPayload,
) {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({
    event,
    productSlug: payload.productSlug,
    productId: payload.productId,
    variantId: payload.variantId,
    valueCents: payload.valueCents,
    quantity: payload.quantity,
    couponCode: payload.couponCode,
    metadata: payload.metadata,
    path: window.location.pathname,
    sessionId: storeSessionId(),
  });

  try {
    if (typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const sent = navigator.sendBeacon(
        "/api/store/events",
        new Blob([body], { type: "application/json" }),
      );
      if (sent) return;
    }
    void fetch("/api/store/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt checkout.
  }
}

/**
 * Tracks a lightweight first-party store funnel event. Events are mirrored to
 * dataLayer/GTM where available and persisted through /api/store/events so
 * checkout drop-off can be measured without relying only on ad platforms.
 */
export function trackStoreEvent(
  event: StoreFunnelEventName,
  payload: StoreFunnelEventPayload = {},
) {
  if (typeof window === "undefined") return;
  pushDataLayer(event, payload);
  const valueCents =
    typeof payload.valueCents === "number" ? payload.valueCents : undefined;
  if (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) {
    gtag("event", event, {
      ...payload,
      value: valueCents != null ? valueCents / 100 : undefined,
      currency: valueCents != null ? "USD" : undefined,
      items: analyticsItems(payload),
    });
  }
  persistStoreEvent(event, payload);
}

/**
 * Fires a purchase conversion: GA4 `purchase` event when a measurement ID is
 * configured, plus the Google Ads `conversion` event when the Ads ID + label
 * are configured. `transactionId` (the order number) dedupes Ads conversions.
 */
export function trackPurchase(opts: {
  transactionId: string;
  totalCents: number;
  currency?: string;
  items?: { itemId: string; name: string; priceCents: number; quantity: number }[];
}) {
  const value = opts.totalCents / 100;
  const currency = opts.currency ?? "USD";
  const items = (opts.items ?? []).map((i) => ({
    item_id: i.itemId,
    item_name: i.name,
    price: i.priceCents / 100,
    quantity: i.quantity,
  }));

  // dataLayer push — picked up by GTM tags (GA4 ecommerce + Ads via GTM).
  const dl = (globalThis as { dataLayer?: unknown[] }).dataLayer;
  if (Array.isArray(dl)) {
    dl.push({
      event: "purchase",
      ecommerce: {
        transaction_id: opts.transactionId,
        value,
        currency,
        items,
      },
    });
  }

  if (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) {
    gtag("event", "purchase", {
      transaction_id: opts.transactionId,
      value,
      currency,
      items,
    });
  }

  const adsId = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID;
  const label = process.env.NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL;
  if (adsId && label) {
    gtag("event", "conversion", {
      send_to: `${adsId}/${label}`,
      value,
      currency,
      transaction_id: opts.transactionId,
    });
  }

  persistStoreEvent("purchase", {
    valueCents: opts.totalCents,
    metadata: {
      transactionId: opts.transactionId,
      items: opts.items ?? [],
    },
  });
}
