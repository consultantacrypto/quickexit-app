/**
 * Canonical commercial model for standalone Servicii Media.
 *
 * /ro/servicii-media + public.media_service_requests is the canonical
 * commercial route for Esențial / Accelerare / Custom.
 * /ro/media + public.media_orders remains the legacy listing-combined
 * editorial product. Historical rows are never rewritten.
 */

import {
  MEDIA_SERVICE_PACKAGES,
  type MediaServicePackageId,
} from "@/lib/media-packages";

export const MEDIA_SERVICE_CANONICAL_ROUTE = "/ro/servicii-media";
export const MEDIA_SERVICE_LEGACY_ROUTE = "/ro/media";
export const MEDIA_SERVICE_CANONICAL_TABLE = "media_service_requests";
export const MEDIA_SERVICE_LEGACY_TABLE = "media_orders";

export const MEDIA_SERVICE_PAYMENT_METHODS = [
  "lead",
  "stripe",
  "bank_transfer",
] as const;
export type MediaServicePaymentMethod = (typeof MEDIA_SERVICE_PAYMENT_METHODS)[number];

export const MEDIA_SERVICE_PAYMENT_STATUSES = [
  "unpaid",
  "checkout_pending",
  "awaiting_bank_transfer",
  "paid",
  "cancelled",
  "failed",
] as const;
export type MediaServicePaymentStatus = (typeof MEDIA_SERVICE_PAYMENT_STATUSES)[number];

export const MEDIA_SERVICE_FULFILLMENT_STATUSES = [
  "blocked",
  "ready",
  "in_production",
  "delivered",
  "cancelled",
] as const;
export type MediaServiceFulfillmentStatus =
  (typeof MEDIA_SERVICE_FULFILLMENT_STATUSES)[number];

export const MEDIA_SERVICE_ASSET_INTAKE = ["listing_url", "manual_fallback"] as const;
export type MediaServiceAssetIntake = (typeof MEDIA_SERVICE_ASSET_INTAKE)[number];

export const MEDIA_SERVICE_NOTIFY_STATUSES = [
  "pending",
  "sent",
  "failed",
  "skipped_no_email",
  "skipped_no_provider",
  "skipped_missing_recipient",
] as const;
export type MediaServiceNotifyStatus = (typeof MEDIA_SERVICE_NOTIFY_STATUSES)[number];

export const MEDIA_SERVICE_CURRENCY = "ron";
export const MEDIA_SERVICE_DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000;
export const MEDIA_SERVICE_MANUAL_FALLBACK_URL =
  "https://www.quickexit.ro/ro/servicii-media#fallback-manual";

export const MEDIA_SERVICE_BANK_TRANSFER = {
  beneficiary: "QuickExit, LLC",
  currency: "RON",
  referencePrefix: "QE-MEDIA",
  confirmation:
    "Producția începe numai după confirmarea independentă a încasării în cont. Dovada trimisă de client nu este suficientă.",
  instructions:
    "După cerere primești suma, referința și datele de plată pe email sau WhatsApp. Folosește referința comenzii la ordinul de plată.",
} as const;

export function isMediaServicePaymentMethod(
  value: unknown,
): value is MediaServicePaymentMethod {
  return (
    typeof value === "string" &&
    (MEDIA_SERVICE_PAYMENT_METHODS as readonly string[]).includes(value)
  );
}

export function expectedAmountRon(packageId: MediaServicePackageId): number | null {
  return MEDIA_SERVICE_PACKAGES[packageId]?.priceRon ?? null;
}

export function expectedAmountMinor(packageId: MediaServicePackageId): number | null {
  const ron = expectedAmountRon(packageId);
  if (ron == null) return null;
  return Math.round(ron * 100);
}

export function classifyMediaServicePaidAmount(params: {
  packageId: MediaServicePackageId;
  amountTotal: number;
  currency: string;
}): "ok" | "amount_mismatch" | "currency_mismatch" | "invalid_amount" | "custom_unpriced" {
  const expected = expectedAmountMinor(params.packageId);
  if (expected == null) return "custom_unpriced";
  if (!Number.isFinite(params.amountTotal) || params.amountTotal <= 0) return "invalid_amount";
  if (String(params.currency ?? "").toLowerCase() !== MEDIA_SERVICE_CURRENCY) {
    return "currency_mismatch";
  }
  if (params.amountTotal !== expected) return "amount_mismatch";
  return "ok";
}

export function canStartFulfillment(paymentStatus: string | null | undefined): boolean {
  return paymentStatus === "paid";
}

export function bankTransferReference(requestId: string): string {
  return `${MEDIA_SERVICE_BANK_TRANSFER.referencePrefix}-${requestId.slice(0, 8).toUpperCase()}`;
}

export type MediaServiceLifecycleRecord = {
  id: string;
  package: MediaServicePackageId;
  status: string;
  payment_method: MediaServicePaymentMethod;
  payment_status: MediaServicePaymentStatus;
  fulfillment_status: MediaServiceFulfillmentStatus;
  amount_ron: number | null;
  currency: string;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  cancelled_at: string | null;
  delivered_at: string | null;
  op_confirmed_at: string | null;
  op_confirmed_by: string | null;
};

