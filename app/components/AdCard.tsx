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

interface AdCardProps {
  id: string;
  title: string;
  image: string;
  marketPrice: string;
  /** Which caption sits on the struck-through price. Defaults to the market price. */
  struckPriceKind?: "market" | "asked";
  exitPrice: string;
  discount: string;
  score?: number | null;
  type: "urgent" | "extreme" | "standard" | "auction";
  priority?: boolean;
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
  marketPrice,
  struckPriceKind = "market",
  exitPrice,
  discount,
  type,
  priority = false,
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
    <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-line/70 bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-500 ease-out hover:-translate-y-1 hover:border-neutral-300/80 hover:shadow-[0_28px_50px_-16px_rgba(0,0,0,0.22)]">
      <Link href={listingHref} aria-label={title} className="absolute inset-0 z-[1]" />

      {/* IMAGINEA — eroul cardului */}
      <div className="pointer-events-none relative aspect-[4/3] w-full overflow-hidden">
        <ListingMedia
          src={image}
          alt={title}
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          priority={priority}
          forceCover
          className="absolute inset-0"
          imgClassName="transition-transform duration-[1200ms] ease-out group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/10" />

        {showAuctionBadge ? (
          <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-black/55 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-md">
            {t("type.auction")}
          </span>
        ) : null}

        {showExtraBadges || cryptoAccepted ? (
          <div className="absolute bottom-4 left-4 z-[2] flex max-w-[70%] flex-wrap gap-1.5">
            {cryptoAccepted ? (
              <span className="rounded-full border border-black/20 bg-[#FFD100]/95 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-black">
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
          <span className="absolute right-4 top-4 rounded-full bg-gold px-3.5 py-1.5 text-sm font-bold tracking-tight text-ink shadow-[0_4px_14px_rgba(0,0,0,0.18)]">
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
          className="pointer-events-auto absolute bottom-4 right-4 z-[2] flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill={isFavorite ? "currentColor" : "none"}
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
            className="h-5 w-5"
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
      <div className="pointer-events-none relative z-[1] flex flex-1 flex-col gap-5 p-7">
        <div>
          {catalogOffer ? (
            <p className="mb-2">
              <span className="inline-block rounded-md border-2 border-black bg-[#FFD100] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-black">
                {t("catalogOffer")}
              </span>
            </p>
          ) : null}
          {verifiedQe ? (
            <p className="mb-2">
              <VerifiedQeBadge />
            </p>
          ) : null}
          <h3 className="line-clamp-2 text-lg font-semibold leading-snug tracking-tight text-ink">
            {title}
          </h3>
          <p className="mt-2 flex min-h-[1.25rem] items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
            {locationLabel ? (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  className="h-3.5 w-3.5 shrink-0"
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
                <span className="truncate normal-case tracking-normal">{locationLabel}</span>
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
        <div className="mt-auto flex items-end justify-between border-t border-line/60 pt-5">
          <div>
            {showMarketPrice ? (
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                {t(struckPriceKind === "asked" ? "askedPrice" : "marketPrice")}:{" "}
                <span className="line-through decoration-neutral-300">{marketPrice}</span>
              </p>
            ) : null}
            {showExitPrice ? (
              <p
                className={`text-[28px] font-bold leading-none tracking-tight text-ink ${showMarketPrice ? "mt-1" : ""}`}
              >
                {exitPrice}
              </p>
            ) : null}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink transition-colors group-hover:text-gold-deep">
            {t("details")}
            <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
          </span>
        </div>
      </div>
    </article>
  );
}
