// Reprices active CJ store variants from live supplier cost + live freight + target profit.
//
// Usage:
//   node scripts/reprice-cj-store-products.mjs              # dry run
//   node scripts/reprice-cj-store-products.mjs --write      # update Supabase
//   node scripts/reprice-cj-store-products.mjs --limit 2    # test a few products
//
// Cache/report files are written to .tmp-export/ (gitignored). No secrets are printed.
import { createClient } from "@supabase/supabase-js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env.prod"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    }),
);
for (const [k, v] of Object.entries(process.env)) if (v) env[k] = v;

const CJ_KEY = env.CJ_API_KEY;
const CJ_BASE = env.CJ_API_BASE ?? "https://developers.cjdropshipping.com/api2.0/v1";
if (!CJ_KEY) throw new Error("CJ_API_KEY missing");
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const WRITE = process.argv.includes("--write");
const REFRESH = process.argv.includes("--refresh");
const EXACT = process.argv.includes("--exact");
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : dflt;
};
const LIMIT = Number(arg("limit", "0")) || 0;
const OFFSET = Number(arg("offset", "0")) || 0;
const ONLY_SLUGS = String(arg("slug", "")).split(",").filter(Boolean);
const DESTINATION = String(arg("destination", "US")).toUpperCase();
const MAX_FAST_DAYS = Number(arg("max-fast-days", "12"));

// Owner-directed minimum profit tiers. Landed cost means CJ unit cost + CJ freight.
const LOW_TIER_THRESHOLD_CENTS = Number(env.REPRICE_LOW_THRESHOLD_CENTS ?? 2500);
const HIGH_TIER_THRESHOLD_CENTS = Number(env.REPRICE_HIGH_THRESHOLD_CENTS ?? 5000);
const LOW_MARGIN_CENTS = Number(env.REPRICE_LOW_MARGIN_CENTS ?? 2500);
const MID_MARGIN_CENTS = Number(env.REPRICE_MID_MARGIN_CENTS ?? 3000);
const HIGH_MARGIN_CENTS = Number(env.REPRICE_HIGH_MARGIN_CENTS ?? 5000);

// Payment cost allowance. Keeping this in the price protects the target profit after fees.
const PAYMENT_RATE = Number(env.REPRICE_PAYMENT_RATE ?? 0.0349);
const PAYMENT_FIXED_CENTS = Number(env.REPRICE_PAYMENT_FIXED_CENTS ?? 49);

const OUT_DIR = join(root, ".tmp-export");
mkdirSync(OUT_DIR, { recursive: true });
const CACHE_FILE = join(OUT_DIR, "cj-pricing-cache.json");
const REPORT_FILE = join(OUT_DIR, "cj-pricing-report.json");
const CSV_FILE = join(OUT_DIR, "cj-pricing-report.csv");
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

function loadCache() {
  if (!existsSync(CACHE_FILE)) return { products: {}, freight: {} };
  try {
    const parsed = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
    return { products: parsed.products ?? {}, freight: parsed.freight ?? {} };
  } catch {
    return { products: {}, freight: {} };
  }
}
const cache = loadCache();
function saveCache() {
  writeFileSync(CACHE_FILE, JSON.stringify(cache));
}
function fresh(iso) {
  return !REFRESH && iso && Date.now() - new Date(iso).getTime() < CACHE_TTL_MS;
}

