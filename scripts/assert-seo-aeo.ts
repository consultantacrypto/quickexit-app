import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ORGANIZATION_SAME_AS } from "../app/components/StructuredData";
import { companyInfo } from "../lib/company";
import { techCatalogPageCopy } from "../lib/techRecomandatCopy";
import { buildTechCatalogJsonLd } from "../lib/techRecomandatJsonLd";
import type { TechPublicProduct } from "../lib/techRecomandatPublic";
import {
  CRYPTO_GUIDE_SLUGS,
  buildCryptoGuideJsonLd,
  getCryptoGuide,
} from "../lib/cryptoGuides";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

const catalog = JSON.parse(readFileSync(resolve("lib/data/tech-recomandat.json"), "utf8")) as Array<{
  slug: string;
  brand: string;
  titlu_ro: string;
  categorie: string;
  varianta: string;
  descriere_card_ro: string;
  specificatii_cheie: [string, string, string];
  pret_verificat: { valoare: number; moneda: "EUR" | "USD" | "RON" };
  official_url: string;
  imagine_url: string;
}>;

function productsFor(locale: "ro" | "en"): TechPublicProduct[] {
  const copy = techCatalogPageCopy(locale);
  return catalog.map((item) => ({
    id: item.slug,
    slug: item.slug,
    titlu_ro: item.titlu_ro,
    titlu_scurt: item.titlu_ro,
    brand: item.brand,
    categorie: item.categorie,
    varianta: item.varianta,
    pret_verificat: item.pret_verificat,
    pret_formatat: String(item.pret_verificat.valoare),
    descriere_card_ro: item.descriere_card_ro,
    specificatii_cheie: item.specificatii_cheie,
    verifiedAt: "2026-12-27",
    imagineUrl: item.imagine_url,
    outboundUrl: item.official_url,
    isAffiliate: false,
    affiliateNetwork: "Direct",
    featured: false,
    featuredOrder: null,
    ctaStore: item.slug === "starlink-mini" ? "emag" : "brand",
  }));
}

for (const locale of ["ro", "en"] as const) {
  const copy = techCatalogPageCopy(locale);
  assert(copy.faqs.length === 7, `${locale} has 7 FAQs`);
  const payloads = buildTechCatalogJsonLd(locale, productsFor(locale));
  assert(payloads.length === 3, `${locale} emits 3 JSON-LD blocks`);
  const types = payloads.map((item) => item["@type"]);
  assert(types.includes("BreadcrumbList"), `${locale} BreadcrumbList`);
  assert(types.includes("CollectionPage"), `${locale} CollectionPage`);
  assert(types.includes("FAQPage"), `${locale} FAQPage`);

  const collection = payloads.find((item) => item["@type"] === "CollectionPage") as {
    inLanguage: string;
    mainEntity: { numberOfItems: number; itemListElement: Array<{ item: Record<string, unknown> }> };
  };
  assert(collection.inLanguage === copy.inLanguage, `${locale} CollectionPage inLanguage`);
  assert(collection.mainEntity.numberOfItems === 9, `${locale} ItemList has 9 products`);

  const serialized = JSON.stringify(payloads);
  assert(!serialized.includes("aggregateRating"), `${locale} JSON-LD has no ratings`);
  assert(!serialized.includes('"review"'), `${locale} JSON-LD has no reviews`);
  assert(!serialized.includes("availability"), `${locale} JSON-LD has no stock`);
  assert(!serialized.includes("priceValidUntil"), `${locale} JSON-LD has no invented promo dates`);

  for (const item of catalog) {
    assert(serialized.includes(String(item.pret_verificat.valoare)), `${locale} JSON-LD keeps ${item.slug} price`);
    assert(serialized.includes(item.pret_verificat.moneda), `${locale} JSON-LD keeps ${item.slug} currency`);
    assert(serialized.includes(`#${item.slug}`), `${locale} JSON-LD anchors ${item.slug}`);
  }

  const faq = payloads.find((item) => item["@type"] === "FAQPage") as {
    mainEntity: Array<{ name: string }>;
  };
  assert(faq.mainEntity.length === 7, `${locale} FAQPage has 7 questions`);
  assert(
    faq.mainEntity.map((entry) => entry.name).join("|") === copy.faqs.map((entry) => entry.question).join("|"),
    `${locale} FAQPage matches visible questions`,
  );
}

