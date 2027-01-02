import {
  ATTRIBUTION_UTM_KEYS,
  readUrlAttribution,
  getAttribution,
  type AttributionData,
} from "@/lib/analytics";
import { readVisitSessionUtm, VISIT_SESSION_STORAGE_KEY } from "@/lib/listingTrafficSession";

export const OFFER_UTM_KEYS = ATTRIBUTION_UTM_KEYS;

export type OfferUtm = Partial<Record<(typeof OFFER_UTM_KEYS)[number], string>>;

/** URL values win. Stored first-touch fills only the keys missing from the URL. */
export function mergeOfferUtm(
  urlUtm: AttributionData | null | undefined,
  storedUtm: AttributionData | null | undefined,
): OfferUtm {
  const out: OfferUtm = {};
  for (const key of OFFER_UTM_KEYS) {
    const value = urlUtm?.[key] || storedUtm?.[key];
    if (typeof value === "string" && value.length > 0) out[key] = value;
  }
  return out;
}

/**
 * Attribution to persist on a listing offer.
 * The live URL wins. This-tab visit UTMs fill gaps from the Shorts landing.
 * Consent-gated first-touch storage is only the last fallback.
 */
export function resolveOfferAttribution(): OfferUtm {
  return mergeOfferUtm(
    mergeOfferUtm(readUrlAttribution(), readVisitSessionUtm()),
    getAttribution(),
  );
}

export function offerUtmForInsert(utm: OfferUtm | null | undefined): OfferUtm | null {
  const merged = mergeOfferUtm(utm, {});
  return Object.keys(merged).length > 0 ? merged : null;
}

export type ViewingAttribution = {
  utm: OfferUtm | null;
  attribution_first: OfferUtm | null;
  attribution_last: OfferUtm | null;
  heard_from: string | null;
};

/** Same sources as a listing offer: live URL, this-tab visit, then stored first touch. */
export function resolveViewingAttribution(): ViewingAttribution {
  const attributionFirst = offerUtmForInsert(getAttribution());
  const attributionLast = offerUtmForInsert(mergeOfferUtm(readUrlAttribution(), readVisitSessionUtm()));
  const utm = offerUtmForInsert(resolveOfferAttribution());
  const heardFrom =
    attributionLast?.utm_source || attributionFirst?.utm_source || utm?.utm_source || null;
  return {
    utm,
    attribution_first: attributionFirst,
    attribution_last: attributionLast,
    heard_from: heardFrom,
  };
}

/**
 * Attribution attached to Stripe checkout. Same sources as a listing view.
 * Storage or URL failures return null so payment still starts.
 */
export function resolveCheckoutAttribution(): ViewingAttribution | null {
  try {
    // Same derivation as a listing offer: heard_from is always filled
    // (utm_source, else external referrer host, else "direct"), and the last touch
    // carries referrer_host / heard_basis so payments without UTM still have a source.
    const fields = resolveOfferSubmitAttribution(null);
    return {
      utm: fields.utm,
      attribution_first: fields.attribution_first,
      attribution_last: fields.attribution_last,
      heard_from: fields.heard_from || null,
    };
  } catch {
    return null;
  }
}

/** Self-reported answers to "Cum ai aflat de QuickExit?". Stored in listing_offers.heard_from. */
export const OFFER_HEARD_FROM_OPTIONS = [
  "youtube",
  "tiktok",
  "instagram",
  "facebook",
  "x",
  "google",
  "friend",
  "other",
] as const;

export type OfferHeardFromOption = (typeof OFFER_HEARD_FROM_OPTIONS)[number];

export function isOfferHeardFromOption(value: unknown): value is OfferHeardFromOption {
  return typeof value === "string" && (OFFER_HEARD_FROM_OPTIONS as readonly string[]).includes(value);
}

export type OfferHeardBasis = "self" | "utm" | "referrer" | "direct";