let token = null;
async function getToken() {
  if (token) return token;
  const res = await fetch(`${CJ_BASE}/authentication/getAccessToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: CJ_KEY }),
  });
  const json = await res.json();
  if (!json?.result || !json?.data?.accessToken) {
    throw new Error(`CJ auth failed: ${json?.message ?? res.status}`);
  }
  token = json.data.accessToken;
  return token;
}

async function cj(path, init) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${CJ_BASE}${path}`, {
        ...init,
        headers: {
          "CJ-Access-Token": await getToken(),
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
      });
      const json = await res.json();
      if (json?.code === 200 && json?.result !== false) {
        await sleep(1050); // free CJ accounts are limited to about 1 request/second
        return json.data;
      }
      if (json?.code === 1600001) {
        token = null;
        await sleep(1200);
        continue;
      }
      if (json?.code === 16900500) {
        throw new Error("CJ daily API points exhausted");
      }
      lastError = new Error(`CJ ${path} -> ${json?.code ?? res.status} ${json?.message ?? ""}`.trim());
      if (!/frequency|too many|rate|limit/i.test(json?.message ?? "")) break;
      await sleep(2200);
    } catch (error) {
      lastError = error;
      if (/daily API points/.test(String(error?.message))) break;
      await sleep(1200);
    }
  }
  throw lastError ?? new Error(`CJ ${path} failed`);
}

function asNumber(value) {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

function inventoryUnits(row) {
  return Math.max(
    asNumber(row?.totalInventory),
    asNumber(row?.totalInventoryNum),
    asNumber(row?.cjInventory) + asNumber(row?.factoryInventory),
    asNumber(row?.cjInventoryNum) + asNumber(row?.factoryInventoryNum),
  );
}

function centsFromDollars(value) {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n * 100) : null;
}

function parseMaxDays(aging) {
  const nums = String(aging ?? "").match(/\d+/g)?.map(Number) ?? [];
  return nums.length ? Math.max(...nums) : 999;
}

function normalizeFreight(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const logisticCents = centsFromDollars(row?.logisticPrice);
      const totalCents = centsFromDollars(row?.totalPostageFee);
      const priceCents = Math.max(logisticCents ?? -1, totalCents ?? -1);
      return {
        service: row?.logisticName ?? row?.logisticsName ?? null,
        priceCents: priceCents >= 0 ? priceCents : null,
        maxDays: parseMaxDays(row?.logisticAging ?? row?.aging),
        aging: row?.logisticAging ?? row?.aging ?? null,
        hasError: Boolean(row?.error || row?.errorMessage),
      };
    })
    .filter((row) => row.service && row.priceCents !== null && row.priceCents >= 0 && !row.hasError)
    .sort((a, b) => a.priceCents - b.priceCents || a.maxDays - b.maxDays);
}

function pickCheapFast(rows) {
  const valid = normalizeFreight(rows);
  const fast = valid.filter((row) => row.maxDays <= MAX_FAST_DAYS);
  const picked = (fast.length ? fast : valid)[0] ?? null;
  return picked ? { ...picked, slowFallback: !fast.length } : null;
}

function chooseOrigin(entries, destination) {
  const positive = (entries ?? [])
    .map((entry) => ({ country: String(entry?.countryCode ?? "").toUpperCase(), units: inventoryUnits(entry) }))
    .filter((entry) => entry.country && entry.units > 0);
  if (!positive.length) return null;
  const preferred = destination === "US"
    ? ["US", "CN", "CA"]
    : [destination, "US", "CN", "CA"];
  for (const country of preferred) {
    if (positive.some((entry) => entry.country === country)) return country;
  }
  return positive[0].country;
}

function targetMarginCents(landedCents) {
  if (landedCents >= HIGH_TIER_THRESHOLD_CENTS) return HIGH_MARGIN_CENTS;
  if (landedCents >= LOW_TIER_THRESHOLD_CENTS) return MID_MARGIN_CENTS;
  return LOW_MARGIN_CENTS;
}

function roundUpToDollar(cents) {
  return Math.ceil((cents - 0.000001) / 100) * 100;
}

