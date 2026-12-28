"use client";

import { useEffect, useMemo, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { formatTechCta } from "@/lib/techRecomandatCopy";
import type { TechPublicProduct } from "@/lib/techRecomandatPublic";
import TechProductCard from "./TechProductCard";

type TechCatalogProps = {
  products: TechPublicProduct[];
  categories: string[];
  locale: string;
  heading: string;
  filterAll: string;
  partnerLabel: string;
  officialLabel: string;
  emagLabel: string;
  ctaBrand: string;
  ctaEmag: string;
  priceNote: string;
};

export default function TechCatalog({
  products,
  categories,
  locale,
  heading,
  filterAll,
  partnerLabel,
  officialLabel,
  emagLabel,
  ctaBrand,
  ctaEmag,
  priceNote,
}: TechCatalogProps) {
  const [active, setActive] = useState("all");

  useEffect(() => {
    trackEvent("tech_catalog_view", { locale });
  }, [locale]);

  const visible = useMemo(() => {
    if (active === "all") return products;
    return products.filter((item) => item.categorie === active);
  }, [active, products]);

  return (
    <section>
      <h2 className="mb-6 text-2xl font-black uppercase italic tracking-tight text-black md:text-3xl">
        {heading}
      </h2>
      <div className="mb-8 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActive("all")}
          className={`rounded-xl border-2 border-black px-4 py-2 text-[11px] font-black uppercase tracking-widest ${
            active === "all" ? "bg-black text-[#FFD100]" : "bg-white text-black"
          }`}
        >
          {filterAll}
        </button>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setActive(category)}
            className={`rounded-xl border-2 border-black px-4 py-2 text-[11px] font-black uppercase tracking-widest ${
              active === category ? "bg-black text-[#FFD100]" : "bg-white text-black"
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((product, index) => (
          <TechProductCard
            key={product.id}
            product={product}
            placement="catalog"
            headingLevel="h3"
            imagePriority={index < 3}
            partnerLabel={partnerLabel}
            officialLabel={officialLabel}
            emagLabel={emagLabel}
            ctaLabel={
              product.ctaStore === "emag" ? ctaEmag : formatTechCta(ctaBrand, product.brand)
            }
            priceNote={priceNote}
          />
        ))}
      </div>
    </section>
  );
}
