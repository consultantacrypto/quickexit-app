import { LISTING_TRAFFIC_DEDUP_MS, LISTING_TRAFFIC_UTM_KEYS, sanitizeListingUtmValue } from "./listingTraffic";
import {
  readOrCreateVisitSessionId,
  readVisitUtmFromStore,
  rememberVisitUtm,
} from "./listingTrafficSession";
import type { WalletTrafficEventType, WalletTrafficPlacement } from "./walletTraffic";

const SENT_KEY = "quickexit_wallet_traffic_sent";

type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type WalletMeasureInput = {
  eventType: WalletTrafficEventType;
  placement: WalletTrafficPlacement;
  partner: string | null;
  product: string | null;
  slotIndex: number | null;
};

function browserStore(): KeyValueStore | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "";
}

function utmFromSearch(search: string) {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const utm: Record<string, string> = {};
  for (const key of LISTING_TRAFFIC_UTM_KEYS) {
    const value = sanitizeListingUtmValue(params.get(key));
    if (value) utm[key] = value;
  }
  return utm;
}

function dedupKey(input: WalletMeasureInput): string {
  return [input.eventType, input.placement, input.partner ?? "", input.product ?? "", input.slotIndex ?? ""].join("|");
}

function wasSent(store: KeyValueStore, key: string, now: number): boolean {
  try {
    const raw = store.getItem(SENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    const at = (parsed as Record<string, unknown>)[key];
    return typeof at === "number" && now - at < LISTING_TRAFFIC_DEDUP_MS;
  } catch {
    return false;
  }
}

function markSent(store: KeyValueStore, key: string, now: number): void {
  try {
    const raw = store.getItem(SENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    const next =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? { ...(parsed as Record<string, number>) }
        : {};
    const fresh: Record<string, number> = {};
    for (const [storedKey, at] of Object.entries(next)) {
      if (typeof at === "number" && now - at < LISTING_TRAFFIC_DEDUP_MS) fresh[storedKey] = at;
    }
    fresh[key] = now;
    store.setItem(SENT_KEY, JSON.stringify(fresh));
  } catch {
    // measurement must not break the click
  }
}

function send(body: Record<string, string | number | null>): void {
  const payload = JSON.stringify(body);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/traffic/wallet-measure", blob)) return;
    }
  } catch {
    // fall through to fetch
  }
  void fetch("/api/traffic/wallet-measure", {
    method: "POST",
    credentials: "same-origin",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: payload,
  }).catch(() => {
    // measurement must never surface to the page
  });
}

/** Fire-and-forget. Does not prevent navigation or wait on the network. */
export function reportWalletMeasure(input: WalletMeasureInput): void {
  try {
    const store = browserStore();
    if (!store || typeof window === "undefined") return;
    const sessionId = readOrCreateVisitSessionId(store, createSessionId);
    if (!sessionId) return;
    const now = Date.now();
    const key = dedupKey(input);
    if (wasSent(store, key, now)) return;
    markSent(store, key, now);
    rememberVisitUtm(store, utmFromSearch(window.location.search || ""));
    const utm = readVisitUtmFromStore(store);
    const referrer = typeof document !== "undefined" ? document.referrer : "";
    send({
      event_type: input.eventType,
      placement: input.placement,
      partner: input.partner,
      product: input.product,
      slot_index: input.slotIndex,
      session_id: sessionId,
      utm_source: utm.utm_source ?? null,
      utm_medium: utm.utm_medium ?? null,
      utm_campaign: utm.utm_campaign ?? null,
      utm_content: utm.utm_content ?? null,
      utm_term: utm.utm_term ?? null,
      referrer: referrer || null,
    });
  } catch {
    // never block the page
  }
}