function calculateSalePriceCents(costCents, freightCents) {
  const landedCents = costCents + freightCents;
  const marginCents = targetMarginCents(landedCents);
  const raw = (landedCents + marginCents + PAYMENT_FIXED_CENTS) / (1 - PAYMENT_RATE);
  const priceCents = roundUpToDollar(raw);
  const paymentCents = priceCents * PAYMENT_RATE + PAYMENT_FIXED_CENTS;
  return {
    landedCents,
    marginCents,
    priceCents,
    estimatedNetCents: Math.round(priceCents - landedCents - paymentCents),
  };
}

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function getProductApiData(pid) {
  const cached = cache.products[pid];
  if (fresh(cached?.fetchedAt)) return cached;
  const variants = await cj(`/product/variant/query?pid=${encodeURIComponent(pid)}`);
  const inventory = await cj(`/product/stock/getInventoryByPid?pid=${encodeURIComponent(pid)}`);
  const row = { fetchedAt: nowIso(), variants, inventory };
  cache.products[pid] = row;
  saveCache();
  return row;
}

async function getFreight(vid, origin, destination) {
  const key = `${vid}:${origin}:${destination}`;
  const cached = cache.freight[key];
  if (fresh(cached?.fetchedAt)) return cached;
  const rows = await cj("/logistic/freightCalculate", {
    method: "POST",
    body: JSON.stringify({
      startCountryCode: origin,
      endCountryCode: destination,
      products: [{ vid, quantity: 1 }],
    }),
  });
  const row = { fetchedAt: nowIso(), rows };
  cache.freight[key] = row;
  saveCache();
  return row;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index], index);
      }
    }),
  );
  return results;
}

