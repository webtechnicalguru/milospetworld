import { NextRequest, NextResponse } from "next/server";
import { syncCjInventory } from "@/lib/store/inventory-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const result = await syncCjInventory();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
