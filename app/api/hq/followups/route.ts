import { NextRequest, NextResponse } from "next/server";
import { assertHqAdminFromBearer, extractBearerToken } from "@/lib/hqAdminAuth";
import { LEAD_KIND_TABLE, parseFollowupBody } from "@/lib/leadFollowups";
import { LEAD_KINDS, type LeadKind } from "@/lib/leadSla";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonError(status: number, error: string, error_code: string) {
  return NextResponse.json({ success: false, error, error_code }, { status, headers: NO_STORE });
}

/** GET /api/hq/followups?lead_kind=listing_offer&lead_id=<uuid> — follow-up history of one lead (HQ admins only). */
export async function GET(req: NextRequest) {
  const auth = await assertHqAdminFromBearer(extractBearerToken(req));
  if (!auth.ok) return jsonError(auth.status, auth.error, auth.status === 403 ? "forbidden" : "auth_required");
  const params = new URL(req.url).searchParams;
  const kind = params.get("lead_kind") ?? "";
  const id = params.get("lead_id") ?? "";
  if (!(LEAD_KINDS as readonly string[]).includes(kind) || !UUID_RE.test(id)) {
    return jsonError(400, "Parametri invalizi.", "validation_error");
  }
  const { data, error } = await auth.supabase
    .from("lead_followups")
    .select("id, event_type, channel, outcome, note, actor, created_at")
    .eq("lead_kind", kind)
    .eq("lead_id", id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return jsonError(500, "Nu am putut citi istoricul.", "read_failed");
  return NextResponse.json({ success: true, followups: data ?? [] }, { headers: NO_STORE });
}

/** POST /api/hq/followups — record contacted / outcome / note. Actor is the admin's email, never client-supplied. */
export async function POST(req: NextRequest) {
  const auth = await assertHqAdminFromBearer(extractBearerToken(req));
  if (!auth.ok) return jsonError(auth.status, auth.error, auth.status === 403 ? "forbidden" : "auth_required");
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, "Body JSON invalid.", "validation_error");
  }
  const parsed = parseFollowupBody(body);
  if (!parsed.ok) return jsonError(parsed.status, parsed.error, parsed.error_code);

  const table = LEAD_KIND_TABLE[parsed.data.lead_kind as LeadKind];
  const { data: lead, error: leadError } = await auth.supabase
    .from(table)
    .select("id")
    .eq("id", parsed.data.lead_id)
    .maybeSingle();
  if (leadError) return jsonError(500, "Nu am putut verifica lead-ul.", "read_failed");
  if (!lead?.id) return jsonError(404, "Lead negăsit.", "not_found");

  const { data, error } = await auth.supabase
    .from("lead_followups")
    .insert({ ...parsed.data, actor: auth.userEmail })
    .select("id, created_at")
    .single();
  if (error) return jsonError(500, "Nu am putut salva.", "persist_failed");
  return NextResponse.json({ success: true, id: data.id, created_at: data.created_at }, { status: 201, headers: NO_STORE });
}