export function applyStripeCheckoutPending(
  row: MediaServiceLifecycleRecord,
  sessionId: string,
): MediaServiceLifecycleRecord {
  if (row.payment_status === "paid") return row;
  return {
    ...row,
    payment_method: "stripe",
    payment_status: "checkout_pending",
    fulfillment_status: "blocked",
    stripe_checkout_session_id: sessionId,
    amount_ron: expectedAmountRon(row.package),
    currency: MEDIA_SERVICE_CURRENCY,
  };
}

export function applyStripePaid(params: {
  row: MediaServiceLifecycleRecord;
  sessionId: string;
  paymentIntentId: string | null;
  nowIso: string;
}):
  | { ok: true; row: MediaServiceLifecycleRecord; alreadyPaid: boolean }
  | { ok: false; code: "session_mismatch" | "cancelled" | "failed" } {
  const { row, sessionId, paymentIntentId, nowIso } = params;
  if (
    row.stripe_checkout_session_id &&
    row.stripe_checkout_session_id !== sessionId
  ) {
    return { ok: false, code: "session_mismatch" };
  }
  if (row.payment_status === "cancelled") return { ok: false, code: "cancelled" };
  if (row.payment_status === "failed") return { ok: false, code: "failed" };
  if (row.payment_status === "paid") {
    return { ok: true, row, alreadyPaid: true };
  }
  return {
    ok: true,
    alreadyPaid: false,
    row: {
      ...row,
      payment_method: "stripe",
      payment_status: "paid",
      fulfillment_status: "ready",
      stripe_checkout_session_id: sessionId,
      stripe_payment_intent_id: paymentIntentId,
      paid_at: row.paid_at ?? nowIso,
      amount_ron: expectedAmountRon(row.package),
      currency: MEDIA_SERVICE_CURRENCY,
    },
  };
}

export function applyStripeCancelled(
  row: MediaServiceLifecycleRecord,
  nowIso: string,
): MediaServiceLifecycleRecord {
  if (row.payment_status === "paid") return row;
  return {
    ...row,
    payment_status: "cancelled",
    fulfillment_status: "cancelled",
    cancelled_at: row.cancelled_at ?? nowIso,
  };
}

export function applyStripeFailed(
  row: MediaServiceLifecycleRecord,
): MediaServiceLifecycleRecord {
  if (row.payment_status === "paid") return row;
  return {
    ...row,
    payment_status: "failed",
    fulfillment_status: "blocked",
  };
}

export function applyBankTransferIntent(
  row: MediaServiceLifecycleRecord,
): MediaServiceLifecycleRecord {
  if (row.payment_status === "paid") return row;
  return {
    ...row,
    payment_method: "bank_transfer",
    payment_status: "awaiting_bank_transfer",
    fulfillment_status: "blocked",
    amount_ron: expectedAmountRon(row.package),
    currency: MEDIA_SERVICE_CURRENCY,
  };
}

export function confirmBankTransferPayment(params: {
  row: MediaServiceLifecycleRecord;
  confirmedBy: string;
  nowIso: string;
}):
  | { ok: true; row: MediaServiceLifecycleRecord }
  | { ok: false; code: "not_awaiting_bank_transfer" | "already_paid" | "missing_operator" } {
  const operator = params.confirmedBy.trim();
  if (!operator) return { ok: false, code: "missing_operator" };
  if (params.row.payment_status === "paid") return { ok: false, code: "already_paid" };
  if (params.row.payment_status !== "awaiting_bank_transfer") {
    return { ok: false, code: "not_awaiting_bank_transfer" };
  }
  return {
    ok: true,
    row: {
      ...params.row,
      payment_status: "paid",
      fulfillment_status: "ready",
      paid_at: params.row.paid_at ?? params.nowIso,
      op_confirmed_at: params.nowIso,
      op_confirmed_by: operator,
    },
  };
}

export function markMediaServiceDelivered(params: {
  row: MediaServiceLifecycleRecord;
  nowIso: string;
}):
  | { ok: true; row: MediaServiceLifecycleRecord }
  | { ok: false; code: "payment_unconfirmed" | "already_delivered" } {
  if (!canStartFulfillment(params.row.payment_status)) {
    return { ok: false, code: "payment_unconfirmed" };
  }
  if (params.row.fulfillment_status === "delivered") {
    return { ok: false, code: "already_delivered" };
  }
  return {
    ok: true,
    row: {
      ...params.row,
      fulfillment_status: "delivered",
      delivered_at: params.nowIso,
      status: "livrat",
    },
  };
}

export function startMediaServiceProduction(
  row: MediaServiceLifecycleRecord,
):
  | { ok: true; row: MediaServiceLifecycleRecord }
  | { ok: false; code: "payment_unconfirmed" } {
  if (!canStartFulfillment(row.payment_status)) {
    return { ok: false, code: "payment_unconfirmed" };
  }
  return {
    ok: true,
    row: { ...row, fulfillment_status: "in_production", status: "in_productie" },
  };
}
