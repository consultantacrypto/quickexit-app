import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseProjectUrl } from "@/lib/supabase/config";
import {
  LISTING_INQUIRY_CONSENT_VERSION,
  NO_STORE_HEADERS,
  buildInquiryInsertRow,
  checkAnonymousInquiryRateLimit,
  checkInquiryRateLimit,
  getClientIp,
  isPostgresUniqueViolation,
  isPublicInquirableListing,
  isSafePublicInquiryError,
  isSameOriginMutationRequest,
  mapInquiryWriteError,
  publicInquiryErrorMessage,
  resolveInquiryActor,
  validateListingInquiryBody,
  type InquiryLocale,
} from "@/lib/listingInquiry";
import { redactPublicText } from "@/lib/publicListingPayload";
import { notifyOwnerOfViewingLead } from "@/lib/notifyOwnerLead";
import {
  VIEWING_APPROVAL_PENDING,
  parseViewingScheduleFields,
  slotForPreferredDate,
} from "@/lib/viewingSchedule";
import { VIEWING_REF_ATTEMPTS, generateViewingRefCode, isViewingRefCode } from "@/lib/viewingWhatsApp";

export const runtime = "nodejs";

/**
 * Schedule-viewing form. Does not replace POST /inquiry or /viewing-whatsapp.
 * Inserts inquiry_kind=viewing, inquiry_channel=form, approval_status=pending_dani.
 * Does not email the seller or any agency. Owner alert is off unless
 * QUICKEXIT_ENABLE_LEAD_ALERT=1, and that alert never receives the phone.
 */

function jsonError(status: number, errorCode: string, locale: InquiryLocale) {
  const safeCode = isSafePublicInquiryError(errorCode) ? errorCode : "server_error";
  return NextResponse.json(
    {
      success: false,
      error: publicInquiryErrorMessage(safeCode, locale, "viewing"),
      error_code: safeCode,
    },
    { status, headers: NO_STORE_HEADERS },
  );
}

function publicListingTitle(title: unknown): string {
  const redacted = redactPublicText(typeof title === "string" ? title : "");
  if (typeof redacted !== "string") return "Anunț QuickExit";
  const trimmed = redacted.trim();
  return trimmed || "Anunț QuickExit";
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function createUserClient(bearer: string) {
  return createClient(getSupabaseProjectUrl(), getSupabaseAnonKey(), {
    global: { headers: { Authorization: `Bearer ${bearer}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createAnonClient() {
  return createClient(getSupabaseProjectUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id: listingIdParam } = await context.params;
  let locale: InquiryLocale = "ro";

  if (!isSameOriginMutationRequest(req.headers)) {
    return jsonError(403, "origin_rejected", locale);
  }

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 4_096) {
    return jsonError(413, "validation_error", locale);
  }

  let rawBody: unknown;
  try {
    const text = await req.text();
    if (text.length > 4_096) return jsonError(413, "validation_error", locale);
    rawBody = text ? JSON.parse(text) : null;
  } catch {
    return jsonError(400, "validation_error", locale);
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return jsonError(400, "validation_error", locale);
  }
  const body = rawBody as Record<string, unknown>;
  const validated = validateListingInquiryBody(listingIdParam, { ...body, kind: "viewing" });
  if (!validated.ok) {
    return jsonError(validated.status, validated.error_code, locale);
  }
  locale = validated.data.locale;

  const schedule = parseViewingScheduleFields(body);
  if (!schedule.ok) {
    return jsonError(400, schedule.error_code, locale);
  }

  const bearer = extractBearerToken(req);
  let userId: string | null = null;
  let lookupClient;
  if (!bearer) {
    const actor = resolveInquiryActor({ kind: "viewing", bearer: null, userId: null });
    if (!actor.ok) return jsonError(401, "auth_required", locale);
    try {
      lookupClient = createAnonClient();
    } catch {
      return jsonError(500, "server_error", locale);
    }
  } else {
    try {
      lookupClient = createUserClient(bearer);
    } catch {
      return jsonError(500, "server_error", locale);
    }
    const {
      data: { user },
      error: authError,
    } = await lookupClient.auth.getUser();
    if (authError || !user) return jsonError(401, "auth_required", locale);
    userId = user.id;
  }

  const ip = getClientIp(req.headers);
  const rate = userId
    ? checkInquiryRateLimit({ ip, userId })
    : checkAnonymousInquiryRateLimit(ip);
  if (!rate.allowed) return jsonError(429, "rate_limited", locale);

  const { data: listing, error: listingError } = await lookupClient
    .from("listings")
    .select("id, user_id, title, status, is_seed, expires_at, listing_kind, availability_status")
    .eq("id", validated.data.listingId)
    .maybeSingle();

  if (listingError) {
    console.warn("[viewing-request] listing lookup failed", { code: listingError.code ?? null });
    return jsonError(500, "server_error", locale);
  }
  if (!listing || !isPublicInquirableListing(listing)) {
    return jsonError(404, "listing_unavailable", locale);
  }

  const sellerUserId = String(listing.user_id).trim();
  if (userId && sellerUserId === userId) {
    return jsonError(403, "own_listing", locale);
  }

  const admin = createServiceClient();
  if (!admin) return jsonError(503, "persist_failed", locale);

  const preferredSlot = schedule.preferredDate
    ? slotForPreferredDate(schedule.preferredDate) ?? validated.data.preferredSlot
    : validated.data.preferredSlot;

  const baseRow = {
    ...buildInquiryInsertRow({ ...validated.data, preferredSlot }),
    inquiry_channel: "form",
    approval_status: VIEWING_APPROVAL_PENDING,
    preferred_date: schedule.preferredDate,
    preferred_time: schedule.preferredTime,
    consent_version: LISTING_INQUIRY_CONSENT_VERSION,
  };

  let insertedId: string | null = null;
  let refCode: string | null = null;
  let lastError: { code?: string | null; message?: string | null } | null = null;

  for (let attempt = 0; attempt < VIEWING_REF_ATTEMPTS; attempt += 1) {
    const ref = generateViewingRefCode();
    const inserted = await admin
      .from("listing_inquiries")
      .insert({ ...baseRow, id: randomUUID(), ref_code: ref })
      .select("id, ref_code")
      .single();
    if (!inserted.error && inserted.data?.id && isViewingRefCode(inserted.data.ref_code)) {
      insertedId = inserted.data.id;
      refCode = inserted.data.ref_code;
      lastError = null;
      break;
    }
    lastError = inserted.error;
    if (!isPostgresUniqueViolation(inserted.error?.code)) break;
  }

  if (!insertedId || !refCode) {
    const mapped = mapInquiryWriteError(lastError);
    console.warn("[viewing-request] persist failed", {
      code: lastError?.code ?? null,
      mapped: mapped.error_code,
    });
    return jsonError(mapped.status, mapped.error_code, locale);
  }

  const skipped = await admin
    .from("listing_inquiries")
    .update({ notification_status: "skipped_disabled" })
    .eq("id", insertedId)
    .eq("notification_status", "pending");
  if (skipped.error) {
    console.warn("[viewing-request] notification skip failed", { code: skipped.error.code ?? null });
  }

  try {
    await notifyOwnerOfViewingLead({
      listingTitle: publicListingTitle(listing.title),
      listingId: validated.data.listingId,
      ref: refCode,
      locale,
      preferredSlot,
      preferredDate: schedule.preferredDate,
      preferredTime: schedule.preferredTime,
    });
  } catch {
    console.warn("[viewing-request] owner alert threw", { listingId: validated.data.listingId });
  }

  return NextResponse.json(
    { success: true, persisted: true, ref: refCode },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
