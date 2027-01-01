import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createStoreServiceClient } from "@/lib/store/db";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

const EVENTS = [
  "view_item",
  "add_to_cart",
  "buy_now",
  "begin_checkout",
  "payment_start",
  "coupon_apply",
  "exit_popup_show",
  "exit_popup_apply",
  "purchase",
] as const;

const bodySchema = z.object({
  event: z.enum(EVENTS),
  productSlug: z.string().max(200).optional(),
  productId: z.string().max(80).optional(),
  variantId: z.string().max(80).optional(),
  valueCents: z.number().int().min(0).max(100_000_000).optional(),
  quantity: z.number().int().min(1).max(999).optional(),
  couponCode: z.string().max(40).optional(),
  sessionId: z.string().max(100).optional(),
  path: z.string().max(300).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

type EventRow = {
  event: (typeof EVENTS)[number];
  product_slug?: string;
  product_id?: string;
  variant_id?: string;
  value_cents?: number;
  quantity?: number;
  coupon_code?: string;
  session_id?: string;
  path?: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

let funnelTableState: "unknown" | "available" | "missing" = "unknown";

function isMissingTable(error: { message?: string } | null): boolean {
  return Boolean(error?.message?.includes("Could not find the table"));
}

async function writeEvent(row: EventRow): Promise<boolean> {
  const db = createStoreServiceClient();

  if (funnelTableState !== "missing") {
    const { error } = await db.from("store_funnel_events").insert(row);
    if (!error) {
      funnelTableState = "available";
      return true;
    }
    if (isMissingTable(error)) {
      funnelTableState = "missing";
    } else {
      console.error("store_funnel_events insert failed", error);
    }
  }

  // Fallback for production databases where migration 0041 has not been
  // applied yet. Keys are timestamped so the rows can be exported/aggregated
  // later without changing the public API or losing launch analytics.
  const key = `funnel-event:${Date.now()}:${randomUUID()}`;
  const { error } = await db.from("store_kv").insert({ key, value: row });
  if (error) {
    console.error("store funnel fallback insert failed", error);
    return false;
  }
  return true;
}

/** POST /api/store/events — privacy-light first-party funnel event capture. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event." }, { status: 400 });
  }

  const data = parsed.data;
  const metadata = data.metadata ?? {};
  if (JSON.stringify(metadata).length > 4000) {
    return NextResponse.json({ error: "Event metadata too large." }, { status: 400 });
  }

  const ok = await writeEvent({
    event: data.event,
    product_slug: data.productSlug,
    product_id: data.productId,
    variant_id: data.variantId,
    value_cents: data.valueCents,
    quantity: data.quantity,
    coupon_code: data.couponCode,
    session_id: data.sessionId,
    path: data.path?.slice(0, 300),
    metadata,
    created_at: new Date().toISOString(),
  });

  return NextResponse.json({ ok }, { status: ok ? 200 : 500 });
}
