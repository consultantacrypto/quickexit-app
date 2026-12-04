/**
 * Server-only helpers for public listing payloads.
 *
 * Detects real-estate listings imported from the real-estate partner and
 * prepares the public DTO: schedule-viewing CTA flag, stripped source
 * fields, market_price only for a real comparison, and rewritten image URLs.
 * Do not import this module from Client
 * Components — the source markers must not ship in the public JS bundle.
 */
import { isPubliclyAvailableStatus } from "@/lib/listingInventory";
import { hasPublicMarketComparison, publicAskedPrice } from "@/lib/listingPrice";

export const PUBLIC_LISTING_MEDIA_PREFIX = "/media/listings";

const PARTNER_SOURCE_KEYS = [
  "partner",
  "partner_url",
  "partner_listing_id",
  "price_set_by",
] as const;

/** Partner list prices copied into details (e.g. source_partner_ro_eur). */
const SOURCE_PARTNER_PRICE_KEY_RE = /^source_partner_.*(?:price|eur|ron|usd)$/i;

function isSourcePartnerPriceField(key: string): boolean {
  return SOURCE_PARTNER_PRICE_KEY_RE.test(key);
}

/** Filename prefix used by the real-estate partner import (e.g. ang-barbu2-….jpg). */
const PARTNER_IMAGE_NAME_RE = /(?:^|\/)ang[-_][^/?#]*/i;
const PARTNER_HOST_RE = /(?:^|\/\/|\.)angluxury(?:\.|$)/i;
const PARTNER_NAME_RE = /^\s*ang(?:\s+luxury)?\s*$/i;
const PARTNER_TEXT_RE = /angluxury|\bang\s+luxury\b/i;

const LISTING_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PublicListingPayloadFields = {
  id?: unknown;
  category?: unknown;
  title?: unknown;
  description?: unknown;
  details?: unknown;
  images?: unknown;
  status?: unknown;
  is_seed?: unknown;
  availability_status?: unknown;
  scheduleViewingCta?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function isPublicListingId(value: unknown): value is string {
  return typeof value === "string" && LISTING_ID_RE.test(value.trim());
}

export function isRealEstateListingCategory(category: unknown): boolean {
  const value = text(category).trim().toLowerCase();
  if (!value) return false;
  return value.includes("imobil") || value.includes("real estate") || value.includes("real-estate");
}

function listingImageUrls(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return images.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function listingImageLooksLikePartnerSource(url: string): boolean {
  const raw = url.trim();
  if (!raw) return false;
  return PARTNER_IMAGE_NAME_RE.test(raw) || PARTNER_HOST_RE.test(raw) || PARTNER_TEXT_RE.test(raw);
}

function detailsLookLikePartnerSource(details: unknown): boolean {
  if (!isRecord(details)) return false;
  if (PARTNER_NAME_RE.test(text(details.partner))) return true;
  const partnerUrl = text(details.partner_url);
  if (partnerUrl && (PARTNER_HOST_RE.test(partnerUrl) || PARTNER_TEXT_RE.test(partnerUrl))) {
    return true;
  }
  // Any remaining source field that names the partner.
  for (const key of PARTNER_SOURCE_KEYS) {
    const value = details[key];
    if (typeof value === "string" && (PARTNER_NAME_RE.test(value) || PARTNER_TEXT_RE.test(value))) {
      return true;
    }
  }
  return false;
}

export function isImportedRealEstatePartnerListing(listing: {
  category?: unknown;
  details?: unknown;
  images?: unknown;
}): boolean {
  if (!isRealEstateListingCategory(listing.category)) return false;
  if (detailsLookLikePartnerSource(listing.details)) return true;
  return listingImageUrls(listing.images).some(listingImageLooksLikePartnerSource);
}

export function shouldRewritePublicListingImages(listing: {
  category?: unknown;
  details?: unknown;
  images?: unknown;
}): boolean {
  if (isImportedRealEstatePartnerListing(listing)) return true;
  if (detailsLookLikePartnerSource(listing.details)) return true;
  return listingImageUrls(listing.images).some(listingImageLooksLikePartnerSource);
}

export function publicListingMediaPath(listingId: string, index: number): string {
  return `${PUBLIC_LISTING_MEDIA_PREFIX}/${listingId}/${index}`;
}

export function parsePublicListingMediaIndex(raw: string | undefined): number | null {
  if (typeof raw !== "string" || !/^[0-9]{1,3}$/.test(raw)) return null;
  const index = Number.parseInt(raw, 10);
  if (!Number.isInteger(index) || index < 0 || index > 99) return null;
  return index;
}

export function redactPublicText(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (PARTNER_NAME_RE.test(trimmed) || PARTNER_HOST_RE.test(trimmed)) return "";
  if (!PARTNER_TEXT_RE.test(value) && !PARTNER_IMAGE_NAME_RE.test(value)) return value;
  return value
    .replace(/https?:\/\/(?:www\.)?angluxury\.[^\s"'<>\\]+/gi, "")
    .replace(/angluxury(?:\.[a-z]{2,})?/gi, "")
    .replace(/\bang\s+luxury\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function sanitizePublicDetails(details: unknown): unknown {
  if (details == null) return details;
  if (Array.isArray(details)) {
    return details.map((item) => sanitizePublicDetails(item));
  }
  if (!isRecord(details)) {
    return redactPublicText(details);
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details)) {
    if ((PARTNER_SOURCE_KEYS as readonly string[]).includes(key)) continue;
    if (isSourcePartnerPriceField(key)) continue;
    if (typeof value === "string") {
      const redacted = redactPublicText(value);
      if (redacted === "") continue;
      out[key] = redacted;
      continue;
    }
    out[key] = sanitizePublicDetails(value);
  }
  return out;
}

/**
 * `details.asked_price` is the owner's original asking price in EUR.
 * It stays on the public payload only when it is a finite number above exit_price.
 */
function retainPublicAskedPrice(details: unknown, exitPrice: unknown): unknown {
  if (!isRecord(details) || !Object.prototype.hasOwnProperty.call(details, "asked_price")) {
    return details;
  }
  const asked = publicAskedPrice(details, exitPrice);
  if (asked == null) {
    const rest = { ...details };
    delete rest.asked_price;
    return rest;
  }
  if (details.asked_price === asked) return details;
  return { ...details, asked_price: asked };
}

function rewriteListingImages(listingId: string, images: unknown, rewrite: boolean): unknown {
  if (!Array.isArray(images)) return images;
  if (!rewrite || !isPublicListingId(listingId)) return images;
  return images.map((item, index) => {
    if (typeof item !== "string" || !item.trim()) return item;
    if (!listingImageLooksLikePartnerSource(item) && !rewrite) return item;
    return publicListingMediaPath(listingId, index);
  });
}

export function toPublicListingPayload<T extends PublicListingPayloadFields>(row: T): T & {
  scheduleViewingCta: boolean;
} {
  const listingId = isPublicListingId(row.id) ? row.id.trim() : "";
  const scheduleViewingCta = isImportedRealEstatePartnerListing(row);
  const rewriteImages = shouldRewritePublicListingImages(row);
  const next = {
    ...row,
    title: redactPublicText(row.title) ?? row.title,
    description: redactPublicText(row.description) ?? row.description,
    details: retainPublicAskedPrice(
      sanitizePublicDetails(row.details),
      "exit_price" in row ? (row as { exit_price?: unknown }).exit_price : undefined,
    ),
    images: rewriteListingImages(listingId, row.images, rewriteImages),
    scheduleViewingCta,
  };
  if (
    Object.prototype.hasOwnProperty.call(row, "market_price") &&
    !hasPublicMarketComparison(row)
  ) {
    return { ...next, market_price: null };
  }
  return next;
}

export function toPublicListingPayloads<T extends PublicListingPayloadFields>(
  rows: T[] | null | undefined,
): Array<T & { scheduleViewingCta: boolean }> {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => toPublicListingPayload(row));
}

export function isAllowedPublicListingImageSource(
  rawUrl: string,
  allowed: { supabaseOrigin: string | null; r2Host: string | null },
): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (allowed.supabaseOrigin) {
    try {
      const origin = new URL(allowed.supabaseOrigin);
      if (
        host === origin.hostname.toLowerCase() &&
        (url.pathname.startsWith("/storage/v1/object/public/listings/") ||
          url.pathname.startsWith("/storage/v1/render/image/public/listings/"))
      ) {
        return true;
      }
    } catch {
      // ignore malformed env
    }
  }
  if (allowed.r2Host && host === allowed.r2Host.toLowerCase()) {
    return url.pathname.length > 1;
  }
  return false;
}

export function isPubliclyServableListing(row: {
  status?: unknown;
  is_seed?: unknown;
  availability_status?: unknown;
}): boolean {
  if (row.status !== "active") return false;
  if (row.is_seed === true) return false;
  return isPubliclyAvailableStatus(row.availability_status);
}
