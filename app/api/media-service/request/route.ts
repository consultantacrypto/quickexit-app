import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutationRequest } from "@/lib/listingInquiry";
import {
  MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
  MAX_MEDIA_SERVICE_BODY_BYTES,
  buildMediaServiceInsertRow,
  checkMediaServiceRateLimit,
  createMediaServiceClient,
  getClientIp,
  validateMediaServiceRequestBody,
} from "@/lib/mediaServiceRequest";
import { createMediaCheckout, isMediaServiceCheckoutEnabled } from "@/lib/mediaServiceCheckout";

export const runtime = "nodejs";

function jsonError(status: number, error_code: string, message: string) {
  return NextResponse.json({ success: false, error: message, error_code }, { status });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginMutationRequest(req.headers)) {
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

  const supabase = createMediaServiceClient();
  if (!supabase) {
    return jsonError(500, "server_error", "Cererea nu a putut fi procesată.");
  }

  const { data, error } = await supabase
    .from("media_service_requests")
    .insert(buildMediaServiceInsertRow(validated.data))
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[media-service/request] insert failed", error.message);
    return jsonError(500, "server_error", "Cererea nu a putut fi procesată.");
  }

  const requestId = typeof data?.id === "string" ? data.id : undefined;
  const wantsCheckout =
    validated.data.intent === "order" &&
    validated.data.package !== "custom" &&
    isMediaServiceCheckoutEnabled();

  if (wantsCheckout) {
    try {
      const checkout = await createMediaCheckout(validated.data.package, { requestId });
      if (checkout.enabled) {
        return NextResponse.json({
          success: true,
          checkout: true,
          checkoutUrl: checkout.url,
          message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
        });
      }
    } catch (checkoutError) {
      const message = checkoutError instanceof Error ? checkoutError.message : "checkout_failed";
      console.error("[media-service/request] checkout hook failed", message);
    }
  }

  return NextResponse.json({
    success: true,
    checkout: false,
    message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
  });
}
