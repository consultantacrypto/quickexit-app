"use client";

import { trackEvent } from "@/lib/analytics";
import { TECH_OUTBOUND_REL, type TechPublicProduct } from "@/lib/techRecomandatPublic";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

type TechProductCardProps = {
  product: TechPublicProduct;
  placement: "catalog" | "gadgets" | "home";
  variant?: "full" | "compact";
  pendingLabel: string;
  partnerLabel: string;
  ctaLabel: string;
  priceNote?: string;
};

function Placeholder({ brand }: { brand: string }) {
  const initials = brand
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 3)
    .toUpperCase();

  return (
    <div
      className="relative flex h-40 items-end overflow-hidden bg-[#F7F4EC] md:h-44"
      aria-hidden
    >
      <div className="absolute inset-0 bg-[linear-gradient(135deg,#111_0%,#111_42%,#FFD100_42%,#FFD100_48%,#F7F4EC_48%)] opacity-90" />
      <div className="absolute right-4 top-4 h-16 w-16 rounded-full border-[3px] border-black bg-[#FFD100]" />
      <div className="absolute bottom-4 left-4 rounded-xl border-[3px] border-black bg-white px-3 py-2 text-lg font-black tracking-tight text-black shadow-[4px_4px_0_0_rgba(0,0,0,1)]">
        {initials}
      </div>
    </div>
  );
}

export default function TechProductCard({
  product,
  placement,
  variant = "full",
  pendingLabel,
  partnerLabel,
  ctaLabel,
  priceNote,
}: TechProductCardProps) {
  const compact = variant === "compact";

  function onAffiliateClick() {
    if (!product.affiliateUrl) return;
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
      <Placeholder brand={product.brand} />
      <div className={`flex flex-1 flex-col gap-3 ${compact ? "p-4" : "p-5 md:p-6"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border-2 border-black bg-[#FFD100] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-black">
            {partnerLabel}
          </span>
          <span className="text-[11px] font-black uppercase tracking-[0.16em] text-neutral-600">
            {product.brand}
          </span>
        </div>
        <h2 className={`font-black tracking-tight text-black ${compact ? "text-base leading-snug" : "text-xl leading-tight md:text-2xl"}`}>
          {compact ? product.titlu_scurt : product.titlu_ro}
        </h2>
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
        {product.affiliateUrl ? (
          <a
            href={product.affiliateUrl}
            target="_blank"
            rel={TECH_OUTBOUND_REL}
            onClick={onAffiliateClick}
            className={`mt-auto inline-flex min-h-11 items-center justify-center rounded-2xl border-[3px] border-black bg-[#FFD100] px-4 py-3 text-center text-[11px] font-black uppercase tracking-widest text-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition hover:-translate-y-0.5 ${FOCUS}`}
          >
            {ctaLabel}
          </a>
        ) : (
          <span
            className="mt-auto inline-flex min-h-11 items-center justify-center rounded-2xl border-[3px] border-black/30 bg-neutral-100 px-4 py-3 text-center text-[11px] font-black uppercase tracking-widest text-neutral-500"
            aria-disabled="true"
          >
            {pendingLabel}
          </span>
        )}
      </div>
    </article>
  );
}
