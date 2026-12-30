import "server-only";
import { createStoreServiceClient, type StoreDb } from "./db";
import { cjInventoryByPid, isCjConfigured } from "@/lib/cj/client";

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

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index]!);
      }
    }),
  );
  return results;
}

const HIGH_SUPPLIER_COST_OUT_OF_STOCK_CENTS = 10000;

export async function syncCjInventory(db: StoreDb = createStoreServiceClient()) {
  if (!isCjConfigured()) return { ok: false as const, error: "CJ_API_KEY not configured" };

  const [{ data: products, error: productError }, { data: variants, error: variantError }] = await Promise.all([
    db.from("store_products").select("id,cj_pid").eq("status", "active").limit(1000),
    db.from("store_variants").select("id,product_id,cj_vid,stock,cost_cents").limit(2000),
  ]);
  if (productError || variantError) {
    return { ok: false as const, error: productError?.message ?? variantError?.message };
  }

  const variantsByProduct = new Map<string, { id: string; cj_vid: string; stock: number | null }[]>();
  for (const variant of variants ?? []) {
    const key = String(variant.product_id);
    if (!variantsByProduct.has(key)) variantsByProduct.set(key, []);
    variantsByProduct.get(key)!.push({
      id: String(variant.id),
      cj_vid: String(variant.cj_vid),
      stock: typeof variant.stock === "number" ? variant.stock : null,
    });
  }

  const stockByVid = new Map<string, number>();
  const missingVids = new Set<string>();
  const errors: string[] = [];
  await mapLimit(products ?? [], 4, async (product) => {
    try {
      const inventory = await cjInventoryByPid(String(product.cj_pid));
      const seen = new Set<string>();
      for (const row of inventory.variantInventories ?? []) {
        if (!row.vid) continue;
        const vid = String(row.vid);
        seen.add(vid);
        const total = (row.inventory ?? []).reduce((sum, entry) => sum + inventoryUnits(entry), 0);
        stockByVid.set(vid, total);
      }
      for (const variant of variantsByProduct.get(String(product.id)) ?? []) {
        if (!seen.has(variant.cj_vid)) missingVids.add(variant.cj_vid);
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  });

  const updates = new Map<string, number>();
  for (const variant of variants ?? []) {
    const vid = String(variant.cj_vid);
    const highSupplierCostBlocked = Number(variant.cost_cents ?? 0) > HIGH_SUPPLIER_COST_OUT_OF_STOCK_CENTS;
    const supplierStock = stockByVid.has(vid) ? stockByVid.get(vid)! : missingVids.has(vid) ? 0 : null;
    const nextStock = highSupplierCostBlocked ? 0 : supplierStock;
    if (nextStock !== null && nextStock !== variant.stock) updates.set(String(variant.id), nextStock);
  }

  const rows = [...updates.entries()].map(([id, stock]) => ({ id, stock }));
  let updated = 0;
  const updateErrors: string[] = [];
  const now = new Date().toISOString();
  await mapLimit(rows, 20, async (row) => {
    const { error } = await db
      .from("store_variants")
      .update({ stock: row.stock, updated_at: now })
      .eq("id", row.id);
    if (error) updateErrors.push(error.message);
    else updated += 1;
  });

  return {
    ok: errors.length === 0 && updateErrors.length === 0,
    products: products?.length ?? 0,
    variants: variants?.length ?? 0,
    cjVids: stockByVid.size,
    updatesNeeded: rows.length,
    updated,
    zeroStockUpdates: rows.filter((row) => row.stock <= 0).length,
    missingVariants: missingVids.size,
    highSupplierCostBlocked: (variants ?? []).filter((variant) => Number(variant.cost_cents ?? 0) > HIGH_SUPPLIER_COST_OUT_OF_STOCK_CENTS).length,
    apiErrors: errors.length,
    updateErrors: updateErrors.length,
  };
}
