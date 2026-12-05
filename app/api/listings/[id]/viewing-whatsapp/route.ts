import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  isListingInquiryId,
  isPublicInquirableListing,
  isSameOriginMutationRequest,
  publicInquiryErrorMessage,
  type InquiryLocale,
} from "@/lib/listingInquiry";
import {
  isVisitSessionId,
  listingTrafficWriteAllowed,
  parseListingPath,
  takeListingTrafficRateLimit,
} from "@/lib/listingTraffic";
import { isImportedRealEstatePartnerListing, redactPublicText } from "@/lib/publicListingPayload";
import {
  prepareViewingWhatsApp,
  type ViewingClickInsert,
  type ViewingInquiryInsert,
} from "@/lib/viewingWhatsAppHandle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4_096;
const rateStore = new Map<string, { count: number; resetAt: number }>();

function jsonError(status: number, errorCode: string, locale: InquiryLocale) {
  return NextResponse.json(
    {
      success: false,
      error: publicInquiryErrorMessage(
        errorCode === "rate_limited" || errorCode === "validation_error" || errorCode === "origin_rejected" || errorCode === "listing_unavailable"
          ? errorCode
          : "persist_failed",
        locale,
      ),
      error_code: errorCode === "rate_limited" || errorCode === "validation_error" || errorCode === "origin_rejected" || errorCode === "listing_unavailable"
        ? errorCode
        : "persist_failed",
    },
    { status, headers: NO_STORE_HEADERS },
  );
}

function createServiceClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function warnCode(event: string, code: string | null | undefined) {
  console.warn(`[viewing-whatsapp] ${event}`, { code: code ?? null });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id: listingId } = await context.params;
  let locale: InquiryLocale = "ro";

  if (!isSameOriginMutationRequest(req.headers)) {
    return jsonError(403, "origin_rejected", locale);
  }
  if (!isListingInquiryId(listingId)) {
    return jsonError(400, "validation_error", locale);
  }

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonError(413, "validation_error", locale);
  }

  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return jsonError(413, "validation_error", locale);
    raw = text ? JSON.parse(text) : null;
  } catch {
    return jsonError(400, "validation_error", locale);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return jsonError(400, "validation_error", locale);
  }

  const body = raw as Record<string, unknown>;
  locale = body.locale === "en" ? "en" : "ro";
  if (!isVisitSessionId(body.session_id)) {
    return jsonError(400, "validation_error", locale);
  }
  const parsedPath = parseListingPath(body.path);
  if (!parsedPath || parsedPath.listingId !== listingId) {
    return jsonError(400, "validation_error", locale);
  }

  const now = Date.now();
  if (
    !takeListingTrafficRateLimit(rateStore, `session:${body.session_id}`, now) ||
    !takeListingTrafficRateLimit(rateStore, `listing:${listingId}`, now)
  ) {
    return jsonError(429, "rate_limited", locale);
  }

  if (
    !listingTrafficWriteAllowed({
      vercelEnv: process.env.VERCEL_ENV,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    })
  ) {
    return jsonError(503, "persist_failed", locale);
  }

  const admin = createServiceClient();
  if (!admin) return jsonError(503, "persist_failed", locale);

  const { data: listing, error: listingError } = await admin
    .from("listings")
    .select("id, user_id, title, category, details, images, status, is_seed, expires_at, listing_kind, availability_status")
    .eq("id", listingId)
    .maybeSingle();

  if (listingError) {
    warnCode("listing lookup failed", listingError.code);
    return jsonError(503, "persist_failed", locale);
  }
  if (!listing) return jsonError(404, "listing_unavailable", locale);

  const redacted = redactPublicText(typeof listing.title === "string" ? listing.title : "");
  const result = await prepareViewingWhatsApp({
    listingId,
    locale,
    sessionId: body.session_id,
    path: parsedPath.path,
    utm: body.utm,
    attributionFirst: body.attribution_first,
    attributionLast: body.attribution_last,
    heardFrom: body.heard_from,
    gate: {
      partner: isImportedRealEstatePartnerListing(listing),
      inquirable: isPublicInquirableListing(listing),
      title: typeof redacted === "string" ? redacted : "",
    },
    writeAllowed: true,
    findRecentRef: async (sessionId, id, sinceIso) => {
      const { data, error } = await admin
        .from("listing_inquiries")
        .select("ref_code")
        .eq("listing_id", id)
        .eq("inquiry_kind", "viewing")
        .eq("inquiry_channel", "whatsapp")
        .gte("created_at", sinceIso)
        .filter("utm->>session_id", "eq", sessionId)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) {
        warnCode("recent lookup failed", error.code);
        return { ref: null, unavailable: true };
      }
      const ref = data?.[0]?.ref_code;
      return { ref: typeof ref === "string" ? ref : null, unavailable: false };
    },
    insertInquiry: async (row: ViewingInquiryInsert) => {
      const { data, error } = await admin
        .from("listing_inquiries")
        .insert(row)
        .select("id, ref_code")
        .single();
      if (error || !data?.id || typeof data.ref_code !== "string") {
        warnCode("insert failed", error?.code);
        return { ok: false as const, code: error?.code ?? null };
      }
      const skipped = await admin
        .from("listing_inquiries")
        .update({ notification_status: "skipped_disabled" })
        .eq("id", data.id)
        .eq("notification_status", "pending");
      if (skipped.error) warnCode("notification skip failed", skipped.error.code);
      return { ok: true as const, ref: data.ref_code };
    },
    hasRecentClick: async (sessionId, path, sinceIso) => {
      const { data, error } = await admin
        .from("listing_traffic_events")
        .select("id")
        .eq("session_id", sessionId)
        .eq("path", path)
        .eq("event_type", "viewing_whatsapp_click")
        .is("conversion", null)
        .gte("created_at", sinceIso)
        .limit(1);
      if (error) {
        warnCode("click lookup failed", error.code);
        return false;
      }
      return Array.isArray(data) && data.length > 0;
    },
    insertClick: async (row: ViewingClickInsert) => {
      const { error } = await admin.from("listing_traffic_events").insert(row);
      if (error) {
        warnCode("click insert failed", error.code);
        return { ok: false };
      }
      return { ok: true };
    },
  });

  if (!result.ok) return jsonError(result.status, result.error_code, locale);

  return NextResponse.json(
    { success: true, ref: result.ref, href: result.href },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