async function main() {
  const { data: products, error: productError } = await sb
    .from("store_products")
    .select("id,slug,name,cj_pid,cost_cents")
    .eq("status", "active")
    .order("slug")
    .limit(1000);
  if (productError) throw new Error(productError.message);
  const filteredProducts = ONLY_SLUGS.length
    ? (products ?? []).filter((p) => ONLY_SLUGS.includes(p.slug))
    : (products ?? []);
  const selectedProducts = filteredProducts.slice(OFFSET, LIMIT ? OFFSET + LIMIT : undefined);
  const { data: dbVariants, error: variantError } = await sb
    .from("store_variants")
    .select("id,product_id,cj_vid,cj_sku,label,price_cents,compare_at_cents,cost_cents,stock")
    .in("product_id", selectedProducts.map((p) => p.id))
    .limit(3000);
  if (variantError) throw new Error(variantError.message);

  const variantsByProduct = new Map();
  for (const row of dbVariants ?? []) {
    if (!variantsByProduct.has(row.product_id)) variantsByProduct.set(row.product_id, []);
    variantsByProduct.get(row.product_id).push(row);
  }

  const reportRows = [];
  const errors = [];
  let apiProducts = 0;
  let freightGroups = 0;

  console.log(`${WRITE ? "WRITE" : "DRY RUN"} — ${selectedProducts.length} products, destination ${DESTINATION}, fast <= ${MAX_FAST_DAYS} days`);

  for (const product of selectedProducts) {
    const rows = variantsByProduct.get(product.id) ?? [];
    if (!rows.length) continue;
    try {
      const apiData = await getProductApiData(String(product.cj_pid));
      apiProducts++;
      const cjVariantByVid = new Map((apiData.variants ?? []).map((v) => [String(v.vid), v]));
      const inventoryByVid = new Map(
        (apiData.inventory?.variantInventories ?? []).map((v) => [String(v.vid), v.inventory ?? []]),
      );
      const productInventory = apiData.inventory?.inventories ?? [];

      const enriched = rows.map((row) => {
        const cjVariant = cjVariantByVid.get(String(row.cj_vid));
        const apiCostCents = centsFromDollars(cjVariant?.variantSellPrice);
        const entries = inventoryByVid.get(String(row.cj_vid)) ?? productInventory;
        return {
          ...row,
          apiCostCents: apiCostCents ?? row.cost_cents,
          weight: cjVariant?.variantWeight ?? "",
          length: cjVariant?.variantLength ?? "",
          width: cjVariant?.variantWidth ?? "",
          height: cjVariant?.variantHeight ?? "",
          origin: chooseOrigin(entries, DESTINATION),
          missingInCj: !cjVariant,
        };
      });

      const groups = new Map();
      for (const row of enriched) {
        if ((row.stock ?? 0) <= 0 || !row.origin || !row.apiCostCents || row.missingInCj) {
          reportRows.push({
            product,
            variant: row,
            skipped: true,
            reason: row.missingInCj ? "missing in CJ variant API" : !row.origin ? "no stocked origin" : !row.apiCostCents ? "missing CJ cost" : "zero stock",
          });
          continue;
        }
        const key = EXACT
          ? String(row.cj_vid)
          : [row.apiCostCents, row.weight, row.length, row.width, row.height, row.origin].join(":");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }

      for (const groupRows of groups.values()) {
        const representative = groupRows.find((row) => (row.stock ?? 0) > 0) ?? groupRows[0];
        try {
          const freight = await getFreight(String(representative.cj_vid), representative.origin, DESTINATION);
          freightGroups++;
          const quote = pickCheapFast(freight.rows);
          if (!quote) {
            for (const row of groupRows) {
              reportRows.push({ product, variant: row, skipped: true, reason: `no freight quote from ${representative.origin}` });
            }
            continue;
          }
          for (const row of groupRows) {
            const pricing = calculateSalePriceCents(row.apiCostCents, quote.priceCents);
            const compareAtCents = row.compare_at_cents && row.compare_at_cents > pricing.priceCents
              ? row.compare_at_cents
              : null;
            reportRows.push({
              product,
              variant: row,
              skipped: false,
              representativeVid: representative.cj_vid,
              apiCostCents: row.apiCostCents,
              origin: representative.origin,
              quote,
              pricing,
              compareAtCents,
            });
          }
        } catch (error) {
          for (const row of groupRows) {
            reportRows.push({
              product,
              variant: row,
              skipped: true,
              reason: error instanceof Error ? error.message : String(error),
            });
          }
        }
      }
    } catch (error) {
      errors.push(`${product.slug}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const updateRows = reportRows.filter((row) => !row.skipped);
  const priceChanges = updateRows.filter((row) => row.variant.price_cents !== row.pricing.priceCents);
  const costChanges = updateRows.filter((row) => row.variant.cost_cents !== row.apiCostCents);
  const increases = priceChanges.filter((row) => row.pricing.priceCents > row.variant.price_cents);
  const decreases = priceChanges.filter((row) => row.pricing.priceCents < row.variant.price_cents);
  const slow = updateRows.filter((row) => row.quote.slowFallback);

  let updated = 0;
  const updateErrors = [];
  if (WRITE) {
    const updatedAt = nowIso();
    await mapLimit(updateRows, 10, async (row) => {
      const { error } = await sb
        .from("store_variants")
        .update({
          price_cents: row.pricing.priceCents,
          cost_cents: row.apiCostCents,
          compare_at_cents: row.compareAtCents,
          updated_at: updatedAt,
        })
        .eq("id", row.variant.id);
      if (error) updateErrors.push(`${row.product.slug}/${row.variant.id}: ${error.message}`);
      else updated++;
    });

    await mapLimit(selectedProducts, 10, async (product) => {
      const costs = reportRows
        .filter((row) => !row.skipped && row.product.id === product.id)
        .map((row) => row.apiCostCents)
        .filter((n) => Number.isFinite(n));
      if (!costs.length) return;
      const { error } = await sb
        .from("store_products")
        .update({ cost_cents: Math.min(...costs), updated_at: updatedAt })
        .eq("id", product.id);
      if (error) updateErrors.push(`${product.slug}: product cost ${error.message}`);
    });
  }

  const csvRows = [
    [
      "slug", "variant", "old_price_usd", "cj_cost_usd", "freight_usd", "service", "eta_days", "origin",
      "margin_target_usd", "new_price_usd", "estimated_net_usd", "slow_fallback", "skipped", "reason",
    ],
    ...reportRows.map((row) => [
      row.product.slug,
      row.variant.label ?? row.variant.cj_vid,
      row.variant.price_cents ? (row.variant.price_cents / 100).toFixed(2) : "",
      row.apiCostCents ? (row.apiCostCents / 100).toFixed(2) : row.variant.cost_cents ? (row.variant.cost_cents / 100).toFixed(2) : "",
      row.quote ? (row.quote.priceCents / 100).toFixed(2) : "",
      row.quote?.service ?? "",
      row.quote?.aging ?? "",
      row.origin ?? "",
      row.pricing ? (row.pricing.marginCents / 100).toFixed(2) : "",
      row.pricing ? (row.pricing.priceCents / 100).toFixed(2) : "",
      row.pricing ? (row.pricing.estimatedNetCents / 100).toFixed(2) : "",
      row.quote?.slowFallback ? "yes" : "no",
      row.skipped ? "yes" : "no",
      row.reason ?? "",
    ]),
  ];
  writeFileSync(CSV_FILE, csvRows.map((row) => row.map(csvEscape).join(",")).join("\n"));

  const report = {
    generatedAt: nowIso(),
    write: WRITE,
    destination: DESTINATION,
    maxFastDays: MAX_FAST_DAYS,
    marginRulesCents: {
      low: LOW_MARGIN_CENTS,
      mid: MID_MARGIN_CENTS,
      high: HIGH_MARGIN_CENTS,
      lowTierThreshold: LOW_TIER_THRESHOLD_CENTS,
      highTierThreshold: HIGH_TIER_THRESHOLD_CENTS,
      paymentRate: PAYMENT_RATE,
      paymentFixed: PAYMENT_FIXED_CENTS,
    },
    products: selectedProducts.length,
    variants: dbVariants?.length ?? 0,
    apiProducts,
    freightGroups,
    updateRows: updateRows.length,
    priceChanges: priceChanges.length,
    costChanges: costChanges.length,
    increases: increases.length,
    decreases: decreases.length,
    unchanged: updateRows.length - priceChanges.length,
    skipped: reportRows.length - updateRows.length,
    slowFallback: slow.length,
    updated,
    errors,
    updateErrors,
    rows: reportRows.map((row) => ({
      slug: row.product.slug,
      variantId: row.variant.id,
      vid: row.variant.cj_vid,
      label: row.variant.label,
      oldPriceCents: row.variant.price_cents,
      costCents: row.apiCostCents ?? row.variant.cost_cents,
      freightCents: row.quote?.priceCents ?? null,
      service: row.quote?.service ?? null,
      eta: row.quote?.aging ?? null,
      origin: row.origin ?? null,
      marginTargetCents: row.pricing?.marginCents ?? null,
      newPriceCents: row.pricing?.priceCents ?? null,
      estimatedNetCents: row.pricing?.estimatedNetCents ?? null,
      slowFallback: row.quote?.slowFallback ?? null,
      skipped: row.skipped,
      reason: row.reason ?? null,
    })),
  };
  writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2));

  console.log(JSON.stringify({ ...report, rows: undefined }, null, 2));
  console.log(`Report: ${REPORT_FILE}`);
  console.log(`CSV: ${CSV_FILE}`);

  const examples = priceChanges
    .sort((a, b) => Math.abs(b.pricing.priceCents - b.variant.price_cents) - Math.abs(a.pricing.priceCents - a.variant.price_cents))
    .slice(0, 12);
  if (examples.length) {
    console.log("\nLargest price changes:");
    for (const row of examples) {
      console.log(`${row.product.slug} | ${row.variant.label ?? row.variant.cj_vid} | $${(row.variant.price_cents / 100).toFixed(2)} -> $${(row.pricing.priceCents / 100).toFixed(2)} | cost $${(row.apiCostCents / 100).toFixed(2)} + ship $${(row.quote.priceCents / 100).toFixed(2)} | net ~$${(row.pricing.estimatedNetCents / 100).toFixed(2)}`);
    }
  }
  if (errors.length || updateErrors.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
