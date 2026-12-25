import type Stripe from "stripe";
import { isMediaServicePackageId, type MediaServicePackageId } from "@/lib/media-packages";
import {
  applyStripeCancelled,
  applyStripeFailed,
  applyStripePaid,
  classifyMediaServicePaidAmount,
} from "@/lib/mediaServiceCommercial";
import type { MediaServiceRequestRow, MediaServiceStore } from "@/lib/mediaServiceStore";
import { recordServerConversionEvent } from "@/lib/mediaServiceConversion";

export const MEDIA_SERVICE_CHECKOUT_TYPE = "media_service";

export type MediaServiceWebhookResult = {
  httpStatus: number;
  body: Record<string, unknown>;
};

export function isMediaServiceCheckoutSession(
  session: { metadata?: Stripe.Metadata | null } | null | undefined,
): boolean {
  const metadata = session?.metadata ?? {};
  return (
    metadata.checkout_type === MEDIA_SERVICE_CHECKOUT_TYPE ||
    metadata.type === MEDIA_SERVICE_CHECKOUT_TYPE
  );
}

export function isMediaServiceWebhookEvent(eventType: string): boolean {
  return (
    eventType === "checkout.session.completed" ||
    eventType === "checkout.session.async_payment_succeeded" ||
    eventType === "checkout.session.async_payment_failed" ||
    eventType === "checkout.session.expired"
  );
}

function requestIdFromSession(session: Stripe.Checkout.Session): string | null {
  const raw = String(session.metadata?.media_service_request_id ?? "").trim();
  return raw || null;
}

function packageFromSession(
  session: Stripe.Checkout.Session,
  row: MediaServiceRequestRow | null,
): MediaServicePackageId | null {
  const raw = session.metadata?.media_service_package;
  if (isMediaServicePackageId(raw)) return raw;
  return row?.package ?? null;
}

function lifecycleFromRow(row: MediaServiceRequestRow) {
  return {
    id: row.id,
    package: row.package,
    status: row.status,
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    fulfillment_status: row.fulfillment_status,
    amount_ron: row.amount_ron,
    currency: row.currency,
    stripe_checkout_session_id: row.stripe_checkout_session_id,
    stripe_payment_intent_id: row.stripe_payment_intent_id,
    paid_at: row.paid_at,
    cancelled_at: row.cancelled_at,
    delivered_at: row.delivered_at,
    op_confirmed_at: row.op_confirmed_at,
    op_confirmed_by: row.op_confirmed_by,
  };
}

async function loadRequest(
  store: MediaServiceStore,
  session: Stripe.Checkout.Session,
): Promise<MediaServiceRequestRow | null> {
  const requestId = requestIdFromSession(session);
  if (requestId) {
    const byId = await store.findById(requestId);
    if (byId) return byId;
  }
  if (session.id) return store.findByCheckoutSession(session.id);
  return null;
}

export async function handleMediaServiceStripeEvent(params: {
  event: Stripe.Event;
  store: MediaServiceStore;
  nowIso?: string;
}): Promise<MediaServiceWebhookResult> {
  const { event, store } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();

  if (await store.hasProcessedEvent(event.id)) {
    return {
      httpStatus: 200,
      body: { received: true, idempotent: true, media_service: true },
    };
  }

  if (!isMediaServiceWebhookEvent(event.type)) {
    await store.markEventProcessed(event.id, null);
    return {
      httpStatus: 200,
      body: { received: true, ignored: event.type, media_service: true },
    };
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const row = await loadRequest(store, session);
  if (!row) {
    return {
      httpStatus: 500,
      body: { received: false, error: "media_service_request_missing" },
    };
  }

  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    const next =
      event.type === "checkout.session.expired"
        ? applyStripeCancelled(lifecycleFromRow(row), nowIso)
        : applyStripeFailed(lifecycleFromRow(row));
    await store.update(row.id, {
      payment_status: next.payment_status,
      fulfillment_status: next.fulfillment_status,
      cancelled_at: next.cancelled_at,
    });
    await store.markEventProcessed(event.id, row.id);
    return {
      httpStatus: 200,
      body: {
        received: true,
        media_service: true,
        cancelled: event.type === "checkout.session.expired",
        failed: event.type === "checkout.session.async_payment_failed",
        requestId: row.id,
      },
    };
  }

  const paymentStatus = String(session.payment_status ?? "").toLowerCase();
  if (
    event.type === "checkout.session.completed" &&
    paymentStatus !== "paid"
  ) {
    await store.update(row.id, {
      payment_method: "stripe",
      payment_status: "checkout_pending",
      fulfillment_status: "blocked",
      stripe_checkout_session_id: session.id,
    });
    await store.markEventProcessed(event.id, row.id);
    return {
      httpStatus: 200,
      body: {
        received: true,
        media_service: true,
        delayed: true,
        requestId: row.id,
      },
    };
  }

  const packageId = packageFromSession(session, row);
  if (!packageId) {
    return {
      httpStatus: 400,
      body: { received: false, error: "media_service_package_missing" },
    };
  }

  const amountCheck = classifyMediaServicePaidAmount({
    packageId,
    amountTotal: Number(session.amount_total ?? 0),
    currency: String(session.currency ?? ""),
  });
  if (amountCheck !== "ok") {
    return {
      httpStatus: 400,
      body: { received: false, error: amountCheck },
    };
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  const paid = applyStripePaid({
    row: lifecycleFromRow(row),
    sessionId: session.id,
    paymentIntentId,
    nowIso,
  });
  if (!paid.ok) {
    return {
      httpStatus: 409,
      body: { received: false, error: paid.code },
    };
  }

  await store.update(row.id, {
    payment_method: paid.row.payment_method,
    payment_status: paid.row.payment_status,
    fulfillment_status: paid.row.fulfillment_status,
    amount_ron: paid.row.amount_ron,
    currency: paid.row.currency,
    stripe_checkout_session_id: paid.row.stripe_checkout_session_id,
    stripe_payment_intent_id: paid.row.stripe_payment_intent_id,
    paid_at: paid.row.paid_at,
    status: paid.alreadyPaid ? row.status : "platit",
  });
  if (!paid.alreadyPaid) {
    await recordServerConversionEvent({
      store,
      requestId: row.id,
      eventName: "payment_confirmed",
    });
  }
  const { grantListingEntitlementIfPaid } = await import("@/lib/mediaServiceListingEntitlementStore");
  await grantListingEntitlementIfPaid({
    requestId: row.id,
    mediaPackage: row.package,
    paymentStatus: "paid",
  });
  await store.markEventProcessed(event.id, row.id);

  return {
    httpStatus: 200,
    body: {
      received: true,
      media_service: true,
      paid: true,
      idempotent: paid.alreadyPaid,
      requestId: row.id,
    },
  };
}
