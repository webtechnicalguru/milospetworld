import { requireAdminArea } from "@/lib/admin/auth";
import { createDbClient } from "@/lib/db/client";
import { getPermissions } from "@/lib/admin/permissions";
import { PageHeader, DataTable, Td, AdminSection } from "@/components/admin/page-header";
import { createStoreServiceClient } from "@/lib/store/db";
import { formatPrice } from "@/lib/store/format";

export const dynamic = "force-dynamic";

type ClickRow = {
  id: string;
  offer_id: string | null;
  product_id: string | null;
  merchant_id: string | null;
  market_id: string | null;
  source_page: string | null;
  campaign: string | null;
  clicked_at: string;
};

type StoreFunnelRow = {
  event: string;
  product_slug: string | null;
  value_cents: number | null;
  session_id: string | null;
  created_at: string;
};

async function loadStoreFunnelRows(): Promise<StoreFunnelRow[]> {
  const storeDb = createStoreServiceClient();
  const rows: StoreFunnelRow[] = [];

  const proper = await storeDb
    .from("store_funnel_events")
    .select("event,product_slug,value_cents,session_id,created_at")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (!proper.error) {
    rows.push(...((proper.data ?? []) as StoreFunnelRow[]));
  }

  const fallback = await storeDb
    .from("store_kv")
    .select("key,value")
    .like("key", "funnel-event:%")
    .order("key", { ascending: false })
    .limit(5000);
  for (const row of fallback.data ?? []) {
    const value = row.value as Partial<StoreFunnelRow> & {
      product_slug?: string;
      created_at?: string;
    };
    if (!value?.event || !value.created_at) continue;
    rows.push({
      event: value.event,
      product_slug: value.product_slug ?? null,
      value_cents: value.value_cents ?? null,
      session_id: value.session_id ?? null,
      created_at: value.created_at,
    });
  }

  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

function inLast(days: number) {
  return new Date(Date.now() - days * 86400_000).toISOString();
}

export default async function AdminAnalyticsPage() {
  await requireAdminArea("/admin/analytics");
  const db = await createDbClient();
  if (!db) {
    return <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Supabase is not configured.</p>;
  }
  const perms = await getPermissions(db);
  if (!perms.has("analytics.read")) {
    return (
      <div>
        <PageHeader title="Analytics" />
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          You do not have analytics.read permission.
        </p>
      </div>
    );
  }

  const [clicksRes, conversionsRes, batchesRes, eventsRes] = await Promise.all([
    db.from("affiliate_click_events").select("id", { count: "exact", head: true }),
    db.from("affiliate_conversion_events").select("id", { count: "exact", head: true }),
    db.from("affiliate_import_batches").select("id, filename, row_count, imported_at").order("imported_at", { ascending: false }).limit(10),
    db.from("affiliate_click_events")
      .select("id,offer_id,product_id,merchant_id,market_id,source_page,campaign,clicked_at")
      .order("clicked_at", { ascending: false })
      .limit(5000),
  ]);

  const events = (eventsRes.data ?? []) as ClickRow[];
  const totalClicks = clicksRes.count ?? events.length;
  const conversions = conversionsRes.count ?? 0;

  const storeDb = createStoreServiceClient();
  const [funnelRows, storeOrdersRes, abandonedCartsRes] = await Promise.all([
    loadStoreFunnelRows(),
    storeDb
      .from("store_orders")
      .select("status,total_cents,created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    storeDb
      .from("store_abandoned_carts")
      .select("subtotal_cents,recovered_at,created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  // Lookup tables for readable labels.
  const productIds = [...new Set(events.map((e) => e.product_id).filter(Boolean))] as string[];
  const merchantIds = [...new Set(events.map((e) => e.merchant_id).filter(Boolean))] as string[];
  const marketIds = [...new Set(events.map((e) => e.market_id).filter(Boolean))] as string[];
  const [productsRes, merchantsRes, marketsRes] = await Promise.all([
    productIds.length ? db.from("products").select("id,name").in("id", productIds) : Promise.resolve({ data: [] }),
    merchantIds.length ? db.from("merchants").select("id,name").in("id", merchantIds) : Promise.resolve({ data: [] }),
    marketIds.length ? db.from("markets").select("id,code").in("id", marketIds) : Promise.resolve({ data: [] }),
  ]);
  const productName = Object.fromEntries(((productsRes.data ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]));
  const merchantName = Object.fromEntries(((merchantsRes.data ?? []) as { id: string; name: string }[]).map((m) => [m.id, m.name]));
  const marketCode = Object.fromEntries(((marketsRes.data ?? []) as { id: string; code: string }[]).map((m) => [m.id, m.code]));

  const today = inLast(1);
  const week = inLast(7);
  const month = inLast(30);
  const countSince = (iso: string) => events.filter((e) => e.clicked_at >= iso).length;

  const funnelCount = (event: string, since?: string) =>
    funnelRows.filter((e) => e.event === event && (!since || e.created_at >= since)).length;
  const funnelTopProducts = (limit = 6) => {
    const counts = new Map<string, { views: number; carts: number; checkouts: number }>();
    for (const row of funnelRows) {
      if (!row.product_slug) continue;
      const entry = counts.get(row.product_slug) ?? { views: 0, carts: 0, checkouts: 0 };
      if (row.event === "view_item") entry.views += 1;
      if (row.event === "add_to_cart") entry.carts += 1;
      if (row.event === "begin_checkout") entry.checkouts += 1;
      counts.set(row.product_slug, entry);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1].views + b[1].carts + b[1].checkouts - (a[1].views + a[1].carts + a[1].checkouts))
      .slice(0, limit);
  };

  const monthIso = inLast(30);
  const storeOrders = (storeOrdersRes.data ?? []) as {
    status: string;
    total_cents: number | null;
    created_at: string;
  }[];
  const orders30 = storeOrders.filter((o) => o.created_at >= monthIso);
  const paidStatuses = new Set(["paid", "processing", "shipped", "delivered"]);
  const paidOrders30 = orders30.filter((o) => paidStatuses.has(o.status));
  const pendingOrders30 = orders30.filter((o) => o.status === "pending_payment");
  const revenue30 = paidOrders30.reduce((n, o) => n + (o.total_cents ?? 0), 0);
  const abandonedCarts30 = ((abandonedCartsRes.data ?? []) as {
    recovered_at: string | null;
    created_at: string;
  }[]).filter((c) => c.created_at >= monthIso);
  const unrecoveredCarts30 = abandonedCarts30.filter((c) => !c.recovered_at);

  function topBy(key: (e: ClickRow) => string | null, limit = 8) {
    const m = new Map<string, number>();
    for (const e of events) {
      const k = key(e);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  }

  // Daily trend for last 14 days.
  const days: { label: string; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000);
    const iso = d.toISOString().slice(0, 10);
    days.push({
      label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      count: events.filter((e) => e.clicked_at.slice(0, 10) === iso).length,
    });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.count));
  const weekIso = inLast(7);
  const productViews7 = funnelCount("view_item", weekIso);
  const addToCarts7 = funnelCount("add_to_cart", weekIso);
  const checkoutStarts7 = funnelCount("begin_checkout", weekIso);
  const paymentStarts7 = funnelCount("payment_start", weekIso);
  const purchases7 = funnelCount("purchase", weekIso);

  const stat = (label: string, value: string) => (
    <div className="rounded-xl border border-border bg-white p-4 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-wide text-charcoal/50">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold text-charcoal">{value}</p>
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Affiliate Analytics"
        description="First-party outbound click tracking. No revenue, commission or conversion figures are shown unless backed by real affiliate network data."
        breadcrumbs={[{ label: "Insights" }]}
      />

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stat("Total clicks", totalClicks.toLocaleString())}
        {stat("Today", countSince(today).toLocaleString())}
        {stat("Last 7 days", countSince(week).toLocaleString())}
        {stat("Last 30 days", countSince(month).toLocaleString())}
        {stat("Conversion events", conversions.toLocaleString())}
        {stat("Click → conv.", clicksRes.count ? `${((conversions / (clicksRes.count || 1)) * 100).toFixed(2)}%` : "—")}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <AdminSection title="Top products" description="Most-clicked products (recorded events only).">
          <DataTable head={["Product", "Clicks"]} empty="No click events recorded yet.">
            {topBy((e) => (e.product_id ? productName[e.product_id] ?? e.product_id : null)).map(([k, n]) => (
              <tr key={k}><Td>{k}</Td><Td>{n}</Td></tr>
            ))}
          </DataTable>
        </AdminSection>

        <AdminSection title="Top merchants" description="Clicks by merchant.">
          <DataTable head={["Merchant", "Clicks"]} empty="No click events recorded yet.">
            {topBy((e) => (e.merchant_id ? merchantName[e.merchant_id] ?? e.merchant_id : null)).map(([k, n]) => (
              <tr key={k}><Td>{k}</Td><Td>{n}</Td></tr>
            ))}
          </DataTable>
        </AdminSection>

        <AdminSection title="Top source pages" description="Which pages drive outbound clicks.">
          <DataTable head={["Page", "Clicks"]} empty="No click events recorded yet.">
            {topBy((e) => e.source_page).map(([k, n]) => (
              <tr key={k}><Td className="font-mono text-xs">{k}</Td><Td>{n}</Td></tr>
            ))}
          </DataTable>
        </AdminSection>

        <AdminSection title="Markets & placements" description="Clicks by market and CTA placement.">
          <DataTable head={["Dimension", "Value", "Clicks"]} empty="No click events recorded yet.">
            {topBy((e) => (e.market_id ? marketCode[e.market_id] ?? e.market_id : null), 5).map(([k, n]) => (
              <tr key={`m-${k}`}><Td>Market</Td><Td className="font-mono text-xs">{k}</Td><Td>{n}</Td></tr>
            ))}
            {topBy((e) => e.campaign, 5).map(([k, n]) => (
              <tr key={`c-${k}`}><Td>CTA</Td><Td className="font-mono text-xs">{k}</Td><Td>{n}</Td></tr>
            ))}
          </DataTable>
        </AdminSection>
      </div>

      <div className="mt-6">
        <AdminSection title="Click trend — last 14 days" description="Daily outbound click counts.">
          {events.length === 0 ? (
            <p className="text-sm text-charcoal/60">No click events recorded yet. Outbound CTAs route through /go/&lt;offer&gt; and log here automatically once affiliate URLs are configured.</p>
          ) : (
            <div className="flex h-40 items-end gap-1.5">
              {days.map((d) => (
                <div key={d.label} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-primary/80"
                    style={{ height: `${Math.max(2, (d.count / maxDay) * 100)}%` }}
                    title={`${d.label}: ${d.count}`}
                  />
                  <span className="text-[10px] text-charcoal/50">{d.label}</span>
                </div>
              ))}
            </div>
          )}
        </AdminSection>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <AdminSection
          title="Store checkout funnel — last 7 days"
          description="First-party behavioral events. Counts begin only after the funnel-tracking release; they are not backfilled."
        >
          <div className="grid gap-3 sm:grid-cols-5">
            {stat("Product views", productViews7.toLocaleString())}
            {stat("Add to cart", addToCarts7.toLocaleString())}
            {stat("Checkout starts", checkoutStarts7.toLocaleString())}
            {stat("Payment starts", paymentStarts7.toLocaleString())}
            {stat("Purchases", purchases7.toLocaleString())}
          </div>
          <div className="mt-4 grid gap-2 text-sm text-charcoal/70 sm:grid-cols-3">
            <p>
              View → checkout: <strong>{productViews7 ? `${((checkoutStarts7 / productViews7) * 100).toFixed(1)}%` : "—"}</strong>
            </p>
            <p>
              Checkout → payment: <strong>{checkoutStarts7 ? `${((paymentStarts7 / checkoutStarts7) * 100).toFixed(1)}%` : "—"}</strong>
            </p>
            <p>
              Payment → purchase: <strong>{paymentStarts7 ? `${((purchases7 / paymentStarts7) * 100).toFixed(1)}%` : "—"}</strong>
            </p>
          </div>
        </AdminSection>

        <AdminSection
          title="Store operations — last 30 days"
          description="Operational carts and orders captured in Supabase, independent of ad-platform attribution."
        >
          <DataTable head={["Metric", "Value"]} empty="No store activity yet.">
            <tr><Td>Checkout-intent carts captured</Td><Td>{abandonedCarts30.length.toLocaleString()}</Td></tr>
            <tr><Td>Unrecovered abandoned carts</Td><Td>{unrecoveredCarts30.length.toLocaleString()}</Td></tr>
            <tr><Td>Pending-payment orders</Td><Td>{pendingOrders30.length.toLocaleString()}</Td></tr>
            <tr><Td>Paid / fulfilled orders</Td><Td>{paidOrders30.length.toLocaleString()}</Td></tr>
            <tr><Td>Paid revenue</Td><Td>{formatPrice(revenue30)}</Td></tr>
          </DataTable>
        </AdminSection>
      </div>

      <div className="mt-6">
        <AdminSection title="Store funnel products" description="Product-level views, cart adds, and checkout starts from first-party events.">
          <DataTable head={["Product slug", "Views", "Cart adds", "Checkout starts"]} empty="No store funnel events recorded yet.">
            {funnelTopProducts().map(([slug, counts]) => (
              <tr key={slug}>
                <Td className="font-mono text-xs">{slug}</Td>
                <Td>{counts.views.toLocaleString()}</Td>
                <Td>{counts.carts.toLocaleString()}</Td>
                <Td>{counts.checkouts.toLocaleString()}</Td>
              </tr>
            ))}
          </DataTable>
        </AdminSection>
      </div>

      <div className="mt-6">
        <AdminSection title="Recent import batches" description="Affiliate conversion import history.">
          <DataTable head={["Batch", "File", "Rows", "Imported"]} empty="No import batches.">
            {(batchesRes.data ?? []).map((b) => (
              <tr key={b.id}>
                <Td className="font-mono text-xs">{b.id.slice(0, 8)}…</Td>
                <Td className="max-w-48 truncate text-xs">{b.filename ?? "—"}</Td>
                <Td>{b.row_count.toLocaleString()}</Td>
                <Td className="text-xs">{new Date(b.imported_at).toLocaleString()}</Td>
              </tr>
            ))}
          </DataTable>
        </AdminSection>
      </div>
    </div>
  );
}
