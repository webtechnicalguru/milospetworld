// Audits whether stocked CJ products can ship internationally and what freight costs.
//
// Usage:
//   node scripts/audit-cj-international-shipping.mjs
//   node scripts/audit-cj-international-shipping.mjs --destinations CA,GB,AU,NZ
//
// Reports and caches are written to .tmp-export/ (gitignored). No secrets are printed.
import { createClient } from "@supabase/supabase-js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env.prod"), "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [
        l.slice(0, i).trim(),
        l
          .slice(i + 1)
          .trim()
          .replace(/^"|"$/g, ""),
      ];
    }),
);
for (const [k, v] of Object.entries(process.env)) if (v) env[k] = v;

const CJ_KEY = env.CJ_API_KEY;
const CJ_BASE = env.CJ_API_BASE ?? "https://developers.cjdropshipping.com/api2.0/v1";
if (!CJ_KEY) throw new Error("CJ_API_KEY missing");
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : dflt;
};
const REFRESH = process.argv.includes("--refresh");
const LIMIT = Number(arg("limit", "0")) || 0;
const OFFSET = Number(arg("offset", "0")) || 0;
const ONLY_SLUGS = String(arg("slug", "")).split(",").filter(Boolean);
const DESTINATIONS = String(arg("destinations", "CA,GB,AU,NZ"))
  .split(",")
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);
const FAST_DAYS = Number(arg("fast-days", "12"));

const OUT_DIR = join(root, ".tmp-export");
mkdirSync(OUT_DIR, { recursive: true });
const PRICING_CACHE_FILE = join(OUT_DIR, "cj-pricing-cache.json");
const CACHE_FILE = join(OUT_DIR, "cj-international-cache.json");
const REPORT_FILE = join(OUT_DIR, "cj-international-shipping-report.json");
const CSV_FILE = join(OUT_DIR, "cj-international-shipping-report.csv");
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

function loadJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

const pricingCache = loadJson(PRICING_CACHE_FILE, { products: {} });
const cache = loadJson(CACHE_FILE, {
  products: pricingCache.products ?? {},
  freight: {},
});
cache.products = { ...(pricingCache.products ?? {}), ...(cache.products ?? {}) };
cache.freight = cache.freight ?? {};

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
      lastError = new Error(
        `CJ ${path} -> ${json?.code ?? res.status} ${json?.message ?? ""}`.trim(),
      );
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
  const nums =
    String(aging ?? "")
      .match(/\d+/g)
      ?.map(Number) ?? [];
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
    .filter(
      (row) => row.service && row.priceCents !== null && row.priceCents >= 0 && !row.hasError,
    );
}

