"use client";

/**
 * GA4 `purchase` for a confirmed QuickExit Stripe payment (listing or demand).
 *
 * The dashboard success URL (`?payment=success`) is not proof of payment, so the
 * browser asks /api/stripe/checkout-confirmation, which reads the Checkout Session
 * from Stripe and answers only for the signed-in owner. `purchase` is sent only when
 * Stripe reports the session paid, with transaction_id = Checkout Session id,
 * value in major units and the ISO currency.
 *
 * Consent: sent only when analytics consent is granted (never cookieless).
 * If consent is missing, the confirmed purchase waits in sessionStorage and is sent
 * when the visitor accepts analytics in the same tab.
 * Dedupe: one send per transaction_id (localStorage), plus GA4's own transaction_id dedupe.
 * The legacy events (checkout_listing_success, checkout_demand_success) are unchanged.
 */

import { hasAnalyticsConsent, trackEvent } from "@/lib/analytics";
import { CONSENT_CHANGE_EVENT } from "@/lib/consentPreferences";

export const GA4_PURCHASE_SENT_PREFIX = "qe_ga4_purchase_sent:";
export const GA4_PURCHASE_PENDING_KEY = "qe_ga4_purchase_pending";
export const CHECKOUT_CONFIRMATION_PATH = "/api/stripe/checkout-confirmation";

const SESSION_ID_RE = /^cs_(live|test)_[A-Za-z0-9]{8,200}$/;
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type ConfirmedPurchase = {
  transaction_id: string;
  value: number;
  currency: string;
  checkout_type: "listing" | "demand";
};

export function isStripeCheckoutSessionId(value: unknown): value is string {
  return typeof value === "string" && SESSION_ID_RE.test(value.trim());
}

/** Server response → purchase, or null when not paid / malformed. Pure. */
export function confirmedPurchaseFromResponse(payload: unknown): ConfirmedPurchase | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (p.paid !== true) return null;
  if (!isStripeCheckoutSessionId(p.transaction_id)) return null;
  const value = typeof p.value === "number" ? p.value : NaN;
  if (!Number.isFinite(value) || value < 0) return null;
  const currency = typeof p.currency === "string" ? p.currency.trim().toUpperCase() : "";
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  const checkoutType = p.checkout_type === "demand" ? "demand" : "listing";
  return {
    transaction_id: String(p.transaction_id).trim(),
    value: Math.round(value * 100) / 100,
    currency,
    checkout_type: checkoutType,
  };
}

export function purchaseEventParams(purchase: ConfirmedPurchase): Record<string, string | number> {
  return {
    transaction_id: purchase.transaction_id,
    value: purchase.value,
    currency: purchase.currency,
    checkout_type: purchase.checkout_type,
  };
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function store(kind: "localStorage" | "sessionStorage"): Store | null {
  try {
    return window[kind];
  } catch {
    return null;
  }
}

function alreadySent(transactionId: string): boolean {
  const local = store("localStorage");
  try {
    if (local?.getItem(GA4_PURCHASE_SENT_PREFIX + transactionId)) return true;
  } catch {
    // ignore
  }
  try {
    if (store("sessionStorage")?.getItem(GA4_PURCHASE_SENT_PREFIX + transactionId)) return true;
  } catch {
    // ignore
  }
  return false;
}

function markSent(transactionId: string): void {
  try {
    store("localStorage")?.setItem(GA4_PURCHASE_SENT_PREFIX + transactionId, String(Date.now()));
  } catch {
    // ignore
  }
  try {
    store("sessionStorage")?.setItem(GA4_PURCHASE_SENT_PREFIX + transactionId, String(Date.now()));
  } catch {
    // ignore
  }
}

function savePending(purchase: ConfirmedPurchase): void {
  try {
    store("sessionStorage")?.setItem(
      GA4_PURCHASE_PENDING_KEY,
      JSON.stringify({ ...purchase, saved_at: Date.now() }),
    );
  } catch {
    // ignore
  }
}

function readPending(): ConfirmedPurchase | null {
  try {
    const raw = store("sessionStorage")?.getItem(GA4_PURCHASE_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const savedAt = typeof parsed.saved_at === "number" ? parsed.saved_at : 0;
    if (!savedAt || Date.now() - savedAt > PENDING_MAX_AGE_MS) return null;
    return confirmedPurchaseFromResponse({ ...parsed, paid: true });
  } catch {
    return null;
  }
}

function clearPending(): void {
  try {
    store("sessionStorage")?.removeItem(GA4_PURCHASE_PENDING_KEY);
  } catch {
    // ignore
  }
}

/** Sends a confirmed purchase if consent allows and it was not sent before. */
export function sendConfirmedPurchase(purchase: ConfirmedPurchase): "sent" | "pending_consent" | "duplicate" {
  if (typeof window === "undefined") return "duplicate";
  if (alreadySent(purchase.transaction_id)) {
    clearPending();
    return "duplicate";
  }
  if (!hasAnalyticsConsent()) {
    savePending(purchase);
    return "pending_consent";
  }
  markSent(purchase.transaction_id);
  clearPending();
  trackEvent("purchase", purchaseEventParams(purchase), { attributionMode: "utm_only" });
  return "sent";
}

let consentListenerAttached = false;
function attachPendingConsentListener(): void {
  if (consentListenerAttached || typeof window === "undefined") return;
  consentListenerAttached = true;
  window.addEventListener(CONSENT_CHANGE_EVENT, () => {
    try {
      if (!hasAnalyticsConsent()) return;
      const pending = readPending();
      if (pending) sendConfirmedPurchase(pending);
    } catch {
      // never crash the app
    }
  });
}

/** Call on dashboard load: finishes a purchase that waited for consent. */
export function flushPendingPurchase(): void {
  if (typeof window === "undefined") return;
  attachPendingConsentListener();
  try {
    if (!hasAnalyticsConsent()) return;
    const pending = readPending();
    if (pending) sendConfirmedPurchase(pending);
  } catch {
    // ignore
  }
}

/**
 * Verifies the Checkout Session server-side and sends GA4 purchase once.
 * Never throws; tracking must not affect the dashboard.
 */
export async function reportConfirmedPurchase(
  sessionId: string | null | undefined,
  getAccessToken: () => Promise<string | null>,
): Promise<"sent" | "pending_consent" | "duplicate" | "not_paid" | "skipped" | "error"> {
  try {
    if (typeof window === "undefined") return "skipped";
    attachPendingConsentListener();
    if (!isStripeCheckoutSessionId(sessionId)) return "skipped";
    const id = sessionId.trim();
    if (alreadySent(id)) return "duplicate";
    const token = await getAccessToken();
    if (!token) return "skipped";
    const res = await fetch(CHECKOUT_CONFIRMATION_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ session_id: id }),
      cache: "no-store",
    });
    if (!res.ok) return res.status === 409 ? "not_paid" : "error";
    const purchase = confirmedPurchaseFromResponse(await res.json().catch(() => null));
    if (!purchase) return "not_paid";
    return sendConfirmedPurchase(purchase);
  } catch {
    return "error";
  }
}
