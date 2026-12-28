"use client";

import { Link } from "@/src/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import ListingMedia from "@/app/components/ListingMedia";
import { listingDetailPath } from "@/src/i18n/paths";
import {
  auctionOfferLineForCard,
  formatAuctionCardTimeLeft,
  formatHighestOfferEURLabel,
  parseListingOfferCount,
  type AuctionCardCopy,
} from "@/utils/auctionListingUi";
import VerifiedQeBadge from "@/app/components/VerifiedQeBadge";

/** Keep a comma-separated place on two lines: break after the comma, not inside either part. */
function locationBreakAfterComma(label: string): string[] {
  const comma = label.indexOf(",");
  if (comma === -1) return [label];
  const head = label.slice(0, comma + 1);
  const tail = label.slice(comma + 1).trim();
  return tail ? [head, tail] : [head];
}

interface AdCardProps {
  id: string;
  title: string;
  image: string;
  /**
   * Phone-width density for a two-per-row grid. From the `md` breakpoint up,
   * the card uses the same spacing and type as every other AdCard.
   */
  compactMobile?: boolean;
  marketPrice: string;
  /** Which caption sits on the struck-through price. Defaults to the market price. */
  struckPriceKind?: "market" | "asked";
  exitPrice: string;
  discount: string;
  score?: number | null;
  type: "urgent" | "extreme" | "standard" | "auction";
  priority?: boolean;
  /** Set on the homepage grid so covers are not left lazy below the fold. */
  imageLoading?: "eager" | "lazy";
  offerCount?: number | null;
  highestOffer?: number | string | null;
  expiresAt?: string | null;
  extraBadges?: string[];
  location?: string | null;
  cryptoAccepted?: boolean;
  catalogOffer?: boolean;
  verifiedQe?: boolean;
}

