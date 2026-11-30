import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseProjectUrl } from "@/lib/supabase/config";
import {
  MAX_INQUIRY_BODY_BYTES,
  NO_STORE_HEADERS,
  checkInquiryRateLimit,
  getClientIp,
  isPublicInquirableListing,
  isSafePublicInquiryError,
  isSameOriginMutationRequest,
  LISTING_INQUIRY_CONSENT_VERSION,
  buildInquiryInsertRow,
  checkAnonymousInquiryRateLimit,
  mapInquiryWriteError,
  publicInquiryErrorMessage,
  resolveInquiryActor,
  validateListingInquiryBody,
  type InquiryKind,
  type InquiryLocale,
} from "@/lib/listingInquiry";
import { redactPublicText } from "@/lib/publicListingPayload";
import {
  notificationErrorCodeFromResult,
  notificationStatusFromResult,
  notifySellerOfInquiry,
} from "@/lib/notifySeller";

export const runtime = "nodejs";

function jsonError(
  status: number,
  error_code: string,
  locale: InquiryLocale,
  kind?: InquiryKind,
) {
  const safeCode = isSafePublicInquiryError(error_code) ? error_code : "server_error";
  return NextResponse.json(
    {
      success: false,
      error: publicInquiryErrorMessage(safeCode, locale, kind),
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

function jsonOk() {
  return NextResponse.json(
    { success: true, persisted: true },
    { status: 200, headers: NO_STORE_HEADERS },
  );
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

async function resolveSellerEmail(sellerUserId: string): Promise<string | null> {
  const admin = createServiceClient();
  if (!admin) return null;

  try {
    const { data, error } = await admin.auth.admin.getUserById(sellerUserId);
    if (error || !data.user?.email) return null;
    const email = data.user.email.trim();
    return email.includes("@") ? email : null;
  } catch {
    return null;
  }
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
  if (Number.isFinite(contentLength) && contentLength > MAX_INQUIRY_BODY_BYTES) {
    return jsonError(413, "validation_error", locale);
  }

  let rawBody: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_INQUIRY_BODY_BYTES) {
      return jsonError(413, "validation_error", locale);
    }
    rawBody = text ? JSON.parse(text) : null;
  } catch {
    return jsonError(400, "validation_error", locale);
  }

  const validated = validateListingInquiryBody(listingIdParam, rawBody);
  if (!validated.ok) {
    return jsonError(validated.status, validated.error_code, locale);
  }
  locale = validated.data.locale;

  const bearer = extractBearerToken(req);
  const kind = validated.data.kind;
  let supabase;
  let userId: string | null = null;

  if (!bearer) {
    const actor = resolveInquiryActor({ kind, bearer: null, userId: null });
    if (!actor.ok) {
      return jsonError(401, "auth_required", locale, kind);
    }
    try {
      supabase = createAnonClient();
    } catch {
      return jsonError(500, "server_error", locale, kind);
    }
  } else {
    try {
      supabase = createUserClient(bearer);
    } catch {
      return jsonError(500, "server_error", locale, kind);
    }
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return jsonError(401, "auth_required", locale, kind);
    }
    userId = user.id;
  }

  const ip = getClientIp(req.headers);
  const rate = userId
    ? checkInquiryRateLimit({ ip, userId })
    : checkAnonymousInquiryRateLimit(ip);
  if (!rate.allowed) {
    return jsonError(429, "rate_limited", locale, kind);
  }

  const { data: listing, error: listingError } = await supabase
    .from("listings")
    .select("id, user_id, title, status, is_seed, expires_at, listing_kind, availability_status")
    .eq("id", validated.data.listingId)
    .maybeSingle();

  if (listingError) {
    console.warn("[inquiry] listing lookup failed", {
      code: listingError.code ?? null,
    });
    return jsonError(500, "server_error", locale, kind);
  }

  if (!listing || !isPublicInquirableListing(listing)) {
    return jsonError(404, "listing_unavailable", locale, kind);
  }

  const sellerUserId = String(listing.user_id).trim();
  if (userId && sellerUserId === userId) {
    return jsonError(403, "own_listing", locale, kind);
  }

  const insertRow = {
    ...buildInquiryInsertRow(validated.data),
    consent_version: LISTING_INQUIRY_CONSENT_VERSION,
  };

  let insertedId: string | null = null;
  let insertError: { code?: string; message?: string } | null = null;
  if (!userId) {
    insertedId = randomUUID();
    const anonInsert = await supabase.from("listing_inquiries").insert({
      ...insertRow,
      id: insertedId,
    });
    insertError = anonInsert.error;
    if (insertError) insertedId = null;
  } else {
    const authedInsert = await supabase
      .from("listing_inquiries")
      .insert(insertRow)
      .select("id")
      .single();
    insertError = authedInsert.error;
    insertedId = authedInsert.data?.id ?? null;
  }

  if (insertError || !insertedId) {
    const mapped = mapInquiryWriteError(insertError);
    console.warn("[inquiry] persist failed", {
      code: insertError?.code ?? null,
      mapped: mapped.error_code,
    });
    return jsonError(mapped.status, mapped.error_code, locale, kind);
  }

  const admin = createServiceClient();
  if (admin) {
    const { data: claimed } = await admin
      .from("listing_inquiries")
      .update({ notification_status: "sending" })
      .eq("id", insertedId)
      .eq("notification_status", "pending")
      .select("id")
      .maybeSingle();

    if (claimed?.id) {
      let sellerEmail: string | null = null;
      try {
        sellerEmail = await resolveSellerEmail(sellerUserId);
      } catch {
        sellerEmail = null;
      }

      let notifyResult;
      try {
        notifyResult = await notifySellerOfInquiry({
          sellerEmail,
          listingTitle: publicListingTitle(listing.title),
          listingId: validated.data.listingId,
          locale,
          kind,
          preferredSlot: kind === "viewing" ? validated.data.preferredSlot : null,
        });
      } catch {
        notifyResult = { ok: false as const, reason: "send_failed" as const };
      }

      const notificationStatus = notificationStatusFromResult(notifyResult);
      const notificationErrorCode = notificationErrorCodeFromResult(notifyResult);

      await admin
        .from("listing_inquiries")
        .update({
          notification_status: notificationStatus,
          notification_error_code: notificationErrorCode,
        })
        .eq("id", insertedId);
    }
  }

  return jsonOk();
}
