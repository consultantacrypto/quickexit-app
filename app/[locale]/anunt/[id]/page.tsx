import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AnuntClient from "./AnuntClient";
import ListingTrafficBeacon from "@/app/components/ListingTrafficBeacon";
import { getSiteUrl, toAbsoluteSiteUrl } from "@/lib/siteUrl";
import { formatEurAmount } from "@/lib/i18n/format";
import { resolveListingField } from "@/lib/i18n/listingContent";
import {
  fetchPublicListingDetail,
  fetchPublicListingSeoRow,
  fetchListingSellerContext,
  fetchSimilarListings,
  type ListingSeoRow,
  type PublicListingReadCache,
} from "@/lib/listingSeo";
import { getFutureMobilityDetails, getJsonLdAvailability } from "@/lib/futureMobility";
import { catalogOfferJsonLdAvailability, isCatalogOffer } from "@/lib/listingInventory";
import { getTranslations, setRequestLocale } from "next-intl/server";

/**
 * Same 60s ISR window as the homepage and the public listing index.
 * The value must be a literal: Next.js rejects an imported segment config.
 * `cache: "no-store"` on these reads was what forced every request dynamic.
 * Editor saves, pause/resume, payment activation and GET /api/revalidate drop
 * this cache. A seller marking the listing sold in the dashboard, and a new
 * bid, can lag until the window.
 */
export const revalidate = 60;

/** No paths at build time. The first request caches the listing, then ISR applies. */
export function generateStaticParams() {
  return [];
}

const LISTING_PAGE_CACHE: PublicListingReadCache = { revalidate: 60 };

type PageProps = {
  params: Promise<{ locale: string; id: string }>;
};

function formatEurPrice(value: number | null | undefined, locale: string): string | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return formatEurAmount(n, locale);
}

async function buildListingDescription(
  listing: ListingSeoRow,
  locale: string,
): Promise<string> {
  const t = await getTranslations({ locale, namespace: "ListingDetail.meta" });
  const tFm = await getTranslations({ locale, namespace: "ListingDetail.futureMobility" });
  const title = resolveListingField(
    listing,
    "title",
    locale,
    t("assetFallback"),
  );
  const category = listing.category?.trim();
  const fm = getFutureMobilityDetails(listing.details);

  const parts: string[] = [];
  if (category) {
    parts.push(t("seoListedInCategory", { title, category }));
  } else {
    parts.push(t("seoListed", { title }));
  }
  parts.push(t("seoCta"));
  const exitPrice = formatEurPrice(listing.exit_price, locale);
  if (exitPrice) parts.push(t("seoExitPrice", { price: exitPrice }));
  if (fm?.availability_type === "on_order" || fm?.availability_type === "preorder") {
    parts.push(tFm("seoAvailableOnOrder"));
    if (fm.delivery_estimate) {
      parts.push(tFm("seoDeliveryEstimate", { estimate: fm.delivery_estimate }));
    }
  }
  return parts.join(" ");
}

function normalizeId(raw: string | undefined): string | null {
  const id = typeof raw === "string" ? raw.trim() : "";
  return id ? id : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "ListingDetail.meta" });

  const listingId = normalizeId(id);
  const siteUrl = getSiteUrl();
  const canonicalPath = listingId ? `/${locale}/anunt/${listingId}` : `/${locale}/anunt`;
  const canonicalAbs = `${siteUrl}${canonicalPath}`;
  const ogLocale = locale === "en" ? "en_GB" : "ro_RO";

  const listing = listingId
    ? await fetchPublicListingSeoRow(listingId, LISTING_PAGE_CACHE)
    : null;
  if (!listing) {
    return {
      metadataBase: new URL(siteUrl),
      title: { absolute: t("unavailableTitle") },
      description: t("unavailableDescription"),
      alternates: { canonical: canonicalAbs },
      robots: { index: false, follow: false },
      openGraph: {
        title: t("unavailableTitle"),
        description: t("unavailableDescription"),
        url: canonicalAbs,
        type: "website",
        siteName: t("siteName"),
        locale: ogLocale,
        images: [{ url: toAbsoluteSiteUrl("/logo.png") }],
      },
    };
  }

  const titleRaw = resolveListingField(listing, "title", locale, t("listingFallback"));
  const title = `${titleRaw} | ${t("siteName")}`;
  const description = await buildListingDescription(listing, locale);

  const firstImage =
    Array.isArray(listing.images) && listing.images.length > 0
      ? String(listing.images[0] || "").trim()
      : "";
  const ogImage = firstImage ? toAbsoluteSiteUrl(firstImage) : toAbsoluteSiteUrl("/logo.png");

  return {
    metadataBase: new URL(siteUrl),
    title: { absolute: title },
    description,
    alternates: { canonical: canonicalAbs },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: canonicalAbs,
      type: "website",
      siteName: t("siteName"),
      locale: ogLocale,
      images: [{ url: ogImage }],
    },
  };
}

