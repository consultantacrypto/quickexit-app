"use client";

import { trackEvent } from "@/lib/analytics";
import {
  TECH_OFFICIAL_REL,
  TECH_OUTBOUND_REL,
  type TechPublicProduct,
} from "@/lib/techRecomandatPublic";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

type TechProductCardProps = {
  product: TechPublicProduct;
  placement: "catalog" | "gadgets" | "home";
  variant?: "full" | "compact";
  headingLevel?: "h2" | "h3";
  imagePriority?: boolean;
  partnerLabel: string;
  officialLabel: string;
  emagLabel: string;
  ctaLabel: string;
  priceNote?: string;
};

export default function TechProductCard({
  product,
  placement,
  variant = "full",
  headingLevel = "h2",
  imagePriority = false,
  partnerLabel,
  officialLabel,
  emagLabel,
  ctaLabel,
  priceNote,
}: TechProductCardProps) {
  const compact = variant === "compact";
  const HeadingTag = headingLevel;
  const badge = product.isAffiliate
    ? partnerLabel
    : product.ctaStore === "emag"
      ? emagLabel
      : officialLabel;
  const rel = product.isAffiliate ? TECH_OUTBOUND_REL : TECH_OFFICIAL_REL;

  function onOutboundClick() {
    if (!product.isAffiliate) return;
    trackEvent("affiliate_click", {
      product_id: product.id,
      product_slug: product.slug,
      brand: product.brand,
      affiliate_network: product.affiliateNetwork,
      placement,
    });
  }

  return (
    <article
      id={product.slug}
      className="flex min-w-0 scroll-mt-28 flex-col overflow-hidden rounded-[1.75rem] border-[3px] border-black bg-white text-black shadow-[6px_6px_0_0_rgba(0,0,0,1)]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F7F4EC]">
        <img
          src={product.imagineUrl}
          alt={product.titlu_scurt}
          width={800}
          height={600}
          loading={imagePriority ? "eager" : "lazy"}
          fetchPriority={imagePriority ? "high" : "auto"}
          className="h-full w-full object-contain"
        />
      </div>
      <div className={`flex flex-1 flex-col gap-3 ${compact ? "p-4" : "p-5 md:p-6"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border-2 border-black bg-[#FFD100] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-black">
            {badge}
          </span>
          <span className="text-[11px] font-black uppercase tracking-[0.16em] text-neutral-600">
            {product.brand}
          </span>
        </div>
        <HeadingTag className={`font-black tracking-tight text-black ${compact ? "text-base leading-snug" : "text-xl leading-tight md:text-2xl"}`}>
          {compact ? product.titlu_scurt : product.titlu_ro}
        </HeadingTag>
        {!compact ? (
          <>
            <p className="text-sm font-medium leading-relaxed text-neutral-700">{product.descriere_card_ro}</p>
            <ul className="space-y-1.5 text-sm font-semibold text-neutral-800">
              {product.specificatii_cheie.map((spec) => (
                <li key={spec} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FFD100] ring-2 ring-black" aria-hidden />
                  <span>{spec}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="text-2xl font-black tracking-tight text-black">{product.pret_formatat}</p>
        {!compact && priceNote ? (
          <p className="text-[11px] font-medium leading-relaxed text-neutral-600">{priceNote}</p>
        ) : null}
        <a
          href={product.outboundUrl}
          target="_blank"
          rel={rel}
          onClick={onOutboundClick}
          className={`mt-auto inline-flex min-h-11 items-center justify-center rounded-2xl border-[3px] border-black bg-[#FFD100] px-4 py-3 text-center text-[11px] font-black uppercase tracking-widest text-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition hover:-translate-y-0.5 ${FOCUS}`}
        >
          {ctaLabel}
        </a>
      </div>
    </article>
  );
}