function quoteSummary(rows) {
  const valid = normalizeFreight(rows);
  const byPrice = [...valid].sort((a, b) => a.priceCents - b.priceCents || a.maxDays - b.maxDays);
  const bySpeed = [...valid].sort((a, b) => a.maxDays - b.maxDays || a.priceCents - b.priceCents);
  const fast = byPrice.filter((row) => row.maxDays <= FAST_DAYS);
  return {
    quoteCount: valid.length,
    cheapest: byPrice[0] ?? null,
    fastest: bySpeed[0] ?? null,
    recommended: fast[0] ?? byPrice[0] ?? null,
    slowFallback: fast.length === 0 && valid.length > 0,
  };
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

function stockByOrigin(entries) {
  const result = {};
  for (const entry of entries ?? []) {
    const country = String(entry?.countryCode ?? "").toUpperCase();
    if (!country) continue;
    result[country] = (result[country] ?? 0) + inventoryUnits(entry);
  }
  return result;
}

function chooseCandidate(variants, destination) {
  const stocked = variants.filter((row) => row.totalStock > 0);
  if (!stocked.length) return null;
  const preferred = [
    destination,
    "CN", // factory/China stock is usually the only viable cross-border origin
    "US",
    "CA",
    "GB",
    "AU",
    "NZ",
  ];
  const origins = [...new Set(stocked.flatMap((row) => Object.keys(row.stockByOrigin)))];
  for (const origin of [...preferred, ...origins]) {
    const candidates = stocked.filter((row) => (row.stockByOrigin[origin] ?? 0) > 0);
    if (!candidates.length) continue;
    candidates.sort(
      (a, b) =>
        (b.stockByOrigin[origin] ?? 0) - (a.stockByOrigin[origin] ?? 0) ||
        b.totalStock - a.totalStock ||
        (a.costCents ?? 999999) - (b.costCents ?? 999999),
    );
    return { ...candidates[0], origin };
  }
  return null;
}

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function main() {
  const { data: products, error: productError } = await sb
    .from("store_products")
    .select("id,slug,name,cj_pid")
    .eq("status", "active")
    .order("slug")
    .limit(1000);
  if (productError) throw new Error(productError.message);
  const { data: dbVariants, error: variantError } = await sb
    .from("store_variants")
    .select("id,product_id,cj_vid,label,price_cents,cost_cents,stock")
    .in(
      "product_id",
      (products ?? []).map((p) => p.id),
    )
    .limit(3000);
  if (variantError) throw new Error(variantError.message);

  const variantsByProduct = new Map();
  for (const row of dbVariants ?? []) {
    if (!variantsByProduct.has(row.product_id)) variantsByProduct.set(row.product_id, []);
    variantsByProduct.get(row.product_id).push(row);
  }

  let selected = (products ?? []).filter((product) =>
    (variantsByProduct.get(product.id) ?? []).some((v) => (v.stock ?? 1) > 0),
  );
  if (ONLY_SLUGS.length) selected = selected.filter((p) => ONLY_SLUGS.includes(p.slug));
  selected = selected.slice(OFFSET, LIMIT ? OFFSET + LIMIT : undefined);

  const rows = [];
  const errors = [];
  console.log(`Auditing ${selected.length} stocked products for ${DESTINATIONS.join(", ")}`);

  for (const [index, product] of selected.entries()) {
    const dbRows = variantsByProduct.get(product.id) ?? [];
    try {
      const apiData = await getProductApiData(String(product.cj_pid));
      const inventoryByVid = new Map(
        (apiData.inventory?.variantInventories ?? []).map((v) => [
          String(v.vid),
          v.inventory ?? [],
        ]),
      );
      const productInventory = apiData.inventory?.inventories ?? [];
      const variants = dbRows.map((row) => {
        const entries = inventoryByVid.get(String(row.cj_vid)) ?? productInventory;
        const byOrigin = stockByOrigin(entries);
        return {
          ...row,
          stockByOrigin: byOrigin,
          totalStock: Object.values(byOrigin).reduce((n, x) => n + x, 0),
        };
      });
      const productStock = variants.reduce((acc, row) => {
        for (const [origin, units] of Object.entries(row.stockByOrigin)) {
          acc[origin] = (acc[origin] ?? 0) + units;
        }
        return acc;
      }, {});

      for (const destination of DESTINATIONS) {
        const candidate = chooseCandidate(variants, destination);
        if (!candidate) {
          rows.push({
            slug: product.slug,
            productName: product.name,
            destination,
            status: "no_stock",
            productStock,
          });
          continue;
        }
        try {
          const freight = await getFreight(String(candidate.cj_vid), candidate.origin, destination);
          const summary = quoteSummary(freight.rows);
          rows.push({
            slug: product.slug,
            productName: product.name,
            destination,
            status: summary.recommended ? "shippable" : "no_freight_quote",
            origin: candidate.origin,
            representativeVid: candidate.cj_vid,
            representativeVariant: candidate.label,
            representativeCostCents: candidate.cost_cents,
            originStock: candidate.stockByOrigin[candidate.origin] ?? 0,
            totalStock: candidate.totalStock,
            productStock,
            quoteCount: summary.quoteCount,
            cheapest: summary.cheapest,
            fastest: summary.fastest,
            recommended: summary.recommended,
            slowFallback: summary.slowFallback,
          });
        } catch (error) {
          rows.push({
            slug: product.slug,
            productName: product.name,
            destination,
            status: "freight_error",
            origin: candidate.origin,
            representativeVid: candidate.cj_vid,
            representativeVariant: candidate.label,
            originStock: candidate.stockByOrigin[candidate.origin] ?? 0,
            totalStock: candidate.totalStock,
            productStock,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      console.log(`${index + 1}/${selected.length} ${product.slug}`);
    } catch (error) {
      errors.push(`${product.slug}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const report = {
    generatedAt: nowIso(),
    destinations: DESTINATIONS,
    fastDays: FAST_DAYS,
    productsAudited: selected.length,
    rows,
    errors,
    summary: Object.fromEntries(
      DESTINATIONS.map((destination) => {
        const destRows = rows.filter((row) => row.destination === destination);
        return [
          destination,
          {
            products: destRows.length,
            shippable: destRows.filter((row) => row.status === "shippable").length,
            noFreightQuote: destRows.filter((row) => row.status === "no_freight_quote").length,
            freightErrors: destRows.filter((row) => row.status === "freight_error").length,
            noStock: destRows.filter((row) => row.status === "no_stock").length,
          },
        ];
      }),
    ),
  };
  writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2));

  const csvRows = [
    [
      "slug",
      "destination",
      "status",
      "origin",
      "origin_stock",
      "total_variant_stock",
      "representative_variant",
      "cheapest_usd",
      "cheapest_service",
      "cheapest_eta",
      "recommended_usd",
      "recommended_service",
      "recommended_eta",
      "fastest_usd",
      "fastest_service",
      "fastest_eta",
      "slow_fallback",
      "quote_count",
      "stock_by_origin",
      "error",
    ],
    ...rows.map((row) => [
      row.slug,
      row.destination,
      row.status,
      row.origin ?? "",
      row.originStock ?? "",
      row.totalStock ?? "",
      row.representativeVariant ?? "",
      row.cheapest ? (row.cheapest.priceCents / 100).toFixed(2) : "",
      row.cheapest?.service ?? "",
      row.cheapest?.aging ?? "",
      row.recommended ? (row.recommended.priceCents / 100).toFixed(2) : "",
      row.recommended?.service ?? "",
      row.recommended?.aging ?? "",
      row.fastest ? (row.fastest.priceCents / 100).toFixed(2) : "",
      row.fastest?.service ?? "",
      row.fastest?.aging ?? "",
      row.slowFallback ? "yes" : "no",
      row.quoteCount ?? "",
      Object.entries(row.productStock ?? {})
        .map(([k, v]) => `${k}:${v}`)
        .join(" | "),
      row.error ?? "",
    ]),
  ];
  writeFileSync(CSV_FILE, csvRows.map((row) => row.map(csvEscape).join(",")).join("\n"));
  console.log(JSON.stringify(report.summary, null, 2));
  console.log(`Wrote ${REPORT_FILE} and ${CSV_FILE}`);
  if (errors.length) console.error(`Product-level errors: ${errors.length}`);
}

await main();
