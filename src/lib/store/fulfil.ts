import "server-only";
import { createStoreServiceClient } from "./db";
import {
  cjCreateOrder,
  cjFreightCalculate,
  cjInventoryByPid,
  isCjConfigured,
  type CjFreightOption,
  type CjInventoryByPid,
  type CjOrderDetail,
} from "@/lib/cj/client";

function asNumber(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

function inventoryUnits(row: Record<string, unknown>): number {
  return Math.max(
    asNumber(row.totalInventory),
    asNumber(row.totalInventoryNum),
    asNumber(row.cjInventory) + asNumber(row.factoryInventory),
    asNumber(row.cjInventoryNum) + asNumber(row.factoryInventoryNum),
  );
}

function inventoryUnitsByCountry(
  inventory: CjInventoryByPid | null,
  vid: string,
): Map<string, number> {
  const variant = inventory?.variantInventories?.find(
    (v) => String(v.vid) === String(vid),
  );
  const rows = variant
    ? (variant.inventory ?? [])
    : (inventory?.inventories ?? []);
  const byCountry = new Map<string, number>();
  for (const row of rows) {
    if (!row.countryCode) continue;
    const country = String(row.countryCode).toUpperCase();
    byCountry.set(country, (byCountry.get(country) ?? 0) + inventoryUnits(row));
  }
  return byCountry;
}

function cheapestFreight(options: CjFreightOption[]): {
  logisticName: string;
  price: number;
  aging?: string;
} | null {
  const valid = options
    .map((option) => {
      const rawPrice = option.logisticPrice ?? option.totalPostageFee;
      return {
        logisticName: option.logisticName ?? option.logisticsName ?? "",
        price: Math.max(asNumber(option.logisticPrice), asNumber(option.totalPostageFee)),
        hasPrice: rawPrice !== undefined && rawPrice !== null && rawPrice !== "",
        aging: option.logisticAging ?? option.aging,
        error: option.error,
      };
    })
    .filter((option) => option.logisticName && option.hasPrice && option.price >= 0 && !option.error)
    .sort((a, b) => a.price - b.price);
  return valid[0] ?? null;
}

async function chooseCjRoute(
  db: ReturnType<typeof createStoreServiceClient>,
  items: { product_id?: string | null; cj_vid: string; quantity: number }[],
  destinationCountry: string,
): Promise<{ origin: string; logisticName: string; price: number; aging?: string }> {
  const productIds = [...new Set(items.map((item) => item.product_id).filter(Boolean))] as string[];
  const { data: products, error } = await db
    .from("store_products")
    .select("id,cj_pid")
    .in("id", productIds);
  if (error) throw new Error(`product lookup failed: ${error.message}`);

  const pidByProductId = new Map(
    (products ?? []).map((product) => [String(product.id), String(product.cj_pid)]),
  );
  const pids = [...new Set([...pidByProductId.values()].filter(Boolean))];
  const inventories = new Map<string, CjInventoryByPid | null>();
  await Promise.all(
    pids.map(async (pid) => {
      inventories.set(pid, await cjInventoryByPid(pid).catch(() => null));
    }),
  );

  let commonCountries: Set<string> | null = null;
  for (const item of items) {
    const pid = item.product_id ? pidByProductId.get(String(item.product_id)) : null;
    const stockByCountry = pid
      ? inventoryUnitsByCountry(inventories.get(pid) ?? null, item.cj_vid)
      : new Map<string, number>();
    const countries = new Set(
      [...stockByCountry.entries()]
        .filter(([, units]) => units >= item.quantity)
        .map(([country]) => country),
    );
    if (!countries.size) {
      throw new Error(`CJ reports no warehouse stock for variant ${item.cj_vid}`);
    }
    if (commonCountries === null) {
      commonCountries = countries;
    } else {
      for (const country of [...commonCountries]) {
        if (!countries.has(country)) commonCountries.delete(country);
      }
    }
    if (!commonCountries.size) break;
  }

  if (!commonCountries?.size) {
    throw new Error("CJ order items do not share a stocked warehouse country");
  }
  const stockedCountries = new Set(commonCountries);

  const preferred = [
    destinationCountry,
    "CN",
    "US",
    "CA",
    ...stockedCountries,
  ].filter((country, index, list) => stockedCountries.has(country) && list.indexOf(country) === index);

  for (const origin of preferred) {
    const quote = cheapestFreight(
      await cjFreightCalculate({
        startCountryCode: origin,
        endCountryCode: destinationCountry,
        products: items.map((item) => ({ vid: item.cj_vid, quantity: item.quantity })),
      }).catch(() => []),
    );
    if (quote) return { origin, ...quote };
  }
  throw new Error(`CJ returned no shipping service for ${destinationCountry}`);
}

/**
 * Fulfilment: submit a paid store order to CJ Dropshipping.
 * Called by the Stripe webhook once payment succeeds (wired at launch).
 * Idempotent — skips orders that already have a cj_order_id.
 */
export async function fulfilStoreOrder(orderId: string): Promise<{
  ok: boolean;
  cjOrderId?: string;
  error?: string;
}> {
  if (!isCjConfigured()) return { ok: false, error: "CJ_API_KEY not configured" };
  const db = createStoreServiceClient();

  const { data: order, error } = await db
    .from("store_orders")
    .select("*, store_order_items(*)")
    .eq("id", orderId)
    .single();
  if (error || !order) return { ok: false, error: "order not found" };
  if (order.cj_order_id) return { ok: true, cjOrderId: order.cj_order_id };
  if (order.status !== "paid" && order.status !== "processing") {
    return { ok: false, error: `order status ${order.status} not fulfillable` };
  }

  const items = (order.store_order_items ?? []) as {
    product_id?: string | null;
    cj_vid: string;
    quantity: number;
  }[];
  if (!items.length) return { ok: false, error: "order has no items" };

  const addr = (order.shipping_address ?? {}) as Record<string, string>;
  try {
    const destinationCountry = (addr.countryCode ?? "US").toUpperCase();
    const route = await chooseCjRoute(db, items, destinationCountry);
    const result = await cjCreateOrder({
      orderNumber: order.order_number,
      shippingCountryCode: destinationCountry,
      shippingCountry: addr.country ?? "United States",
      shippingProvince: addr.province,
      shippingCity: addr.city,
      shippingAddress: addr.address1 ?? "",
      shippingAddress2: addr.address2,
      shippingCustomerName: order.customer_name ?? "Customer",
      shippingPhone: addr.phone,
      shippingZip: addr.zip,
      email: order.email,
      remark: `Milo's Pet World order ${order.order_number}`,
      payType: 2, // balance payment — requires prepaid CJ balance
      logisticName: route.logisticName,
      fromCountryCode: route.origin,
      products: items.map((i) => ({ vid: i.cj_vid, quantity: i.quantity })),
    });
    const cjOrderId = String(result?.orderId ?? result?.orderNumber ?? "");
    await db
      .from("store_orders")
      .update({
        cj_order_id: cjOrderId || null,
        status: "processing",
        updated_at: new Date().toISOString(),
      })
      .eq("id", orderId);
    return { ok: true, cjOrderId };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Pull latest tracking from CJ and store it on the order. */
export async function syncOrderTracking(orderId: string): Promise<void> {
  if (!isCjConfigured()) return;
  const db = createStoreServiceClient();
  const { data: order } = await db
    .from("store_orders")
    .select("cj_order_id")
    .eq("id", orderId)
    .single();
  if (!order?.cj_order_id) return;
  try {
    const { cjGetOrderDetail } = await import("@/lib/cj/client");
    const detail = (await cjGetOrderDetail(order.cj_order_id)) as CjOrderDetail;
    const trackingNumber =
      detail.trackingNumber ?? detail.trackNumber ?? detail.logisticsTrackNumber;
    if (trackingNumber) {
      await db
        .from("store_orders")
        .update({
          tracking: [
            {
              carrier: detail.logisticsName,
              number: trackingNumber,
              status: detail.orderStatus,
            },
          ],
          status:
            detail.orderStatus === "DELIVERED" ? "delivered" : "shipped",
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);
    }
  } catch {
    // tracking sync is best-effort; cron can retry
  }
}
