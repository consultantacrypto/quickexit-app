import {
  ATTRIBUTION_UTM_KEYS,
  readUrlAttribution,
  getAttribution,
  type AttributionData,
} from "@/lib/analytics";
import { readVisitSessionUtm } from "@/lib/listingTrafficSession";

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
