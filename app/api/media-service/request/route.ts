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
import { createMediaCheckout, isMediaServiceCheckoutEnabled } from "@/lib/mediaServiceCheckout";
import { applyStripeCheckoutPending } from "@/lib/mediaServiceCommercial";
import {
  notifyMediaServiceLead,
  persistMediaServiceNotifyOutcome,
  type MediaServiceNotifyDeps,
} from "@/lib/mediaServiceNotify";
import {
  resolveMediaServiceStore,
  type MediaServiceStore,
} from "@/lib/mediaServiceStore";
import {
  createMediaServiceConversionToken,
  hashMediaServiceConversionToken,
} from "@/lib/mediaServiceConversion";

export const runtime = "nodejs";

export type MediaServiceRequestDeps = {
  store?: MediaServiceStore | null;
  notify?: MediaServiceNotifyDeps;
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
      requestId: duplicate.id,
      message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
    });
  }

  const conversionToken = createMediaServiceConversionToken();
  let inserted;
  try {
    inserted = await store.insert({
      ...buildMediaServiceInsertRow(validated.data),
      conversion_token_hash: hashMediaServiceConversionToken(conversionToken),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "insert_failed";
    console.error("[media-service/request] insert failed", message);
    return jsonError(500, "server_error", "Cererea nu a putut fi procesată.");
  }

  try {
    const outcome = await notifyMediaServiceLead(inserted, deps?.notify);
    await persistMediaServiceNotifyOutcome(store, inserted, outcome);
  } catch (notifyError) {
    const message = notifyError instanceof Error ? notifyError.message : "notify_threw";
    console.error("[media-service/request] notify failed", message);
    await store.update(inserted.id, {
      owner_notify_status: "failed",
      customer_notify_status: inserted.email ? "failed" : "skipped_no_email",
      last_notify_error: message.slice(0, 120),
    });
  }

  const wantsCheckout =
    validated.data.intent === "order" &&
    validated.data.package !== "custom" &&
    validated.data.paymentMethod !== "bank_transfer" &&
    isMediaServiceCheckoutEnabled();

  if (wantsCheckout) {
    try {
      const checkout = await createMediaCheckout(validated.data.package, {
        requestId: inserted.id,
      });
      if (checkout.enabled) {
        const pending = applyStripeCheckoutPending(
          {
            id: inserted.id,
            package: inserted.package,
            status: inserted.status,
            payment_method: inserted.payment_method,
            payment_status: inserted.payment_status,
            fulfillment_status: inserted.fulfillment_status,
            amount_ron: inserted.amount_ron,
            currency: inserted.currency,
            stripe_checkout_session_id: inserted.stripe_checkout_session_id,
            stripe_payment_intent_id: inserted.stripe_payment_intent_id,
            paid_at: inserted.paid_at,
            cancelled_at: inserted.cancelled_at,
            delivered_at: inserted.delivered_at,
            op_confirmed_at: inserted.op_confirmed_at,
            op_confirmed_by: inserted.op_confirmed_by,
          },
          checkout.sessionId,
        );
        await store.update(inserted.id, {
          payment_method: pending.payment_method,
          payment_status: pending.payment_status,
          fulfillment_status: pending.fulfillment_status,
          stripe_checkout_session_id: pending.stripe_checkout_session_id,
          amount_ron: pending.amount_ron,
          currency: pending.currency,
        });
        return NextResponse.json({
          success: true,
          checkout: true,
          checkoutUrl: checkout.url,
          requestId: inserted.id,
          conversionToken,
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
    requestId: inserted.id,
    conversionToken,
    paymentStatus: inserted.payment_status,
    message: MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE,
  });
}