assert(companyInfo.legalName === "QuickExit, LLC", "legal name is QuickExit, LLC");
assert(ORGANIZATION_SAME_AS.includes("https://x.com/QuickExitRo"), "sameAs includes verified X");
assert(ORGANIZATION_SAME_AS.includes("https://quickexitmedia.com"), "sameAs includes QuickExit Media");
assert(ORGANIZATION_SAME_AS.includes("https://www.tiktok.com/@quickexitro"), "sameAs includes TikTok from code");

const structured = readFileSync(resolve("app/components/StructuredData.tsx"), "utf8");
assert(structured.includes('locale === "en" ? "en-GB" : "ro-RO"'), "WebSite inLanguage follows locale");
assert(structured.includes("legalName: companyInfo.legalName"), "Organization legalName");

const listingPage = readFileSync(resolve("app/[locale]/anunt/[id]/page.tsx"), "utf8");
assert(listingPage.includes("`${siteUrl}/${locale}/anunturi`"), "listing breadcrumb position 2 uses /anunturi");
assert(
  listingPage.includes('name: t("breadcrumbListings")') &&
    listingPage.includes("`${siteUrl}/${locale}/anunturi`"),
  "listing breadcrumb no longer duplicates the locale home URL",
);

const categoryPage = readFileSync(resolve("app/[locale]/categorii/[slug]/page.tsx"), "utf8");
assert(categoryPage.includes("/anunturi"), "category breadcrumb position 2 uses /anunturi");
assert(
  !categoryPage.includes("item: `${siteUrl}/${locale}/categorii/${slug}`,\n            },\n            {\n              \"@type\": \"ListItem\",\n              position: 3,"),
  "category breadcrumb positions 2 and 3 are not the same URL",
);

const layout = readFileSync(resolve("app/[locale]/layout.tsx"), "utf8");
assert(layout.includes("locale={locale}"), "layout passes locale into StructuredData");

for (const slug of CRYPTO_GUIDE_SLUGS) {
  for (const locale of ["ro", "en"] as const) {
    const copy = getCryptoGuide(slug, locale);
    const jsonLd = buildCryptoGuideJsonLd(slug, locale);
    const faq = jsonLd["@graph"].find((node) => node["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    assert(copy.faqs.length === 5, `${locale} ${slug} has 5 FAQs`);
    assert(
      faq.mainEntity.map((entry) => `${entry.name}|${entry.acceptedAnswer.text}`).join("||") ===
        copy.faqs.map((entry) => `${entry.question}|${entry.answer}`).join("||"),
      `${locale} ${slug} FAQ JSON-LD matches visible FAQ`,
    );
    const serialized = JSON.stringify(copy);
    assert(!serialized.includes("ANG"), `${locale} ${slug} has no ANG`);
    assert(!/\b\d+\s+anunț/i.test(serialized), `${locale} ${slug} has no listing counts`);
  }
}

const b2ro = getCryptoGuide("cumpara-apartament-cu-bitcoin-bucuresti", "ro");
const b2en = getCryptoGuide("cumpara-apartament-cu-bitcoin-bucuresti", "en");
assert(
  JSON.stringify(b2ro).includes("la 30.12.2026 nu sunt oferte"),
  "B2 RO includes the dated no-offers note",
);
assert(
  JSON.stringify(b2en).includes("as of 30.12.2026 there are no offers"),
  "B2 EN includes the dated no-offers note",
);

const header = readFileSync(resolve("app/components/Header.tsx"), "utf8");
assert(
  header.includes("utm_campaign=header_servicii_media"),
  "header media button UTM is unchanged",
);

console.log("OK seo-aeo");