export default function AdCard({
  id,
  title,
  image,
  compactMobile = false,
  marketPrice,
  struckPriceKind = "market",
  exitPrice,
  discount,
  type,
  priority = false,
  imageLoading,
  offerCount,
  highestOffer,
  expiresAt,
  extraBadges,
  location,
  cryptoAccepted = false,
  catalogOffer = false,
  verifiedQe = false,
}: AdCardProps) {
  const t = useTranslations("AdCard");
  const locale = useLocale();
  const [isFavorite, setIsFavorite] = useState(false);
  const listingHref = listingDetailPath(id);

  const auctionCopy: AuctionCardCopy = useMemo(
    () => ({
      expired: t("auction.expired"),
      closesToday: t("auction.closesToday"),
      closesInOneDay: t("auction.closesInOneDay"),
      closesInDays: (days) => t("auction.closesInDays", { days }),
      firstOffer: t("auction.firstOffer"),
      oneOffer: t("auction.oneOffer"),
      manyOffers: (count) => t("auction.manyOffers", { count }),
    }),
    [t],
  );

  const nOffers = parseListingOfferCount(offerCount ?? null);
  const highestLabel = formatHighestOfferEURLabel(highestOffer ?? null, locale);
  const timeLeft = formatAuctionCardTimeLeft(expiresAt ?? null, auctionCopy);
  const discountNum = Number(discount) || 0;
  const showExtraBadges = Array.isArray(extraBadges) && extraBadges.length > 0;
  const showMarketPrice = marketPrice.trim().length > 0;
  const showExitPrice = exitPrice.trim().length > 0;
  const showAuctionBadge = type === "auction";
  const showDiscountBadge = discountNum > 0;
  const locationLabel = typeof location === "string" ? location.trim() : "";

  return (
    <article
      className={
        compactMobile
          ? "group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-500 ease-out hover:-translate-y-1 hover:border-neutral-300/80 hover:shadow-[0_28px_50px_-16px_rgba(0,0,0,0.22)] md:rounded-3xl"
          : "group relative flex flex-col overflow-hidden rounded-3xl border border-line/70 bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-500 ease-out hover:-translate-y-1 hover:border-neutral-300/80 hover:shadow-[0_28px_50px_-16px_rgba(0,0,0,0.22)]"
      }
    >
      <Link href={listingHref} aria-label={title} className="absolute inset-0 z-[1]" />

      {/* IMAGINEA — eroul cardului */}
      <div className="pointer-events-none relative aspect-[4/3] w-full overflow-hidden">
        <ListingMedia
          src={image}
          alt={title}
          sizes={
            compactMobile
              ? "(max-width: 768px) 50vw, (max-width: 1200px) 50vw, 33vw"
              : "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          }
          priority={priority}
          loading={imageLoading}
          forceCover
          className="absolute inset-0"
          imgClassName="transition-transform duration-[1200ms] ease-out group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/10" />

        {showAuctionBadge ? (
          <span
            className={
              compactMobile
                ? "absolute left-2 top-2 rounded-full border border-white/20 bg-black/55 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-white backdrop-blur-md md:left-4 md:top-4 md:px-3 md:py-1 md:text-[10px] md:tracking-[0.18em]"
                : "absolute left-4 top-4 rounded-full border border-white/20 bg-black/55 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-md"
            }
          >
            {t("type.auction")}
          </span>
        ) : null}

        {showExtraBadges || cryptoAccepted ? (
          <div
            className={
              compactMobile
                ? "absolute bottom-2 left-2 z-[2] flex max-w-[calc(100%-2.15rem)] flex-nowrap gap-1 md:bottom-4 md:left-4 md:max-w-[70%] md:flex-wrap md:gap-1.5"
                : "absolute bottom-4 left-4 z-[2] flex max-w-[70%] flex-wrap gap-1.5"
            }
          >
            {cryptoAccepted ? (
              <span
                className={
                  compactMobile
                    ? "whitespace-nowrap rounded-full border border-black/20 bg-[#FFD100]/95 px-1 py-0.5 text-[7px] font-black uppercase leading-none tracking-normal text-black md:px-2 md:py-0.5 md:text-[8px] md:leading-normal md:tracking-wide"
                    : "rounded-full border border-black/20 bg-[#FFD100]/95 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-black"
                }
              >
                {t("cryptoAccepted")}
              </span>
            ) : null}
            {extraBadges?.map((badge) => (
              <span
                key={badge}
                className="rounded-full border border-black/20 bg-[#FFD100]/95 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-black"
              >
                {badge}
              </span>
            ))}
          </div>
        ) : null}

        {showDiscountBadge ? (
          <span
            className={
              compactMobile
                ? "absolute right-2 top-2 rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold tracking-tight text-ink shadow-[0_4px_14px_rgba(0,0,0,0.18)] md:right-4 md:top-4 md:px-3.5 md:py-1.5 md:text-sm"
                : "absolute right-4 top-4 rounded-full bg-gold px-3.5 py-1.5 text-sm font-bold tracking-tight text-ink shadow-[0_4px_14px_rgba(0,0,0,0.18)]"
            }
          >
            −{discountNum}%
          </span>
        ) : null}

        {/* favorite — subtil, jos-dreapta */}
        <button
          type="button"
          onClick={() => setIsFavorite(!isFavorite)}
          aria-label={
            isFavorite ? t("favoriteRemove", { title }) : t("favoriteAdd", { title })
          }
          aria-pressed={isFavorite}
          className={
            compactMobile
              ? "pointer-events-auto absolute bottom-1.5 right-1.5 z-[2] flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 md:bottom-4 md:right-4 md:h-10 md:w-10"
              : "pointer-events-auto absolute bottom-4 right-4 z-[2] flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70"
          }
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill={isFavorite ? "currentColor" : "none"}
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className={compactMobile ? "h-3.5 w-3.5 md:h-5 md:w-5" : "h-5 w-5"}
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
            />
          </svg>
        </button>
      </div>

      {/* CONȚINUT */}
      <div
        className={
          compactMobile
            ? "pointer-events-none relative z-[1] flex min-w-0 flex-1 flex-col gap-2 px-2 py-2.5 md:gap-5 md:px-5 md:py-7 lg:p-7"
            : "pointer-events-none relative z-[1] flex flex-1 flex-col gap-5 p-7"
        }
      >
        <div className={compactMobile ? "min-w-0" : undefined}>
          {catalogOffer ? (
            <p className={compactMobile ? "mb-1.5 md:mb-2" : "mb-2"}>
              <span
                className={
                  compactMobile
                    ? "inline-block rounded-md border-2 border-black bg-[#FFD100] px-1.5 py-0.5 text-[8px] font-black uppercase tracking-[0.08em] text-black md:px-2 md:text-[10px] md:tracking-[0.14em]"
                    : "inline-block rounded-md border-2 border-black bg-[#FFD100] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-black"
                }
              >
                {t("catalogOffer")}
              </span>
            </p>
          ) : null}
          {verifiedQe ? (
            <p className={compactMobile ? "mb-1.5 md:mb-2" : "mb-2"}>
              <VerifiedQeBadge />
            </p>
          ) : null}
          <h3
            className={
              compactMobile
                ? "line-clamp-4 min-h-[5.4em] text-[12px] font-semibold leading-[1.35] tracking-tight text-ink md:line-clamp-3 md:min-h-[4.125em] md:text-base md:leading-snug lg:line-clamp-3 lg:min-h-[4.125em] lg:text-[18px] lg:leading-[1.375] lg:text-pretty"
                : "line-clamp-2 text-lg font-semibold leading-snug tracking-tight text-ink"
            }
          >
            {title}
          </h3>
          <p
            className={
              compactMobile
                ? "mt-1 flex min-h-[1rem] items-start gap-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted md:mt-2 md:min-h-[1.25rem] md:items-center md:gap-1.5 md:text-[11px] md:tracking-[0.14em]"
                : "mt-2 flex min-h-[1.25rem] items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted"
            }
          >
            {locationLabel ? (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className={compactMobile ? "h-3 w-3 shrink-0 md:h-3.5 md:w-3.5" : "h-3.5 w-3.5 shrink-0"}
                  aria-hidden
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
                  />
                </svg>
                <span
                  className={
                    compactMobile
                      ? "min-w-0 flex-1 line-clamp-2 min-h-[2.5em] whitespace-normal normal-case tracking-normal md:min-h-0 lg:line-clamp-1 lg:truncate"
                      : "truncate normal-case tracking-normal"
                  }
                >
                  {compactMobile
                    ? locationBreakAfterComma(locationLabel).map((piece, index) => (
                        <span key={`${piece}-${index}`} className="inline-block whitespace-nowrap">
                          {index > 0 ? " " : ""}
                          {piece}
                        </span>
                      ))
                    : locationLabel}
                </span>
              </>
            ) : (
              <span className="invisible select-none">&nbsp;</span>
            )}
          </p>
        </div>

        {type === "auction" && (
          <div className="space-y-1 text-[11px] font-medium leading-tight text-muted">
            <p>{auctionOfferLineForCard(nOffers, auctionCopy)}</p>
            {highestLabel ? (
              <p>
                {t("highestOffer")}: {highestLabel}
              </p>
            ) : null}
            {timeLeft ? <p>{timeLeft}</p> : null}
          </div>
        )}

        {/* PREȚ — bloc curat, mult aer */}
        <div
          className={
            compactMobile
              ? "mt-auto flex min-w-0 flex-row items-end justify-between gap-1.5 border-t border-line/60 pt-2 md:gap-2 md:pt-5"
              : "mt-auto flex items-end justify-between border-t border-line/60 pt-5"
          }
        >
          <div className={compactMobile ? "min-w-0" : undefined}>
            {showMarketPrice ? (
              <p
                className={
                  compactMobile
                    ? "text-[9px] font-medium uppercase leading-tight tracking-wide text-muted md:text-[11px] md:leading-normal md:tracking-wider"
                    : "text-[11px] font-medium uppercase tracking-wider text-muted"
                }
              >
                {t(struckPriceKind === "asked" ? "askedPrice" : "marketPrice")}:{" "}
                <span className="line-through decoration-neutral-300">{marketPrice}</span>
              </p>
            ) : null}
            {showExitPrice ? (
              <p
                className={
                  compactMobile
                    ? `shrink-0 whitespace-nowrap text-[15px] font-bold leading-tight tracking-tight text-ink md:text-[28px] md:leading-none ${showMarketPrice ? "mt-1" : ""}`
                    : `text-[28px] font-bold leading-none tracking-tight text-ink ${showMarketPrice ? "mt-1" : ""}`
                }
              >
                {exitPrice}
              </p>
            ) : null}
          </div>
          <span
            className={
              compactMobile
                ? "inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.08em] text-ink transition-colors group-hover:text-gold-deep md:text-[11px] md:tracking-[0.2em]"
                : "inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink transition-colors group-hover:text-gold-deep"
            }
          >
            {t("details")}
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </span>
        </div>
      </div>
    </article>
  );
}
