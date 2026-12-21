/**
 * Included marketplace listing entitlement for a paid Servicii Media order.
 * Reuses canonical listing packages from lib/pricing.ts. Never charges a second
 * listing fee. Never grants from browser state.
 */

import { getListingPackageById, type ListingPackageId } from "@/lib/pricing";
import type { MediaServicePackageId } from "@/lib/media-packages";

export const MEDIA_SERVICE_LISTING_ENTITLEMENT_STATUSES = [
  "granted",
  "awaiting_authorization",
  "declined",
  "associated",
  "published",
  "extended",
  "manual_review",
  "blocked_moderation",
  "activation_failed",
  "revalidation_required",
  "revoked",
  "suspended",
] as const;
export type MediaServiceListingEntitlementStatus =
  (typeof MEDIA_SERVICE_LISTING_ENTITLEMENT_STATUSES)[number];

export type MediaListingSnapshot = {
  id: string;
  user_id: string | null;
  status: string;
  sale_strategy: string | null;
  expires_at: string | null;
  asset_key?: string | null;
};

export type MediaServiceListingEntitlement = {
  id: string;
  request_id: string;
  customer_user_id: string | null;
  media_package: MediaServicePackageId;
  listing_package: "economy" | "urgent" | "custom" | null;
  duration_days: number | null;
  status: MediaServiceListingEntitlementStatus;
  listing_id: string | null;
  listing_url: string | null;
  campaign_url: string | null;
  included_in_media_bundle: true;
  additional_charge_ron: 0;
  publication_authorized: boolean;
  period_starts_at: string | null;
  expires_at: string | null;
  last_error: string | null;
};

export function listingPackageForMediaPackage(
  mediaPackage: MediaServicePackageId,
): { listingPackage: "economy" | "urgent" | "custom"; durationDays: number | null; referenceRon: number | null } {
  if (mediaPackage === "esential") {
    const pkg = getListingPackageById("economy");
    return { listingPackage: "economy", durationDays: pkg?.activeDuration.value ?? 30, referenceRon: pkg?.priceRon ?? 99 };
  }
  if (mediaPackage === "accelerare") {
    const pkg = getListingPackageById("urgent");
    return { listingPackage: "urgent", durationDays: pkg?.activeDuration.value ?? 60, referenceRon: pkg?.priceRon ?? 179 };
  }
  return { listingPackage: "custom", durationDays: null, referenceRon: null };
}

export function canGrantListingEntitlement(paymentStatus: string | null | undefined): boolean {
  return paymentStatus === "paid";
}

export function buildGrantedEntitlement(params: {
  requestId: string;
  mediaPackage: MediaServicePackageId;
  customerUserId?: string | null;
}): Omit<MediaServiceListingEntitlement, "id"> {
  const mapped = listingPackageForMediaPackage(params.mediaPackage);
  return {
    request_id: params.requestId,
    customer_user_id: params.customerUserId ?? null,
    media_package: params.mediaPackage,
    listing_package: mapped.listingPackage,
    duration_days: mapped.durationDays,
    status: mapped.listingPackage === "custom" ? "manual_review" : "awaiting_authorization",
    listing_id: null,
    listing_url: null,
    campaign_url: null,
    included_in_media_bundle: true,
    additional_charge_ron: 0,
    publication_authorized: false,
    period_starts_at: null,
    expires_at: null,
    last_error: null,
  };
}

export function campaignDestinationUrl(listingUrl: string, requestId: string): string {
  const url = new URL(listingUrl);
  url.searchParams.set("utm_source", "quickexit_media");
  url.searchParams.set("utm_medium", "organic");
  url.searchParams.set("utm_campaign", "media_bundle");
  url.searchParams.set("utm_content", requestId.slice(0, 8));
  return url.toString();
}

function packageRank(packageId: string | null | undefined): number {
  if (packageId === "urgent") return 3;
  if (packageId === "economy") return 2;
  if (packageId === "standard") return 1;
  if (packageId === "auction") return 4;
  return 0;
}

