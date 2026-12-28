import { getNumberLocale } from "@/lib/i18n/format";
import { getListingPriceAdvantage } from "@/lib/listingPriceAdvantage";
import { getPricingMode, isEvaluatedPricing } from "@/lib/pricingMode";

/** True when value is a finite number strictly greater than zero. */
export function isValidPrice(value: unknown): value is number {
  if (value === null || value === undefined) return false;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0;
}

/** Formats a valid price as `€{localized}`; returns null when invalid or ≤ 0. */
export function formatPriceOrNull(
  value: unknown,
  locale: string = "ro-RO",
): string | null {
  if (!isValidPrice(value)) return null;
  const n = typeof value === "number" ? value : Number(value);
  return `€${n.toLocaleString(locale)}`;
}

export function formatPriceOrNullForAppLocale(
  value: unknown,
  appLocale: string,
): string | null {
  return formatPriceOrNull(value, getNumberLocale(appLocale));
}

/**
 * Original asking price (EUR) shown struck through.
 * Kept only when `details.asked_price` is a finite number strictly above `exit_price`.
 * Numeric strings and other non-numbers are rejected. `exit_price` may be a number
 * or a plain numeric string, because `listings.exit_price` is `numeric`.
 */
export function publicAskedPrice(details: unknown, exitPrice: unknown): number | null {
  if (details === null || typeof details !== "object" || Array.isArray(details)) return null;
  const asked = (details as Record<string, unknown>).asked_price;
  if (typeof asked !== "number" || !Number.isFinite(asked)) return null;
  const exit = comparableExitPrice(exitPrice);
  if (exit == null || !(asked > exit)) return null;
  return asked;
}

function comparableExitPrice(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^[+]?(?:\d+|\d+\.\d+)$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Profit / savings comparison only when both prices are valid and market > exit. */
export function hasValidMarketComparison(
  marketPrice: unknown,
  exitPrice: unknown,
): boolean {
  if (!isValidPrice(marketPrice) || !isValidPrice(exitPrice)) return false;
  return Number(marketPrice) > Number(exitPrice);
}

/**
 * Public pages may receive market_price only when the UI shows that number:
 * struck-through «Preț piață» for evaluated pricing, or a market reference
 * when market_price is above exit_price.
 */
export function hasPublicMarketComparison(listing: {
  details?: unknown;
  market_price?: unknown;
  exit_price?: unknown;
}): boolean {
  if (isEvaluatedPricing(listing.details) && isValidPrice(listing.market_price)) {
    return true;
  }
  return hasValidMarketComparison(listing.market_price, listing.exit_price);
}

export function discountStringForCard(discount: unknown): string {
  const n = Number(discount);
  if (!Number.isFinite(n) || n <= 0) return "0";
  return String(Math.round(n));
}

/** AdCard liquidity score (deal_score / 10); null when missing or non-positive. */
export function dealScoreForCard(dealScore: unknown): number | null {
  const n = Number(dealScore);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n / 10;
}

export function adCardPricingProps(
  item: {
    details?: unknown;
    market_price?: unknown;
    exit_price?: unknown;
    discount?: unknown;
    deal_score?: unknown;
  },
  numberLocale: string,
) {
  const pricingMode = getPricingMode(item.details);
  const isEvaluated = pricingMode === "evaluated";
  const isPriceOnRequest = pricingMode === "price_on_request";
  const onRequestLabel = numberLocale === "en-GB" ? "Price on request" : "Preț la cerere";
  const asked = publicAskedPrice(item.details, item.exit_price);
  const formattedAsked = formatPriceOrNull(asked, numberLocale);
  const marketPrice =
    isEvaluated && hasPublicMarketComparison(item)
      ? (formatPriceOrNull(item.market_price, numberLocale) ?? "")
      : "";
  return {
    marketPrice: formattedAsked ?? marketPrice,
    struckPriceKind: formattedAsked ? ("asked" as const) : ("market" as const),
    exitPrice: isPriceOnRequest
      ? onRequestLabel
      : (formatPriceOrNull(item.exit_price, numberLocale) ?? ""),
    discount:
      asked != null
        ? discountVersusAskedPrice(asked, item.exit_price)
        : isEvaluated
          ? discountStringForCard(item.discount)
          : "0",
    score: null,
  };
}

/** round((1 - exit_price / asked_price) * 100). "0" when the result is not positive. */
function discountVersusAskedPrice(asked: number, exitPrice: unknown): string {
  const exit = typeof exitPrice === "number" ? exitPrice : Number(String(exitPrice).trim());
  if (!Number.isFinite(exit) || asked === 0) return "0";
  const percent = Math.round((1 - exit / asked) * 100);
  if (!Number.isFinite(percent) || percent <= 0) return "0";
  return String(percent);
}

/**
 * Savings shown on the listing page.
 * A valid original asking price replaces the market comparison:
 * savings are asked − exit, the percent reuses `discountVersusAskedPrice`,
 * and `marketReference` is null so the market-reference row stays hidden.
 * Without a valid asked price, the market comparison is unchanged.
 */
export type PublicListingPriceAdvantage = {
  savings: number;
  savingsPercent: number;
  marketReference: number | null;
};

export function publicListingPriceAdvantage(listing: {
  details?: unknown;
  exit_price?: unknown;
  market_price?: unknown;
}): PublicListingPriceAdvantage | null {
  const asked = publicAskedPrice(listing.details, listing.exit_price);
  if (asked != null) {
    const exit = comparableExitPrice(listing.exit_price);
    const savingsPercent = Number(discountVersusAskedPrice(asked, listing.exit_price));
    if (exit == null || !Number.isFinite(savingsPercent) || savingsPercent <= 0) return null;
    const savings = asked - exit;
    if (!(savings > 0)) return null;
    return { savings, savingsPercent, marketReference: null };
  }

  const market = getListingPriceAdvantage(listing);
  if (!market) return null;
  return {
    savings: market.savings,
    savingsPercent: market.savingsPercent,
    marketReference: market.marketPrice,
  };
}

export function formatAdminPriceCell(
  value: unknown,
  locale: string = "ro-RO",
): string {
  return formatPriceOrNull(value, locale) ?? "—";
}
