import {
  offerUtmForInsert,
  type OfferAttributionFields,
  type OfferUtm,
} from "@/lib/offerAttribution";

export type ListingOfferInsertError = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

/**
 * True when PostgREST/Postgres rejected the insert because `listing_offers.utm`
 * is not in the schema yet. Other failures must surface unchanged.
 */
const OFFER_ATTRIBUTION_COLUMNS = [
  "utm",
  "attribution_first",
  "attribution_last",
  "heard_from",
  "heard_from_detail",
] as const;

export function isMissingOfferUtmColumnError(
  error: ListingOfferInsertError | null | undefined,
): boolean {
  if (!error) return false;
  const code = String(error.code ?? "");
  const message = `${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`.toLowerCase();
  if (!OFFER_ATTRIBUTION_COLUMNS.some((column) => message.includes(column))) return false;
  if (code === "PGRST204" || code === "42703") return true;
  return (
    message.includes("schema cache") ||
    message.includes("could not find") ||
    message.includes("does not exist") ||
    message.includes("undefined column")
  );
}

/** Column set written next to the offer. Null values are omitted so the payload stays minimal. */
export function offerAttributionColumns(
  fields: OfferAttributionFields | null | undefined,
): Record<string, unknown> {
  if (!fields) return {};
  const out: Record<string, unknown> = {};
  if (fields.utm) out.utm = fields.utm;
  if (fields.attribution_first) out.attribution_first = fields.attribution_first;
  if (fields.attribution_last) out.attribution_last = fields.attribution_last;
  if (fields.heard_from) out.heard_from = fields.heard_from;
  if (fields.heard_from_detail) out.heard_from_detail = fields.heard_from_detail;
  return out;
}

/**
 * `attribution` may be the legacy UTM-only object or the full OfferAttributionFields.
 * A schema that lacks any attribution column falls back to the bare row, so the offer is never lost.
 */
export async function insertListingOfferRow(
  insert: (row: Record<string, unknown>) => Promise<{ error: ListingOfferInsertError | null }>,
  row: Record<string, unknown>,
  attribution: OfferUtm | OfferAttributionFields | null | undefined,
): Promise<{ error: ListingOfferInsertError | null }> {
  const extra = isOfferAttributionFields(attribution)
    ? offerAttributionColumns(attribution)
    : (() => {
        const payload = offerUtmForInsert(attribution);
        return payload ? { utm: payload } : {};
      })();
  if (Object.keys(extra).length === 0) return insert(row);
  const first = await insert({ ...row, ...extra });
  if (first.error && isMissingOfferUtmColumnError(first.error)) {
    return insert(row);
  }
  return first;
}

function isOfferAttributionFields(
  value: OfferUtm | OfferAttributionFields | null | undefined,
): value is OfferAttributionFields {
  return Boolean(value && typeof value === "object" && "heard_from" in value);
}
