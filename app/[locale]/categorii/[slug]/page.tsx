import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/src/i18n/navigation";
import { routing } from "@/src/i18n/routing";
import {
  getCategoryMetadataCopy,
  getCategoryShortLabel,
  getUnavailableCategoryMetadata,
} from "@/lib/pageMetadataCopy";
import { buildPageMetadata, resolvePageLocale } from "@/lib/seo";
import { getSiteUrl, toAbsoluteSiteUrl } from "@/lib/siteUrl";
import { supabase } from "@/lib/supabase";
import { PUBLIC_AVAILABILITY_OR, PUBLIC_INVENTORY_COLUMNS } from "@/lib/listingInventory";
import {
  LISTING_CATEGORY_FILTERS,
  isListingCategorySlug,
  listingCategoryDbName,
} from "@/lib/listingCategories";
import { toPublicListingPayloads } from "@/lib/publicListingPayload";
import { listingRows, queryToleratingMissingVerifiedQe } from "@/lib/verifiedQe";
import { adCardPricingProps } from "@/lib/listingPrice";
import { getNumberLocale } from "@/lib/i18n/format";
import { isPublicListingSitemapId } from "@/lib/sitemapEntries";
import { getCategoryPageCopy } from "@/lib/categoryPageCopy";
import CategorieClient from "./CategorieClient";
import TechGadgetsBanner from "@/app/components/TechGadgetsBanner";
import { isTechCatalogVisible } from "@/lib/techRecomandat";
import CryptoGuideLinks from "@/app/components/CryptoGuideLinks";
import { categoryCryptoGuideSlugs } from "@/lib/cryptoGuides";

export const revalidate = 300;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    LISTING_CATEGORY_FILTERS.map((item) => ({ locale, slug: item.slug })),
  );
}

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
  const category = getCategoryShortLabel(slug, loc);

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

function jsonLdScript(data: unknown) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script dangerouslySetInnerHTML={{ __html: json }} type="application/ld+json" />;
}

export default async function CategoryPage({ params }: PageProps) {
  const { locale, slug } = await params;
  const loc = resolvePageLocale(locale);
  setRequestLocale(loc);

  if (!isListingCategorySlug(slug)) {
    return <CategorieClient initialListings={[]} initialDemands={[]} />;
  }

  const categoryName = listingCategoryDbName(slug);
  const { data: listData } = await queryToleratingMissingVerifiedQe(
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
  );
  const { data: demandData } = await supabase
    .from("demands")
    .select("id,target_asset,description,budget_min,budget,category,status,created_at")
    .eq("category", categoryName)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  const initialListings = toPublicListingPayloads(listingRows(listData));
  const initialDemands = (demandData ?? []) as Array<Record<string, unknown>>;
  const copy = getCategoryPageCopy(slug, loc);
  const numberLocale = getNumberLocale(loc);
  const siteUrl = getSiteUrl();
  const categoryLabel = categoryBreadcrumbLabels[slug]?.[loc] ?? copy.heading;

  const visibleListings = initialListings.filter(
    (item) => isPublicListingSitemapId(item.id) && String(item.title ?? "").trim(),
  );

  const breadcrumbJsonLd = {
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
  };

  const itemListJsonLd =
    visibleListings.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: copy.heading,
          numberOfItems: visibleListings.length,
          itemListElement: visibleListings.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.title,
            url: toAbsoluteSiteUrl(`/${loc}/anunt/${item.id}`),
          })),
        }
      : null;

  return (
    <>
      {jsonLdScript(breadcrumbJsonLd)}
      {itemListJsonLd ? jsonLdScript(itemListJsonLd) : null}
      {slug === "gadgets" && loc === "ro" && isTechCatalogVisible() ? (
        <TechGadgetsBanner locale={loc} />
      ) : null}
      <div className="min-h-screen bg-[#F7F4EC] pt-20 pb-24 font-sans text-black antialiased">
        <div className="mx-auto max-w-7xl overflow-x-hidden px-4 md:px-8">
          <section className="mb-10 rounded-[2rem] border-[3px] border-black bg-black px-5 py-7 text-white shadow-[8px_8px_0_0_rgba(255,209,0,1)] md:px-8 md:py-9">
            <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#FFD100]">
              {copy.kicker}
            </p>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <h1 className="text-3xl font-black uppercase italic leading-tight tracking-tight sm:text-4xl md:text-5xl">
                  {copy.heading}
                </h1>
                <div className="mt-4 inline-flex items-center rounded-full border-2 border-[#FFD100] bg-[#FFD100] px-3 py-1 text-xs font-black uppercase tracking-widest text-black">
                  {copy.badge}
                </div>
                <p className="mt-4 text-sm leading-relaxed text-neutral-200 md:text-base">{copy.intro}</p>
                <div className="mt-5">
                  <CryptoGuideLinks
                    locale={loc}
                    slugs={categoryCryptoGuideSlugs(slug)}
                    tone="dark"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/pune-anunt"
                  className="inline-flex items-center justify-center rounded-xl border-[3px] border-black bg-[#FFD100] px-5 py-3 text-xs font-black uppercase tracking-wider text-black transition-colors hover:bg-white"
                >
                  {copy.publish}
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-xl border-[3px] border-white bg-transparent px-5 py-3 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-white hover:text-black"
                >
                  {copy.back}
                </Link>
              </div>
            </div>
          </section>

          {visibleListings.length > 0 ? (
            <ul id="category-ssr-listings" className="mb-10 space-y-3">
              {visibleListings.map((item) => {
                const price = adCardPricingProps(item, numberLocale).exitPrice;
                return (
                  <li
                    key={item.id}
                    className="rounded-2xl border-[3px] border-black bg-white px-5 py-4 shadow-[4px_4px_0_0_rgba(255,209,0,0.85)]"
                  >
                    <a
                      href={`/${loc}/anunt/${item.id}`}
                      className="text-lg font-black uppercase italic tracking-tight text-black underline-offset-4 hover:underline"
                    >
                      {item.title}
                    </a>
                    {price ? (
                      <p className="mt-1 text-sm font-black tracking-tight text-neutral-800">{price}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div
              id="category-ssr-empty"
              className="mb-10 rounded-[2rem] border-[3px] border-black bg-white px-6 py-16 text-center shadow-[5px_5px_0_0_rgba(255,209,0,0.7)]"
            >
              <p className="font-black uppercase italic tracking-widest text-neutral-700">{copy.empty}</p>
              <Link
                href="/pune-anunt"
                className="mt-4 inline-block rounded-xl border-[3px] border-black bg-[#FFD100] px-6 py-3 text-[10px] font-black uppercase italic tracking-widest text-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-colors hover:bg-black hover:text-[#FFD100]"
              >
                {copy.emptyCta}
              </Link>
            </div>
          )}
        </div>

        <CategorieClient
          key={`${loc}-${slug}`}
          includeHero={false}
          initialDemands={initialDemands}
          initialListings={initialListings}
        />
      </div>
    </>
  );
}