export function associateListingToEntitlement(params: {
  entitlement: MediaServiceListingEntitlement;
  listing: MediaListingSnapshot;
  actorUserId: string;
  nowIso: string;
}):
  | { ok: true; entitlement: MediaServiceListingEntitlement; listingPatch?: { expires_at: string } }
  | { ok: false; code: string } {
  const { entitlement, listing, actorUserId, nowIso } = params;
  if (entitlement.status === "declined" || entitlement.status === "revoked") {
    return { ok: false, code: "entitlement_closed" };
  }
  if (!listing.user_id || listing.user_id !== actorUserId) {
    return { ok: false, code: "unauthorized_listing" };
  }
  if (entitlement.customer_user_id && entitlement.customer_user_id !== actorUserId) {
    return { ok: false, code: "unauthorized_customer" };
  }
  if (listing.sale_strategy === "auction" || listing.status === "auction") {
    return {
      ok: true,
      entitlement: {
        ...entitlement,
        customer_user_id: actorUserId,
        listing_id: listing.id,
        status: "manual_review",
        last_error: "active_auction_manual_review",
      },
    };
  }
  if (listing.status === "rejected" || listing.status === "moderation_rejected") {
    return {
      ok: true,
      entitlement: {
        ...entitlement,
        customer_user_id: actorUserId,
        listing_id: listing.id,
        status: "blocked_moderation",
        last_error: "moderation_rejected",
      },
    };
  }
  const expired =
    listing.status === "expired" ||
    (listing.expires_at != null && Date.parse(listing.expires_at) <= Date.parse(nowIso));
  if (expired) {
    return {
      ok: true,
      entitlement: {
        ...entitlement,
        customer_user_id: actorUserId,
        listing_id: listing.id,
        status: "revalidation_required",
        last_error: "expired_listing_requires_revalidation",
      },
    };
  }

  const entitledRank = packageRank(entitlement.listing_package);
  const currentRank = packageRank(listing.sale_strategy);
  const preserveHigher = currentRank > entitledRank;
  let listingPatch: { expires_at: string } | undefined;
  if (listing.status === "active" && entitlement.duration_days && listing.expires_at) {
    const base = new Date(listing.expires_at);
    base.setDate(base.getDate() + entitlement.duration_days);
    listingPatch = { expires_at: base.toISOString() };
  }

  return {
    ok: true,
    listingPatch,
    entitlement: {
      ...entitlement,
      customer_user_id: actorUserId,
      listing_id: listing.id,
      listing_package: preserveHigher
        ? entitlement.listing_package
        : entitlement.listing_package,
      status: listing.status === "active" ? "extended" : "associated",
      last_error: preserveHigher ? "preserved_higher_tier" : null,
    },
  };
}

export function authorizePublication(
  entitlement: MediaServiceListingEntitlement,
): MediaServiceListingEntitlement {
  if (entitlement.status === "declined" || entitlement.status === "revoked") return entitlement;
  return { ...entitlement, publication_authorized: true, status: entitlement.status === "awaiting_authorization" ? "granted" : entitlement.status };
}

export function declinePublication(
  entitlement: MediaServiceListingEntitlement,
): MediaServiceListingEntitlement {
  return {
    ...entitlement,
    publication_authorized: false,
    status: "declined",
    listing_id: null,
    listing_url: null,
    campaign_url: null,
  };
}

export function publishIncludedListing(params: {
  entitlement: MediaServiceListingEntitlement;
  listingUrl: string;
  nowIso: string;
  moderationRejected?: boolean;
  activationFailed?: boolean;
}):
  | { ok: true; entitlement: MediaServiceListingEntitlement }
  | { ok: false; code: string } {
  const { entitlement, listingUrl, nowIso } = params;
  if (!entitlement.publication_authorized) return { ok: false, code: "publication_not_authorized" };
  if (entitlement.status === "declined") return { ok: false, code: "declined" };
  if (params.moderationRejected) {
    return {
      ok: true,
      entitlement: { ...entitlement, status: "blocked_moderation", last_error: "moderation_rejected" },
    };
  }
  if (params.activationFailed) {
    return {
      ok: true,
      entitlement: { ...entitlement, status: "activation_failed", last_error: "activation_failed" },
    };
  }
  const start = new Date(nowIso);
  const expires = new Date(start);
  if (entitlement.duration_days) expires.setDate(expires.getDate() + entitlement.duration_days);
  return {
    ok: true,
    entitlement: {
      ...entitlement,
      status: "published",
      listing_url: listingUrl,
      campaign_url: campaignDestinationUrl(listingUrl, entitlement.request_id),
      period_starts_at: nowIso,
      expires_at: entitlement.duration_days ? expires.toISOString() : null,
      last_error: null,
    },
  };
}

export function retryFailedActivation(
  entitlement: MediaServiceListingEntitlement,
): MediaServiceListingEntitlement {
  if (entitlement.status !== "activation_failed") return entitlement;
  return { ...entitlement, status: "associated", last_error: null };
}

export function revokeEntitlementOnRefund(
  entitlement: MediaServiceListingEntitlement,
): MediaServiceListingEntitlement {
  if (entitlement.status === "published" || entitlement.status === "extended") {
    return { ...entitlement, status: "suspended", last_error: "refund_or_cancel_review" };
  }
  return { ...entitlement, status: "revoked", last_error: "refund_or_cancel" };
}

export function detectDuplicateAsset(params: {
  existing: MediaListingSnapshot[];
  ownerId: string;
  assetKey: string;
}): MediaListingSnapshot | null {
  return (
    params.existing.find(
      (row) => row.user_id === params.ownerId && row.asset_key === params.assetKey,
    ) ?? null
  );
}

export function isHigherTierListing(packageId: string | null | undefined): boolean {
  return packageRank(packageId) > packageRank("economy");
}

export type { ListingPackageId };
