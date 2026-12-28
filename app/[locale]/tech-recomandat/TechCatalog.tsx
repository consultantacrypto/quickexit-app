"use client";

import { useEffect, useMemo, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  TECH_AFFILIATE_DISCLOSURE_RO,
  TECH_PRICE_NOTE_RO,
  type TechPublicProduct,
} from "@/lib/techRecomandatPublic";
import TechProductCard from "./TechProductCard";

type TechCatalogProps = {
  products: TechPublicProduct[];
  categories: string[];
  locale: string;
};

export default function TechCatalog({ products, categories, locale }: TechCatalogProps) {
  const [active, setActive] = useState("all");

  useEffect(() => {
    trackEvent("tech_catalog_view", { locale });
  }, [locale]);

  const visible = useMemo(() => {
    if (active === "all") return products;
    return products.filter((item) => item.categorie === active);
  }, [active, products]);

  return (
    <div className="min-h-screen bg-[#F7F4EC] font-sans text-black selection:bg-[#FFD100]/40">
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-10 md:px-8 md:pt-14">
        <section className="mb-10 rounded-[2rem] border-[3px] border-black bg-black p-8 text-white shadow-[10px_10px_0_0_#FFD100] md:p-12">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-[#FFD100]/90 md:text-[11px]">
            Catalog
          </p>
          <h1 className="mt-5 text-3xl font-black uppercase italic leading-[1.05] tracking-tight md:text-5xl">
            Tech & Roboți recomandați
          </h1>
          <p className="mt-6 max-w-3xl text-sm font-medium leading-relaxed text-neutral-200 md:text-base">
            {TECH_AFFILIATE_DISCLOSURE_RO}
          </p>
        </section>

        <div className="mb-8 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActive("all")}
            className={`rounded-xl border-2 border-black px-4 py-2 text-[11px] font-black uppercase tracking-widest ${
              active === "all" ? "bg-black text-[#FFD100]" : "bg-white text-black"
            }`}
          >
            Toate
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
          {visible.map((product) => (
            <TechProductCard
              key={product.id}
              product={product}
              placement="catalog"
              partnerLabel="Link partener"
              officialLabel="Pagină oficială"
              emagLabel="Ofertă eMAG"
              ctaLabel={
                product.ctaStore === "emag"
                  ? "Vezi produsul pe eMAG"
                  : `Vezi produsul la ${product.brand}`
              }
              priceNote={TECH_PRICE_NOTE_RO}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
