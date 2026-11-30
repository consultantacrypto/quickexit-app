import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/src/i18n/navigation";
import { routing } from "@/src/i18n/routing";
import {
  getCategoryMetadataCopy,
  getCategoryShortLabel,
  getUnavailableCategoryMetadata,
} from "@/lib/pageMetadataCopy";
import { buildPageMetadata, resolvePageLocale, type PageLocale } from "@/lib/seo";
import { getSiteUrl, toAbsoluteSiteUrl } from "@/lib/siteUrl";
import {
  LISTING_CATEGORY_FILTERS,
  isListingCategorySlug,
  listingCategoryDbName,
  type ListingCategorySlug,
} from "@/lib/listingCategories";
import { getPublicCategoryBoard } from "@/lib/publicCategoryBoard";
import { adCardPricingProps } from "@/lib/listingPrice";
import { getNumberLocale } from "@/lib/i18n/format";
import { isPublicListingSitemapId } from "@/lib/sitemapEntries";
import CategorieClient from "./CategorieClient";

const CATEGORY_INTRO_RO =
  "Explorează active listate pentru lichiditate rapidă, cu prețuri orientate spre oportunitate.";

export const revalidate = 300;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    LISTING_CATEGORY_FILTERS.map((item) => ({ locale, slug: item.slug })),
  );
}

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

function categoryHeading(slug: ListingCategorySlug, locale: PageLocale): string {
  if (locale === "en") {
    const title = getCategoryMetadataCopy(slug, "en")?.title ?? listingCategoryDbName(slug);
    return title.replace(/\s+\|\s+Quick Exit$/, "");
  }
  return `Active din ${listingCategoryDbName(slug)}`;
}

function categoryIntro(slug: ListingCategorySlug, locale: PageLocale): string {
  if (locale === "en") {
    return getCategoryMetadataCopy(slug, "en")?.description ?? CATEGORY_INTRO_RO;
  }
  return CATEGORY_INTRO_RO;
}

function jsonLdScript(data: unknown) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script dangerouslySetInnerHTML={{ __html: json }} type="application/ld+json" />;
}

export default async function CategoryPage({ params }: PageProps) {
  const { locale, slug } = await params;
  const loc = resolvePageLocale(locale);
  setRequestLocale(loc);

  if (!isListingCategorySlug(slug)) {
    return <CategorieClient />;
  }

  const board = await getPublicCategoryBoard(slug);
  const heading = categoryHeading(slug, loc);
  const intro = categoryIntro(slug, loc);
  const numberLocale = getNumberLocale(loc);
  const siteUrl = getSiteUrl();
  const categoryPath = `${siteUrl}/${loc}/categorii/${slug}`;
  const shortLabel = getCategoryShortLabel(slug, loc) ?? heading;
  const tListings = await getTranslations({ locale: loc, namespace: "AllListings" });
  const publishLabel = loc === "en" ? tListings("postCta") : "Publică anunț";
  const emptyLabel =
    loc === "en"
      ? tListings("emptyFiltered")
      : "Nu există anunțuri active în această categorie momentan.";
  const emptyCta = loc === "en" ? tListings("postCta") : "Publică primul anunț";

  const visibleListings = board.ok
    ? board.listings.filter((item) => isPublicListingSitemapId(item.id) && item.title.trim())
    : [];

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
        name: shortLabel,
        item: categoryPath,
      },
    ],
  };

  const itemListJsonLd =
    visibleListings.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: heading,
          numberOfItems: visibleListings.length,
          itemListElement: visibleListings.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.title,
            url: toAbsoluteSiteUrl(`/ro/anunt/${item.id}`),
          })),
        }
      : null;

  return (
    <>
      {jsonLdScript(breadcrumbJsonLd)}
      {itemListJsonLd ? jsonLdScript(itemListJsonLd) : null}
      <div className="min-h-screen bg-[#F7F4EC] pt-20 pb-24 font-sans text-black antialiased">
        <div className="mx-auto max-w-7xl overflow-x-hidden px-4 md:px-8">
          <section className="mb-10 rounded-[2rem] border-[3px] border-black bg-black px-5 py-7 text-white shadow-[8px_8px_0_0_rgba(255,209,0,1)] md:px-8 md:py-9">
            <p className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-[#FFD100]">
              Categorie Quick Exit
            </p>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <h1 className="text-3xl font-black uppercase italic leading-tight tracking-tight sm:text-4xl md:text-5xl">
                  {heading}
                </h1>
                <div className="mt-4 inline-flex items-center rounded-full border-2 border-[#FFD100] bg-[#FFD100] px-3 py-1 text-xs font-black uppercase tracking-widest text-black">
                  vânzare rapidă
                </div>
                <p className="mt-4 text-sm leading-relaxed text-neutral-200 md:text-base">{intro}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/pune-anunt"
                  className="inline-flex items-center justify-center rounded-xl border-[3px] border-black bg-[#FFD100] px-5 py-3 text-xs font-black uppercase tracking-wider text-black transition-colors hover:bg-white"
                >
                  {publishLabel}
                </Link>
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-xl border-[3px] border-white bg-transparent px-5 py-3 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-white hover:text-black"
                >
                  ← Terminal lichiditate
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
                      href={`/ro/anunt/${item.id}`}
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
          ) : null}

          {board.ok && visibleListings.length === 0 ? (
            <div
              id="category-ssr-empty"
              className="mb-10 rounded-[2rem] border-[3px] border-black bg-white px-6 py-16 text-center shadow-[5px_5px_0_0_rgba(255,209,0,0.7)]"
            >
              <p className="font-black uppercase italic tracking-widest text-neutral-700">{emptyLabel}</p>
              <Link
                href="/pune-anunt"
                className="mt-4 inline-block rounded-xl border-[3px] border-black bg-[#FFD100] px-6 py-3 text-[10px] font-black uppercase italic tracking-widest text-black shadow-[4px_4px_0_0_rgba(0,0,0,1)] transition-colors hover:bg-black hover:text-[#FFD100]"
              >
                {emptyCta}
              </Link>
            </div>
          ) : null}
        </div>

        <CategorieClient
          key={`${loc}-${slug}`}
          includeHero={false}
          initialDemands={board.demands}
          initialListings={board.listings}
          serverReady={board.ok}
        />
      </div>
    </>
  );
}
