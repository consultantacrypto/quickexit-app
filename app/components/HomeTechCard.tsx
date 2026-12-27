"use client";

import TechProductCard from "@/app/[locale]/tech-recomandat/TechProductCard";
import type { TechPublicProduct } from "@/lib/techRecomandatPublic";

type HomeTechCardProps = {
  product: TechPublicProduct;
  pendingLabel: string;
  partnerLabel: string;
  ctaLabel: string;
};

export default function HomeTechCard({
  product,
  pendingLabel,
  partnerLabel,
  ctaLabel,
}: HomeTechCardProps) {
  return (
    <TechProductCard
      product={product}
      placement="home"
      variant="compact"
      pendingLabel={pendingLabel}
      partnerLabel={partnerLabel}
      ctaLabel={ctaLabel}
    />
  );
}
