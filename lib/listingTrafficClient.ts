import {
  LISTING_TRAFFIC_UTM_KEYS,
  hasListingUtm,
  isListingTrafficClickType,
  parseListingPath,
  sanitizeListingUtmValue,
  type ListingTrafficClickType,
  type ListingTrafficConversion,
  type ListingTrafficUtm,
} from "@/lib/listingTraffic";
import {
  markVisitSent,
  readOrCreateVisitSessionId,
  readVisitUtmFromStore,
  rememberVisitUtm,
  wasVisitSentRecently,
} from "@/lib/listingTrafficSession";

function browserStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function utmFromSearch(search: string): ListingTrafficUtm {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const utm: ListingTrafficUtm = {};
  for (const key of LISTING_TRAFFIC_UTM_KEYS) {
    const value = sanitizeListingUtmValue(params.get(key));
    if (value) utm[key] = value;
  }
  return utm;
}

function mergedUtm(store: Storage, search: string): ListingTrafficUtm {
  const urlUtm = utmFromSearch(search);
  const stored = readVisitUtmFromStore(store);
  const utm: ListingTrafficUtm = {};
  for (const key of LISTING_TRAFFIC_UTM_KEYS) {
    const value = urlUtm[key] || stored[key];
    if (value) utm[key] = value;
  }
  return utm;
}

function queueUnloadBeacon(payload: string): boolean {
  try {
    const beacon = globalThis.navigator?.sendBeacon;
    if (typeof beacon !== "function" || typeof Blob === "undefined") return false;
    return beacon(
      "/api/traffic/listing-visit",
      new Blob([payload], { type: "application/json" }),
    );
  } catch {
    return false;
  }
}

function sendListingTraffic(
  body: Record<string, string | null>,
  transport: "fetch" | "unload" = "fetch",
): void {
  const payload = JSON.stringify(body);
  // tel: moves the page to the dialer. sendBeacon is queued for that unload;
  // fetch with keepalive remains the path for every other event.
  if (transport === "unload" && queueUnloadBeacon(payload)) return;
  void fetch("/api/traffic/listing-visit", {
    method: "POST",
    credentials: "same-origin",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: payload,
  }).catch(() => {
    // measurement must never surface to the page
  });
}

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "";
}

export function reportListingPageview(): void {
  try {
    const store = browserStore();
    if (!store || typeof window === "undefined") return;
    const utm = utmFromSearch(window.location.search || "");
    const listing = parseListingPath(window.location.pathname);
    if (!listing) return;
    if (hasListingUtm(utm)) rememberVisitUtm(store, utm);
    const sessionId = readOrCreateVisitSessionId(store, createSessionId);
    if (!sessionId) return;
    const now = Date.now();
    if (wasVisitSentRecently(store, "pageview", listing.path, null, now)) return;
    markVisitSent(store, "pageview", listing.path, null, now);
    const referrer = typeof document !== "undefined" ? document.referrer : "";
    sendListingTraffic({
      event_type: "pageview",
      conversion: null,
      session_id: sessionId,
      path: listing.path,
      utm_source: utm.utm_source ?? null,
      utm_medium: utm.utm_medium ?? null,
      utm_campaign: utm.utm_campaign ?? null,
      utm_content: utm.utm_content ?? null,
      utm_term: utm.utm_term ?? null,
      referrer: referrer || null,
    });
  } catch {
    // never block rendering
  }
}

export function reportListingTrafficLead(conversion: ListingTrafficConversion): void {
  try {
    const store = browserStore();
    if (!store || typeof window === "undefined") return;
    const listing = parseListingPath(window.location.pathname);
    if (!listing) return;
    const utm = mergedUtm(store, window.location.search || "");
    if (!hasListingUtm(utm)) return;
    const sessionId = readOrCreateVisitSessionId(store, createSessionId);
    if (!sessionId) return;
    const now = Date.now();
    if (wasVisitSentRecently(store, "lead", listing.path, conversion, now)) return;
    markVisitSent(store, "lead", listing.path, conversion, now);
    sendListingTraffic({
      event_type: "lead",
      conversion,
      session_id: sessionId,
      path: listing.path,
      utm_source: utm.utm_source ?? null,
      utm_medium: utm.utm_medium ?? null,
      utm_campaign: utm.utm_campaign ?? null,
      utm_content: utm.utm_content ?? null,
      utm_term: utm.utm_term ?? null,
      referrer: null,
    });
  } catch {
    // never block the form result
  }
}

/**
 * Fire-and-forget CTA click. Same session and 10-minute dedupe as a pageview.
 * UTM is included when the URL or the tab already has it, and omitted otherwise.
 * listingIdOrPath is only a listing path override; it is never copied into the body.
 */
export function reportListingTrafficClick(
  type: ListingTrafficClickType,
  listingIdOrPath?: string,
): void {
  try {
    if (!isListingTrafficClickType(type)) return;
    const store = browserStore();
    if (!store || typeof window === "undefined") return;
    const current = parseListingPath(window.location.pathname);
    const explicit = listingIdOrPath ? parseListingPath(listingIdOrPath) : null;
    const listing = explicit ?? current;
    if (!listing) return;
    const utm = mergedUtm(store, window.location.search || "");
    const sessionId = readOrCreateVisitSessionId(store, createSessionId);
    if (!sessionId) return;
    const now = Date.now();
    if (wasVisitSentRecently(store, type, listing.path, null, now)) return;
    markVisitSent(store, type, listing.path, null, now);
    sendListingTraffic({
      event_type: type,
      conversion: null,
      session_id: sessionId,
      path: listing.path,
      utm_source: utm.utm_source ?? null,
      utm_medium: utm.utm_medium ?? null,
      utm_campaign: utm.utm_campaign ?? null,
      utm_content: utm.utm_content ?? null,
      utm_term: utm.utm_term ?? null,
      referrer: null,
    }, type === "phone_click" ? "unload" : "fetch");
  } catch {
    // never block navigation or opening a modal
  }
}
