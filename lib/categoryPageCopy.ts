import type { ListingCategorySlug } from "@/lib/listingCategories";
import { listingCategoryDbName } from "@/lib/listingCategories";
import type { PageLocale } from "@/lib/seo";

const EN_CATEGORY_HEADINGS: Record<ListingCategorySlug, string> = {
  auto: "Auto & Moto Listings",
  imobiliare: "Real Estate Listings",
  lux: "Luxury & Watches Listings",
  gadgets: "Gadgets Listings",
  foto: "Photo & Audio Listings",
  business: "Businesses for Sale",
};

export type CategoryPageCopy = {
  kicker: string;
  badge: string;
  intro: string;
  publish: string;
  back: string;
  empty: string;
  emptyCta: string;
  heading: string;
};

export function categoryPageHeading(slug: ListingCategorySlug, locale: PageLocale): string {
  if (locale === "en") return EN_CATEGORY_HEADINGS[slug];
  return `Active din ${listingCategoryDbName(slug)}`;
}

export function getCategoryPageCopy(
  slug: ListingCategorySlug,
  locale: PageLocale,
): CategoryPageCopy {
  const heading = categoryPageHeading(slug, locale);
  if (locale === "en") {
    return {
      kicker: "Quick Exit category",
      badge: "fast sale",
      intro:
        "Browse assets listed for fast liquidity, with prices aimed at opportunity.",
      publish: "Post listing",
      back: "← Liquidity terminal",
      empty: "There are no active listings in this category right now.",
      emptyCta: "Post the first listing",
      heading,
    };
  }

  return {
    kicker: "Categorie Quick Exit",
    badge: "vânzare rapidă",
    intro:
      "Explorează active listate pentru lichiditate rapidă, cu prețuri orientate spre oportunitate.",
    publish: "Publică anunț",
    back: "← Terminal lichiditate",
    empty: "Nu există anunțuri active în această categorie momentan.",
    emptyCta: "Publică primul anunț",
    heading,
  };
}
