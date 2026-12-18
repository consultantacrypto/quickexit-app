/**
 * Seller timing promise for package selection and checkout.
 * Public listing pages use the short buyer badge plus a discreet seller CTA.
 * Copy lives in messages/{ro,en}.json. listingShowsSocialPromo decides
 * whether a public listing shows that buyer badge.
 */

import { isCatalogOffer } from "@/lib/listingInventory";
import {
  isAuctionSaleStrategy,
  parseListingSalePackageId,
} from "@/lib/listingSaleStrategy";

export const SOCIAL_PROMO_BADGE_RO = "Promovat pe YouTube, TikTok, Instagram și X";

export const SOCIAL_PROMO_BADGE_EN = "Promoted on YouTube, TikTok, Instagram and X";

export const SOCIAL_PROMO_SELLER_CTA_RO =
  "Vrei și tu anunțul promovat? Listează pe quickexit.ro";

export const SOCIAL_PROMO_SELLER_CTA_EN =
  "Want your listing promoted too? List it on quickexit.ro";

export const SOCIAL_PROMO_PROMISE_RO =
  "Anunțul tău apare pe YouTube, TikTok, Instagram și X în cel mult o oră de la plată (între 08:00 și 22:00). Dacă plătești noaptea, apare până la 09:00 dimineața.";

export const SOCIAL_PROMO_PROMISE_EN =
  "Your listing appears on YouTube, TikTok, Instagram and X within one hour of payment (between 08:00 and 22:00). If you pay at night, it appears by 09:00 in the morning.";

function detailsRecord(details: unknown): Record<string, unknown> | null {
  if (!details || typeof details !== "object" || Array.isArray(details)) return null;
  return details as Record<string, unknown>;
}

export function listingShowsSocialPromo(listing: {
  status?: string | null;
  is_seed?: boolean | null;
  sale_strategy?: string | null;
  listing_kind?: string | null;
  details?: unknown;
}): boolean {
  if (listing.is_seed === true) return false;
  if (listing.status !== "active") return false;
  if (isCatalogOffer(listing.listing_kind)) return false;
  const details = detailsRecord(listing.details);
  if (details && details.stripe_fulfillment && typeof details.stripe_fulfillment === "object") {
    return true;
  }
  if (parseListingSalePackageId(listing.sale_strategy)) return true;
  if (parseListingSalePackageId(details?.package)) return true;
  if (isAuctionSaleStrategy(listing.sale_strategy)) return true;
  return false;
}
