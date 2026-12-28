import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";
import { PRODUCTION_SITE_URL } from "@/lib/siteUrl";
import {
  isTechCatalogVisible,
  techCatalogForPage,
  techCategoriesForPage,
} from "@/lib/techRecomandat";
import { techCatalogPageCopy } from "@/lib/techRecomandatCopy";
import { buildTechCatalogJsonLd } from "@/lib/techRecomandatJsonLd";
import TechCatalog from "./TechCatalog";
import {
  TechCatalogAeo,
  TechCatalogComparison,
  TechCatalogFaq,
  TechCatalogHero,
  TechCatalogRelated,
} from "./TechCatalogSeo";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export const revalidate = 3600;

export function generateStaticParams() {
  return [{ locale: "ro" }, { locale: "en" }];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const loc = resolvePageLocale(locale);
  const copy = techCatalogPageCopy(loc);

  return buildPageMetadata({
    locale: loc,
    title: copy.metadataTitle,
    description: copy.metadataDescription,
    path: "/tech-recomandat",
  });
}

export default async function TechRecomandatPage({ params }: PageProps) {
  const { locale } = await params;
  const loc = resolvePageLocale(locale);
  setRequestLocale(loc);

  if (!isTechCatalogVisible()) {
    notFound();
  }

  const copy = techCatalogPageCopy(loc);
  const products = techCatalogForPage(copy.localeTag);
  const categories = techCategoriesForPage(copy.localeTag);
  const jsonLd = buildTechCatalogJsonLd(loc, products, PRODUCTION_SITE_URL);

  return (
    <div className="min-h-screen bg-[#F7F4EC] font-sans text-black selection:bg-[#FFD100]/40">
      {jsonLd.map((payload) => (
        <script
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(payload) }}
          key={String(payload["@type"])}
          type="application/ld+json"
        />
      ))}
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-10 md:px-8 md:pt-14">
        <TechCatalogHero locale={loc} />
        <TechCatalogAeo locale={loc} />
        <TechCatalogComparison locale={loc} products={products} />
        <TechCatalog
          products={products}
          categories={categories}
          locale={loc}
          heading={copy.catalogHeading}
          filterAll={copy.filterAll}
          partnerLabel={copy.partnerLabel}
          officialLabel={copy.officialLabel}
          emagLabel={copy.emagLabel}
          ctaBrand={copy.ctaBrand}
          ctaEmag={copy.ctaEmag}
          priceNote={copy.priceNote}
        />
        <TechCatalogFaq locale={loc} />
        <TechCatalogRelated locale={loc} />
      </div>
    </div>
  );
}