export type OfferAttributionInput = {
  urlUtm?: AttributionData | null;
  visitUtm?: AttributionData | null;
  storedUtm?: AttributionData | null;
  /** document.referrer. Only the host is kept. */
  referrer?: string | null;
  /** Current host, to ignore internal navigation. */
  ownHost?: string | null;
  /** Visit session id from sessionStorage, when the tab already has one. */
  sessionId?: string | null;
  landingPath?: string | null;
  /** Value picked in the offer form, if any. */
  selfReported?: string | null;
};

export type OfferAttributionFields = {
  utm: OfferUtm | null;
  attribution_first: Record<string, string> | null;
  attribution_last: Record<string, string> | null;
  heard_from: string;
  heard_from_detail: string | null;
};

const REFERRER_HOST_RE = /^[a-z0-9.-]{1,80}$/;
const SESSION_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const LANDING_PATH_RE = /^\/[A-Za-z0-9._\-/]{0,118}$/;

/** Host of an external referrer. Returns null for empty, invalid, or same-site referrers. */
export function referrerHost(referrer: string | null | undefined, ownHost?: string | null): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    if (!REFERRER_HOST_RE.test(host)) return null;
    const own = (ownHost ?? "").toLowerCase().replace(/^www\./, "");
    if (own && host === own) return null;
    return host;
  } catch {
    return null;
  }
}

/**
 * Everything persisted for a listing offer, with a value in `heard_from` even for
 * direct or organic visits (precedence: self-reported, utm_source, referrer host, "direct").
 * Pure: callers pass browser values in. Keys are bounded and sanitized; no free text.
 */
export function buildOfferAttributionFields(input: OfferAttributionInput): OfferAttributionFields {
  const first = offerUtmForInsert(input.storedUtm);
  const last = offerUtmForInsert(mergeOfferUtm(input.urlUtm, input.visitUtm));
  const utm = offerUtmForInsert(mergeOfferUtm(mergeOfferUtm(input.urlUtm, input.visitUtm), input.storedUtm));
  const host = referrerHost(input.referrer, input.ownHost);

  const lastRecord: Record<string, string> = { ...(last ?? {}) };
  if (host) lastRecord.referrer_host = host;
  if (input.sessionId && SESSION_ID_RE.test(input.sessionId)) lastRecord.session_id = input.sessionId;
  if (input.landingPath && LANDING_PATH_RE.test(input.landingPath)) lastRecord.landing_path = input.landingPath;

  let basis: OfferHeardBasis = "direct";
  let heardFrom = "direct";
  const self = isOfferHeardFromOption(input.selfReported) ? input.selfReported : null;
  const utmSource = last?.utm_source || first?.utm_source || utm?.utm_source || null;
  if (self) {
    heardFrom = self;
    basis = "self";
  } else if (utmSource) {
    heardFrom = utmSource;
    basis = "utm";
  } else if (host) {
    heardFrom = host;
    basis = "referrer";
  }
  lastRecord.heard_basis = basis;

  return {
    utm,
    attribution_first: first ? { ...first } : null,
    attribution_last: lastRecord,
    heard_from: heardFrom.slice(0, 80),
    // When the buyer answers, keep the machine-derived channel next to it for cross-checks.
    heard_from_detail: self && utmSource ? `utm:${utmSource}`.slice(0, 200) : null,
  };
}

/** Browser wrapper around buildOfferAttributionFields. Safe on the server (returns direct). */
export function resolveOfferSubmitAttribution(selfReported?: string | null): OfferAttributionFields {
  const hasWindow = typeof window !== "undefined";
  let sessionId: string | null = null;
  try {
    sessionId = hasWindow ? window.sessionStorage.getItem(VISIT_SESSION_STORAGE_KEY) : null;
  } catch {
    sessionId = null;
  }
  return buildOfferAttributionFields({
    urlUtm: readUrlAttribution(),
    visitUtm: readVisitSessionUtm(),
    storedUtm: getAttribution(),
    referrer: typeof document !== "undefined" ? document.referrer : null,
    ownHost: hasWindow ? window.location.hostname : null,
    sessionId,
    landingPath: hasWindow ? window.location.pathname : null,
    selfReported,
  });
}
