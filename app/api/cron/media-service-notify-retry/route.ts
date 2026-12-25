import { NextResponse } from "next/server";
import { retryFailedMediaServiceNotifications } from "@/lib/mediaServiceNotify";
import { resolveMediaServiceStore } from "@/lib/mediaServiceStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = req.headers.get("authorization") || "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const header = req.headers.get("x-cron-secret")?.trim() || "";
  return bearer === secret || header === secret;
}

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: "CRON_SECRET missing" }, { status: 503, headers: NO_STORE });
  }
  if (!authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  const store = resolveMediaServiceStore();
  if (!store) {
    return NextResponse.json({ error: "store_unavailable" }, { status: 503, headers: NO_STORE });
  }
  const result = await retryFailedMediaServiceNotifications(store);
  return NextResponse.json({ ok: true, ...result }, { headers: NO_STORE });
}
