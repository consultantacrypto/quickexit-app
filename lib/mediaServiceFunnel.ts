"use client";

import { hasAnalyticsConsent, hasMarketingConsent } from "@/lib/analytics";
import { applyConsentTags, dispatchGtagEvent } from "@/lib/consentTags";
import { readConsentPreferences } from "@/lib/consentPreferences";
import { looksLikePiiKey, looksLikePiiValue } from "@/lib/funnelAnalytics";

export const MEDIA_SERVICE_FUNNEL_EVENTS = [
  "view_service",
  "select_package",
  "begin_checkout",
  "generate_lead",
  "payment_confirmed",
  "order_delivered",
] as const;

export type MediaServiceFunnelEvent = (typeof MEDIA_SERVICE_FUNNEL_EVENTS)[number];

const ALLOWED_PARAM_KEYS = new Set(["package_id", "locale", "payment_method", "order_ref"]);
const DEDUP_PREFIX = "qe_media_service_funnel:";

export function isMediaServiceFunnelEvent(
  value: string,
): value is MediaServiceFunnelEvent {
  return (MEDIA_SERVICE_FUNNEL_EVENTS as readonly string[]).includes(value);
}

export function sanitizeMediaServiceFunnelParams(
  params?: Record<string, unknown> | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!params) return out;
  for (const [key, raw] of Object.entries(params)) {
    if (!ALLOWED_PARAM_KEYS.has(key)) continue;
    if (looksLikePiiKey(key) || looksLikePiiValue(raw)) continue;
    if (typeof raw !== "string" || !raw.trim()) continue;
    out[key] = raw.trim().slice(0, 40);
  }
  return out;
}

export function mediaServiceFunnelHasConsent(): boolean {
  return hasAnalyticsConsent() || hasMarketingConsent();
}

function dedupKey(eventName: MediaServiceFunnelEvent, extra?: string): string {
  return extra ? `${eventName}:${extra}` : eventName;
}

export function hasFiredMediaServiceFunnelEvent(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(DEDUP_PREFIX + key) === "1";
  } catch {
    return false;
  }
}

export function markMediaServiceFunnelEvent(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DEDUP_PREFIX + key, "1");
  } catch {
    // ignore
  }
}

export function trackMediaServiceFunnelEvent(
  eventName: string,
  params?: Record<string, unknown> | null,
  options?: { onceKey?: string },
): boolean {
  try {
    if (!isMediaServiceFunnelEvent(eventName)) return false;
    const prefs = readConsentPreferences();
    applyConsentTags(prefs);
    if (!mediaServiceFunnelHasConsent()) return false;

    const clean = sanitizeMediaServiceFunnelParams(params);
    const onceKey = dedupKey(eventName, options?.onceKey);
    if (hasFiredMediaServiceFunnelEvent(onceKey)) return false;
    markMediaServiceFunnelEvent(onceKey);

    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      dispatchGtagEvent(eventName, clean);
    }
    return true;
  } catch {
    return false;
  }
}

export const MEDIA_SERVICE_CONVERSION_STORAGE_KEY = "qe_media_service_conversion";

export function persistMediaServiceConversionClaim(claim: {
  requestId: string;
  conversionToken: string;
}): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      MEDIA_SERVICE_CONVERSION_STORAGE_KEY,
      JSON.stringify(claim),
    );
  } catch {
    // ignore
  }
}

export function readMediaServiceConversionClaim(): {
  requestId: string;
  conversionToken: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(MEDIA_SERVICE_CONVERSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { requestId?: string; conversionToken?: string };
    if (!parsed.requestId || !parsed.conversionToken) return null;
    return { requestId: parsed.requestId, conversionToken: parsed.conversionToken };
  } catch {
    return null;
  }
}

export async function syncServerVerifiedMediaServiceConversions(): Promise<{
  payment_confirmed: boolean;
  order_delivered: boolean;
}> {
  const claim = readMediaServiceConversionClaim();
  if (!claim) return { payment_confirmed: false, order_delivered: false };
  try {
    const response = await fetch("/api/media-service/conversion-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(claim),
    });
    const data = (await response.json().catch(() => null)) as {
      success?: boolean;
      paid?: boolean;
      delivered?: boolean;
      package_id?: string;
      payment_method?: string;
      order_ref?: string;
    } | null;
    if (!response.ok || !data?.success) {
      return { payment_confirmed: false, order_delivered: false };
    }
    let payment = false;
    let delivered = false;
    if (data.paid) {
      payment = trackMediaServiceFunnelEvent(
        "payment_confirmed",
        {
          package_id: data.package_id,
          payment_method: data.payment_method,
          order_ref: data.order_ref,
          locale: "ro",
        },
        { onceKey: data.order_ref },
      );
    }
    if (data.delivered) {
      delivered = trackMediaServiceFunnelEvent(
        "order_delivered",
        {
          package_id: data.package_id,
          order_ref: data.order_ref,
          locale: "ro",
        },
        { onceKey: data.order_ref },
      );
    }
    return { payment_confirmed: payment, order_delivered: delivered };
  } catch {
    return { payment_confirmed: false, order_delivered: false };
  }
}

export const MEDIA_SERVICE_UTM_STORAGE_KEY = "qe_media_service_utm";

export type MediaServiceUtm = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
};

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

function cleanUtm(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().slice(0, 120);
  if (!trimmed) return undefined;
  if (trimmed.includes("@") || trimmed.includes("://")) return undefined;
  return trimmed;
}

export function persistMediaServiceUtm(
  search: string | URLSearchParams,
): MediaServiceUtm {
  if (typeof window === "undefined") return {};
  const params =
    typeof search === "string" ? new URLSearchParams(search) : search;
  const incoming: MediaServiceUtm = {};
  for (const key of UTM_KEYS) {
    const value = cleanUtm(params.get(key));
    if (value) incoming[key] = value;
  }
  try {
    if (Object.keys(incoming).length > 0) {
      window.sessionStorage.setItem(
        MEDIA_SERVICE_UTM_STORAGE_KEY,
        JSON.stringify(incoming),
      );
      return incoming;
    }
    const stored = window.sessionStorage.getItem(MEDIA_SERVICE_UTM_STORAGE_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored) as Record<string, unknown>;
    const out: MediaServiceUtm = {};
    for (const key of UTM_KEYS) {
      const value = cleanUtm(typeof parsed[key] === "string" ? parsed[key] : undefined);
      if (value) out[key] = value;
    }
    return out;
  } catch {
    return incoming;
  }
}
