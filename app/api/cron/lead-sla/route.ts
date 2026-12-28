import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseProjectUrl } from "@/lib/supabase/config";
import { ensureCorrelationId, logError } from "@/lib/observability";
import { runLeadSlaCheck } from "@/lib/leadSla";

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

/**
 * Lead SLA check (G03). Vercel Cron calls GET with `Authorization: Bearer $CRON_SECRET`.
 * Records one lead_followups row (event_type sla_alert) per overdue lead.
 * Never emails or messages anyone. Claimed rows stay.
 * `?dry=1` is read-only: lists what would be recorded, claims nothing.
 * Response carries ids and counts only (no phone, email, or message text).
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: "CRON_SECRET missing" }, { status: 503, headers: NO_STORE });
  }
  if (!authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const url = getSupabaseProjectUrl();
  if (!serviceKey || !url) {
    return NextResponse.json({ error: "supabase config missing" }, { status: 503, headers: NO_STORE });
  }
  const correlationId = ensureCorrelationId(req.headers);
  const dryRun = new URL(req.url).searchParams.get("dry") === "1";
  try {
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await runLeadSlaCheck({ admin, dryRun, correlationId });
    const status = result.error ? 500 : 200;
    return NextResponse.json({ ok: !result.error, ...result }, { status, headers: NO_STORE });
  } catch {
    logError({ component: "lead_sla", operation: "run", result: "error", correlation_id: correlationId, error_code: "run_threw" });
    return NextResponse.json({ error: "run_failed" }, { status: 500, headers: NO_STORE });
  }
}