export default async function ListingPage({ params }: PageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "ListingDetail.meta" });

  const listingId = normalizeId(id);
  const siteUrl = getSiteUrl();
  const canonicalPath = listingId ? `/${locale}/anunt/${listingId}` : `/${locale}/anunt`;
  const canonicalAbs = `${siteUrl}${canonicalPath}`;

  const listing = listingId
    ? await fetchPublicListingDetail(listingId, LISTING_PAGE_CACHE)
    : null;
  if (!listing) notFound();

  const userId = typeof listing.user_id === "string" ? listing.user_id : null;
  const category = typeof listing.category === "string" ? listing.category : null;

  const [initialSeller, initialSimilar] = await Promise.all([
    userId
      ? fetchListingSellerContext(userId, listingId!, LISTING_PAGE_CACHE)
      : Promise.resolve({ profile: null, otherListings: [], activeCount: null }),
    category
      ? fetchSimilarListings(category, listingId!, LISTING_PAGE_CACHE)
      : Promise.resolve([]),
  ]);

  const hasValidExitPrice =
    typeof listing?.exit_price === "number" &&
    Number.isFinite(listing.exit_price) &&
    listing.exit_price > 0;

  const fmForJsonLd = getFutureMobilityDetails(listing.details);

  const listingTitle = resolveListingField(listing, "title", locale, t("listingFallback"));
  const listingDescription =
    resolveListingField(listing, "description", locale, "") ||
    (await buildListingDescription(listing, locale));

  const jsonLd =
    listing
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: listingTitle,
          description: listingDescription,
          ...(listing.category ? { category: listing.category } : {}),
          url: canonicalAbs,
          ...(Array.isArray(listing.images) && listing.images.length > 0
            ? {
                image: listing.images
                  .map((img) => String(img || "").trim())
                  .filter(Boolean)
                  .map((img) => toAbsoluteSiteUrl(img)),
              }
            : {}),
          ...(hasValidExitPrice
            ? {
                offers: {
                  "@type": "Offer",
                  url: canonicalAbs,
                  price: listing.exit_price,
                  priceCurrency: "EUR",
                  availability: isCatalogOffer(listing.listing_kind)
                    ? catalogOfferJsonLdAvailability()
                    : fmForJsonLd
                      ? getJsonLdAvailability(fmForJsonLd.availability_type)
                      : "https://schema.org/InStock",
                },
              }
            : {}),
        }
      : null;
  const breadcrumbJsonLd =
    listing && listingId
      ? {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: t("siteName"),
              item: `${siteUrl}/${locale}`,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: t("breadcrumbListings"),
              item: `${siteUrl}/${locale}`,
            },
            {
              "@type": "ListItem",
              position: 3,
              name: listingTitle,
              item: canonicalAbs,
            },
          ],
        }
      : null;

  return (
    <>
      {jsonLd && (
        <script
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          type="application/ld+json"
        />
      )}
      {breadcrumbJsonLd && (
        <script
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
          type="application/ld+json"
        />
      )}
      <ListingTrafficBeacon />
      <AnuntClient
        key={listingId}
        initialListing={listing}
        initialSeller={initialSeller}
        initialSimilar={initialSimilar}
      />
    </>
  );
}
