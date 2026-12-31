import { parseAvailabilityStatus } from "@/lib/listingInventory";

export const LISTING_BACKORDER_AVAILABILITY = "https://schema.org/BackOrder";

const IMPORT_ORDER_RE =
  /disponibil la comanda|import la comanda|se aduce la comanda/;

export type ListingImportAvailabilityInput = {
  status?: unknown;
  availability_status?: unknown;
  expires_at?: unknown;
  title?: unknown;
  description?: unknown;
  details?: unknown;
};

function foldListingText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function textLooksLikeImportOrder(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  return IMPORT_ORDER_RE.test(foldListingText(value));
}

function detailsRecord(details: unknown): Record<string, unknown> | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  return details as Record<string, unknown>;
}

function importFieldLooksLikeImportOrder(details: unknown): boolean {
  const record = detailsRecord(details);
  if (!record) return false;

  if (textLooksLikeImportOrder(record.delivery_status)) return true;
  if (typeof record.delivery_status === "string" && foldListingText(record.delivery_status).includes("import")) {
    return true;
  }

  const importField = record.import;
  if (typeof importField === "string") {
    const folded = foldListingText(importField);
    return textLooksLikeImportOrder(importField) || folded.includes("import");
  }
  if (importField && typeof importField === "object" && !Array.isArray(importField)) {
    return Object.values(importField as Record<string, unknown>).some((value) => {
      if (typeof value !== "string") return false;
      const folded = foldListingText(value);
      return textLooksLikeImportOrder(value) || folded.includes("import");
    });
  }
  return false;
}

export function listingLooksLikeImportOrder(listing: ListingImportAvailabilityInput | null | undefined): boolean {
  if (!listing) return false;
  if (importFieldLooksLikeImportOrder(listing.details)) return true;
  if (textLooksLikeImportOrder(listing.title) || textLooksLikeImportOrder(listing.description)) return true;

  const record = detailsRecord(listing.details);
  if (!record) return false;
  return (
    textLooksLikeImportOrder(record.location) ||
    textLooksLikeImportOrder(record.locatie) ||
    textLooksLikeImportOrder(record.zona)
  );
}

export function listingIsActiveAvailableOffer(
  listing: ListingImportAvailabilityInput | null | undefined,
  now = Date.now(),
): boolean {
  if (!listing) return false;
  if (listing.status != null && listing.status !== "" && listing.status !== "active") return false;
  if (parseAvailabilityStatus(listing.availability_status) !== "available") return false;
  if (listing.expires_at == null || listing.expires_at === "") return false;
  const expires = new Date(String(listing.expires_at));
  if (Number.isNaN(expires.getTime())) return false;
  return expires.getTime() > now;
}

export function listingImportBackOrderAvailability(
  listing: ListingImportAvailabilityInput | null | undefined,
  now = Date.now(),
): string | null {
  if (!listingLooksLikeImportOrder(listing)) return null;
  if (!listingIsActiveAvailableOffer(listing, now)) return null;
  return LISTING_BACKORDER_AVAILABILITY;
}
