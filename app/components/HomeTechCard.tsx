"use client";

import TechProductCard from "@/app/[locale]/tech-recomandat/TechProductCard";
import type { TechPublicProduct } from "@/lib/techRecomandatPublic";

type HomeTechCardProps = {
  product: TechPublicProduct;
  partnerLabel: string;
  officialLabel: string;
  emagLabel: string;
  ctaLabel: string;
};

export default function HomeTechCard({
  product,
  partnerLabel,
  officialLabel,
  emagLabel,
  ctaLabel,
}: HomeTechCardProps) {
  return (
    <TechProductCard
      product={product}
      placement="home"
      variant="compact"
      partnerLabel={partnerLabel}
      officialLabel={officialLabel}
      emagLabel={emagLabel}
      ctaLabel={ctaLabel}
    />
  );
}
