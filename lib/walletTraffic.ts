/**
 * Anonymous measurement for the wallets page and the homepage wallet band.
 * No IP, no user agent, no email, no name, and no affiliate URL.
 * The route inserts with the service role. Callers always answer 204.
 */

import {
  LISTING_TRAFFIC_DEDUP_MS,
  LISTING_TRAFFIC_UTM_KEYS,
  isVisitSessionId,
  listingTrafficWriteAllowed,
  sanitizeListingReferrer,
  sanitizeListingUtmValue,
  type ListingTrafficUtm,
} from "./listingTraffic";

export const MAX_WALLET_TRAFFIC_BODY_BYTES = 2_048;
export const WALLET_TRAFFIC_DEDUP_MS = LISTING_TRAFFIC_DEDUP_MS;

export const WALLET_TRAFFIC_EVENT_TYPES = ["view", "click", "code_copy"] as const;
export const WALLET_TRAFFIC_PLACEMENTS = ["wallets_page", "home_band"] as const;

export type WalletTrafficEventType = (typeof WALLET_TRAFFIC_EVENT_TYPES)[number];
export type WalletTrafficPlacement = (typeof WALLET_TRAFFIC_PLACEMENTS)[number];

export type WalletTrafficEvent = {
  eventType: WalletTrafficEventType;
  product: string | null;
  partner: string | null;
  placement: WalletTrafficPlacement;
  slotIndex: number | null;
  sessionId: string;
  utm: ListingTrafficUtm;
  referrer: string | null;
};

export type WalletTrafficInsert = {
  event_type: WalletTrafficEventType;
  product: string | null;
  partner: string | null;
  placement: WalletTrafficPlacement;
  slot_index: number | null;
  session_id: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  referrer: string | null;
};

export type WalletTrafficStore = {
  findRecent(filter: {
    sessionId: string;
    eventType: WalletTrafficEventType;
    product: string | null;
    partner: string | null;
    placement: WalletTrafficPlacement;
    slotIndex: number | null;
    sinceIso: string;
  }): Promise<{ found: boolean; error: boolean }>;
  insert(row: WalletTrafficInsert): Promise<{ error: boolean }>;
};

const PARTNER_RE = /^[a-z0-9-]{1,40}$/;
const PRODUCT_RE = /^[a-z0-9-]{1,80}$/;

function readUtm(source: Record<string, unknown>): ListingTrafficUtm {
  const utm: ListingTrafficUtm = {};
  for (const key of LISTING_TRAFFIC_UTM_KEYS) {
    const value = sanitizeListingUtmValue(source[key]);
    if (value) utm[key] = value;
  }
  return utm;
}

function readSlug(value: unknown, pattern: RegExp): string | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!pattern.test(trimmed)) return undefined;
  return trimmed;
}

function readSlot(value: unknown): number | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  if (value < 0 || value > 40) return undefined;
  return value;
}

export function parseWalletTrafficBody(
  raw: unknown,
): { ok: true; event: WalletTrafficEvent } | { ok: false; reason: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "invalid_body" };
  }
  const body = raw as Record<string, unknown>;
  const eventType = body.event_type;
  if (eventType !== "view" && eventType !== "click" && eventType !== "code_copy") {
    return { ok: false, reason: "invalid_event" };
  }
  const placement = body.placement;
  if (placement !== "wallets_page" && placement !== "home_band") {
    return { ok: false, reason: "invalid_placement" };
  }
  if (!isVisitSessionId(body.session_id)) {
    return { ok: false, reason: "invalid_session" };
  }

  const partner = readSlug(body.partner, PARTNER_RE);
  if (partner === undefined) return { ok: false, reason: "invalid_partner" };
  const product = readSlug(body.product, PRODUCT_RE);
  if (product === undefined) return { ok: false, reason: "invalid_product" };
  const slotIndex = readSlot(body.slot_index);
  if (slotIndex === undefined) return { ok: false, reason: "invalid_slot" };

  if (eventType === "view") {
    if (partner || product || slotIndex != null) {
      return { ok: false, reason: "invalid_view" };
    }
  } else if (!partner) {
    return { ok: false, reason: "missing_partner" };
  }

  return {
    ok: true,
    event: {
      eventType,
      product,
      partner,
      placement,
      slotIndex,
      sessionId: body.session_id,
      utm: readUtm(body),
      referrer: sanitizeListingReferrer(body.referrer),
    },
  };
}

export function toWalletTrafficInsert(event: WalletTrafficEvent): WalletTrafficInsert {
  return {
    event_type: event.eventType,
    product: event.product,
    partner: event.partner,
    placement: event.placement,
    slot_index: event.slotIndex,
    session_id: event.sessionId,
    utm_source: event.utm.utm_source ?? null,
    utm_medium: event.utm.utm_medium ?? null,
    utm_campaign: event.utm.utm_campaign ?? null,
    utm_content: event.utm.utm_content ?? null,
    utm_term: event.utm.utm_term ?? null,
    referrer: event.referrer,
  };
}

export function walletTrafficWriteAllowed(env: {
  vercelEnv?: string | null;
  supabaseUrl?: string | null;
}): boolean {
  return listingTrafficWriteAllowed(env);
}

export async function recordWalletTrafficEvent(
  store: WalletTrafficStore,
  event: WalletTrafficEvent,
  now: Date = new Date(),
): Promise<"inserted" | "duplicate" | "failed"> {
  const sinceIso = new Date(now.getTime() - WALLET_TRAFFIC_DEDUP_MS).toISOString();
  let recent = { found: false, error: false };
  try {
    recent = await store.findRecent({
      sessionId: event.sessionId,
      eventType: event.eventType,
      product: event.product,
      partner: event.partner,
      placement: event.placement,
      slotIndex: event.slotIndex,
      sinceIso,
    });
  } catch {
    recent = { found: false, error: true };
  }
  if (recent.found) return "duplicate";
  try {
    const inserted = await store.insert(toWalletTrafficInsert(event));
    return inserted.error ? "failed" : "inserted";
  } catch {
    return "failed";
  }
}
