/**
 * Optional UTM attribution on Stripe Checkout Session metadata.
 * Pure and server-safe. Missing or invalid input never throws.
 *
 * Stripe metadata values are strings of at most 500 characters.
 * attribution_first / attribution_last are JSON objects the payment ledger parses.
 * heard_from is plain text: the ledger reads it with optionalText, not JSON.parse.
 * Personal data, click IDs, and unknown keys are dropped.
 */

import {
  LISTING_TRAFFIC_UTM_KEYS,
  sanitizeListingUtmValue,
} from "@/lib/listingTraffic";

/** Stripe metadata value limit. Exceeding it makes session creation fail. */
export const STRIPE_METADATA_VALUE_MAX = 500;

/** Matches payments.heard_from / the ledger's optionalText cap. */
export const CHECKOUT_HEARD_FROM_MAX = 80;

const UTM_KEYS = LISTING_TRAFFIC_UTM_KEYS;

export type CheckoutTouch = Partial<Record<(typeof UTM_KEYS)[number], string>>;

/**
 * One first- or last-touch object. Whitelist UTM keys only.
 * Uses the same value rules as listing traffic (trim, 120 chars, no email, URL, or click id).
 */
export function sanitizeAttribution(input: unknown): CheckoutTouch | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const source = input as Record<string, unknown>;
  const out: CheckoutTouch = {};
  for (const key of UTM_KEYS) {
    const raw = source[key];
    if (typeof raw !== "string") continue;
    const value = sanitizeListingUtmValue(raw);
    if (!value) continue;
    out[key] = value;
  }
  return UTM_KEYS.some((key) => out[key]) ? out : null;
}

function sanitizeHeardFrom(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = sanitizeListingUtmValue(input);
  if (!value) return null;
  return value.slice(0, CHECKOUT_HEARD_FROM_MAX);
}

/**
 * Shorten lower-priority UTM values until JSON.stringify fits in 500 characters.
 * The serialized text is never sliced, so the result stays valid JSON.
 * Returns null when nothing safe fits — callers omit the metadata key.
 */
function fitStripeAttributionJson(record: CheckoutTouch | null): string | null {
  if (!record) return null;
  const keys = UTM_KEYS.filter((key) => record[key]);
  if (keys.length === 0) return null;
  const values = keys.map((key) => record[key] as string);

  // Each step removes at least one character. 5 × 120 is the longest sanitized payload.
  for (let step = 0; step < 600; step++) {
    const current: Record<string, string> = {};
    for (let i = 0; i < keys.length; i++) {
      const value = values[i];
      if (value) current[keys[i]] = value;
    }
    if (Object.keys(current).length === 0) return null;
    const encoded = JSON.stringify(current);
    if (encoded.length <= STRIPE_METADATA_VALUE_MAX) return encoded;

    let target = -1;
    let targetLen = -1;
    for (let i = 0; i < values.length; i++) {
      const len = values[i]?.length ?? 0;
      if (len > 0 && len >= targetLen) {
        target = i;
        targetLen = len;
      }
    }
    if (target < 0) return null;
    const over = encoded.length - STRIPE_METADATA_VALUE_MAX;
    const nextLen = targetLen - Math.max(1, over);
    values[target] = nextLen > 0 ? values[target]!.slice(0, nextLen) : "";
  }
  return null;
}

function assignMetadata(out: Record<string, string>, key: string, value: string | null): void {
  if (!value) return;
  if (value.length > STRIPE_METADATA_VALUE_MAX) return;
  out[key] = value;
}

/**
 * Body field `attribution` from resolveViewingAttribution():
 * `{ attribution_first, attribution_last, heard_from }`.
 * Unknown keys (email, phone, name, utm blob, click ids) are ignored.
 */
export function checkoutAttributionMetadata(input: unknown): Record<string, string> {
  try {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    const source = input as Record<string, unknown>;
    const out: Record<string, string> = {};
    assignMetadata(
      out,
      "attribution_first",
      fitStripeAttributionJson(sanitizeAttribution(source.attribution_first)),
    );
    assignMetadata(
      out,
      "attribution_last",
      fitStripeAttributionJson(sanitizeAttribution(source.attribution_last)),
    );
    assignMetadata(out, "heard_from", sanitizeHeardFrom(source.heard_from));
    return out;
  } catch {
    return {};
  }
}
