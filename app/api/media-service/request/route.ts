import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutationRequest } from "@/lib/listingInquiry";
import {
  MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
  MAX_MEDIA_SERVICE_BODY_BYTES,
  buildMediaServiceInsertRow,
  checkMediaServiceRateLimit,
  getClientIp,
  validateMediaServiceRequestBody,
} from "@/lib/mediaServiceRequest";
import {
  resolveMediaServiceStore,
  type MediaServiceStore,
} from "@/lib/mediaServiceStore";

export const runtime = "nodejs";

export type MediaServiceRequestDeps = {
  store?: MediaServiceStore | null;
  skipOriginCheck?: boolean;
};

function jsonError(status: number, error_code: string, message: string) {
  return NextResponse.json({ success: false, error: message, error_code }, { status });
}

export async function POST(req: NextRequest) {
  return handleMediaServiceRequest(req);
}

export async function handleMediaServiceRequest(
  req: NextRequest,
  deps?: MediaServiceRequestDeps,
) {
  if (!deps?.skipOriginCheck && !isSameOriginMutationRequest(req.headers)) {
    return jsonError(403, "origin_rejected", "Cererea nu a putut fi procesată.");
  }

  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_MEDIA_SERVICE_BODY_BYTES) {
    return jsonError(413, "validation_error", "Payload prea mare.");
  }

  let rawBody: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_MEDIA_SERVICE_BODY_BYTES) {
      return jsonError(413, "validation_error", "Payload prea mare.");
    }
    rawBody = text ? JSON.parse(text) : null;
  } catch {
    return jsonError(400, "validation_error", "Body JSON invalid.");
  }

  const ip = getClientIp(req.headers);
  const rateLimit = checkMediaServiceRateLimit(ip);
  if (!rateLimit.allowed) {
    return jsonError(429, "rate_limited", "Prea multe solicitări. Încearcă mai târziu.");
  }

  const validated = validateMediaServiceRequestBody(rawBody);
  if (!validated.ok) {
    return jsonError(validated.status, validated.error_code, validated.message);
  }

  if (validated.honeypotTriggered) {
    return NextResponse.json({
      success: true,
      message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
    });
  }

  const store = resolveMediaServiceStore(deps?.store);
  if (!store) {
    return jsonError(500, "server_error", "Cererea nu a putut fi procesată.");
  }

  try {
    const duplicate = await store.findRecentDuplicate({
      phone: validated.data.phone,
      packageId: validated.data.package,
      listingUrl: validated.data.listingUrl,
    });
    if (duplicate) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        checkout: false,
        message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
      });
    }

    await store.insert(buildMediaServiceInsertRow(validated.data));
  } catch (error) {
    const message = error instanceof Error ? error.message : "insert_failed";
    console.error("[media-service/request] insert failed", message);
    return jsonError(500, "server_error", "Cererea nu a putut fi procesată.");
  }

  return NextResponse.json({
    success: true,
    checkout: false,
    message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
  });
}
