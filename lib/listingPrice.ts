import { getNumberLocale } from "@/lib/i18n/format";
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
  return {
    marketPrice:
      isEvaluated && hasPublicMarketComparison(item)
        ? (formatPriceOrNull(item.market_price, numberLocale) ?? "")
        : "",
    exitPrice: isPriceOnRequest
      ? onRequestLabel
      : (formatPriceOrNull(item.exit_price, numberLocale) ?? ""),
    discount: isEvaluated ? discountStringForCard(item.discount) : "0",
    score: null,
  };
}

export function formatAdminPriceCell(
  value: unknown,
  locale: string = "ro-RO",
): string {
  return formatPriceOrNull(value, locale) ?? "—";
}
