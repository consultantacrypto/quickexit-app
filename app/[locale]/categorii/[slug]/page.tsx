import type { Metadata } from "next";
import {
  getCategoryMetadataCopy,
  getUnavailableCategoryMetadata,
} from "@/lib/pageMetadataCopy";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";
import { getSiteUrl } from "@/lib/siteUrl";
import { supabase } from "@/lib/supabase";
import { PUBLIC_AVAILABILITY_OR, PUBLIC_INVENTORY_COLUMNS } from "@/lib/listingInventory";
import { isListingCategorySlug, listingCategoryDbName } from "@/lib/listingCategories";
import { toPublicListingPayloads } from "@/lib/publicListingPayload";
import { listingRows, queryToleratingMissingVerifiedQe } from "@/lib/verifiedQe";
import CategorieClient from "./CategorieClient";
import TechGadgetsBanner from "@/app/components/TechGadgetsBanner";
import { isTechCatalogVisible } from "@/lib/techRecomandat";

type CategoryMeta = { label: string };

const categoryMetaMap: Record<string, CategoryMeta> = {
  auto: { label: "Auto" },
  imobiliare: { label: "Imobiliare" },
  lux: { label: "Lux" },
  gadgets: { label: "Gadgets" },
  foto: { label: "Foto" },
  business: { label: "Business" },
};

const categoryBreadcrumbLabels: Record<string, { ro: string; en: string }> = {
  auto: { ro: "Auto", en: "Cars" },
  imobiliare: { ro: "Imobiliare", en: "Real estate" },
  lux: { ro: "Lux", en: "Luxury" },
  gadgets: { ro: "Gadgets", en: "Gadgets" },
  foto: { ro: "Foto", en: "Photo" },
  business: { ro: "Business", en: "Business" },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const loc = resolvePageLocale(locale);
  const category = categoryMetaMap[slug];

  if (!category) {
    const unavailable = getUnavailableCategoryMetadata(loc);
    return buildPageMetadata({
      locale: loc,
      title: unavailable.title,
      description: unavailable.description,
      path: `/categorii/${slug}`,
      robots: { index: false, follow: false },
    });
  }

  const copy = getCategoryMetadataCopy(slug, loc);
  if (!copy) {
    const unavailable = getUnavailableCategoryMetadata(loc);
    return buildPageMetadata({
      locale: loc,
      title: unavailable.title,
      description: unavailable.description,
      path: `/categorii/${slug}`,
      robots: { index: false, follow: false },
    });
  }

  return buildPageMetadata({
    locale: loc,
    title: copy.title,
    description: copy.description,
    path: `/categorii/${slug}`,
  });
}

type PageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

export default async function CategoryPage({ params }: PageProps) {
  const { locale, slug } = await params;
  const category = categoryMetaMap[slug];
  const siteUrl = getSiteUrl();
  const categoryName = isListingCategorySlug(slug) ? listingCategoryDbName(slug) : null;
  const { data: listData } = categoryName
    ? await queryToleratingMissingVerifiedQe(
        (fields) =>
          supabase
            .from("listings")
            .select(fields)
            .eq("category", categoryName)
            .eq("status", "active")
            .eq("is_seed", false)
            .or(PUBLIC_AVAILABILITY_OR)
            .order("effective_sort_at", { ascending: false })
            .order("id", { ascending: false }),
        `id,title,images,market_price,exit_price,discount,deal_score,sale_strategy,offer_count,highest_offer,expires_at,status,is_seed,category,details,created_at,crypto_payment_mode,crypto_assets,${PUBLIC_INVENTORY_COLUMNS}`,
      )
    : { data: [] };
  const { data: demandData } = categoryName
    ? await supabase
        .from("demands")
        .select("id,target_asset,description,budget_min,budget,category,status,created_at")
        .eq("category", categoryName)
        .eq("status", "active")
        .order("created_at", { ascending: false })
    : { data: [] };
  const initialListings = toPublicListingPayloads(listingRows(listData));
  const initialDemands = (demandData ?? []) as Array<Record<string, unknown>>;
  const loc = locale === "en" ? "en" : "ro";
  const categoryLabel = categoryBreadcrumbLabels[slug]?.[loc] ?? category?.label;
  const breadcrumbJsonLd =
    category
      ? {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Quick Exit",
              item: `${siteUrl}/${loc}`,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: loc === "en" ? "Listings" : "Anunțuri",
              item: `${siteUrl}/${loc}/anunturi`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: categoryLabel,
              item: `${siteUrl}/${loc}/categorii/${slug}`,
            },
          ],
        }
      : null;

  return (
    <>
      {breadcrumbJsonLd && (
        <script
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
          type="application/ld+json"
        />
      )}
      {slug === "gadgets" && locale === "ro" && isTechCatalogVisible() ? (
        <TechGadgetsBanner locale={locale} />
      ) : null}
      <CategorieClient initialListings={initialListings} initialDemands={initialDemands} />
    </>
  );
}
