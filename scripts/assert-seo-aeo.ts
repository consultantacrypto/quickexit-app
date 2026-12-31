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
import { WALLET_PRODUCTS } from "../lib/walletCatalog";
import {
  WALLET_SEO_LANDING_SLUGS,
  buildWalletSeoJsonLd,
  getWalletSeoLanding,
} from "../lib/walletSeoLandings";
import { listingImportBackOrderAvailability } from "../lib/listingImportAvailability";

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
  disponibilitate_verificata?: string;
  data_verificarii?: string;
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
    ...(item.disponibilitate_verificata && item.data_verificarii
      ? {
          disponibilitate_verificata: item.disponibilitate_verificata,
          data_verificarii: item.data_verificarii,
        }
      : {}),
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
  assert(!serialized.includes("priceValidUntil"), `${locale} JSON-LD has no invented promo dates`);
  assert(!serialized.includes("data_verificarii"), `${locale} JSON-LD keeps the verification date out of schema`);

  for (const item of catalog) {
    assert(serialized.includes(String(item.pret_verificat.valoare)), `${locale} JSON-LD keeps ${item.slug} price`);
    assert(serialized.includes(item.pret_verificat.moneda), `${locale} JSON-LD keeps ${item.slug} currency`);
    assert(serialized.includes(`#${item.slug}`), `${locale} JSON-LD anchors ${item.slug}`);
  }

  const productNodes = collection.mainEntity.itemListElement.map((entry) => entry.item);
  for (const item of catalog) {
    const node = productNodes.find((entry) => entry.url === `https://www.quickexit.ro/${locale}/tech-recomandat#${item.slug}`);
    assert(node, `${locale} Product node for ${item.slug}`);
    const offers = node?.offers as { availability?: unknown; price?: unknown } | undefined;
    assert(offers, `${locale} ${item.slug} Offer`);
    assert(offers?.price === item.pret_verificat.valoare, `${locale} ${item.slug} JSON-LD price`);
    if (item.disponibilitate_verificata) {
      assert(
        offers?.availability === item.disponibilitate_verificata,
        `${locale} ${item.slug} availability is the verified value`,
      );
    } else {
      assert(offers?.availability == null, `${locale} ${item.slug} has no availability`);
    }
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

const VERIFIED_WALLET_SLUGS = [
  "trezor-safe-3",
  "ledger-nano-s-plus",
  "ledger-nano-x",
  "ledger-nano-gen5",
  "ledger-flex",
  "ledger-stax",
  "trezor-safe-5",
  "trezor-safe-7",
] as const;
const UNVERIFIED_WALLET_SLUGS = [
  "tangem-2-cards",
  "tangem-3-cards",
  "tangem-ring",
  "tangem-pro-kit",
  "safepal-s1",
] as const;

assert(catalog.length === 9, "tech catalog still has 9 products");
assert(
  catalog.every((item) => item.disponibilitate_verificata && item.data_verificarii === "2026-12-31"),
  "every tech product has verified availability dated 2026-12-31",
);
assert(
  catalog.find((item) => item.slug === "mammotion-luba-4-awd")?.disponibilitate_verificata ===
    "https://schema.org/PreOrder",
  "Mammotion is PreOrder",
);
assert(
  catalog.find((item) => item.slug === "anker-solix-s2000")?.pret_verificat.valoare === 899.99,
  "Anker price is 899.99",
);
assert(
  catalog.find((item) => item.slug === "insta360-x5")?.pret_verificat.valoare === 589.99,
  "Insta360 price is 589.99",
);

for (const slug of VERIFIED_WALLET_SLUGS) {
  const product = WALLET_PRODUCTS.find((item) => item.slug === slug);
  assert(product?.disponibilitate_verificata === "https://schema.org/InStock", `${slug} verified InStock`);
  assert(product?.data_verificarii === "2026-12-31", `${slug} verification date`);
}
for (const slug of UNVERIFIED_WALLET_SLUGS) {
  const product = WALLET_PRODUCTS.find((item) => item.slug === slug);
  assert(product, `${slug} exists`);
  assert(product?.disponibilitate_verificata == null, `${slug} has no verified availability`);
  assert(product?.data_verificarii == null, `${slug} has no availability verification date`);
}

function offersOf(node: Record<string, unknown>): Array<Record<string, unknown>> {
  const offers = node.offers;
  if (Array.isArray(offers)) return offers as Array<Record<string, unknown>>;
  if (offers && typeof offers === "object") return [offers as Record<string, unknown>];
  return [];
}

const seenVerified = new Set<string>(catalog.map((item) => item.slug));
const seenUnverified = new Set<string>();

for (const slug of WALLET_SEO_LANDING_SLUGS) {
  const landing = getWalletSeoLanding(slug);
  const json = buildWalletSeoJsonLd(landing);
  const serialized = JSON.stringify(json);
  assert(!serialized.includes("priceValidUntil"), `${slug} JSON-LD has no priceValidUntil`);
  assert(!serialized.includes("data_verificarii"), `${slug} JSON-LD keeps the verification date out of schema`);
  const graph = json["@graph"] as Array<Record<string, unknown>>;
  const productNodes = graph.filter((node) => node["@type"] === "Product");
  for (const product of landing.products) {
    const node = productNodes.find((item) => String(item["@id"] ?? "").endsWith(`#${product.slug}`));
    if (!node) continue;
    const offers = offersOf(node);
    assert(offers.length > 0, `${product.slug} has offers`);
    if (product.disponibilitate_verificata) {
      seenVerified.add(product.slug);
      for (const offer of offers) {
        assert(
          offer.availability === product.disponibilitate_verificata,
          `${slug} ${product.slug} offer availability is the verified value`,
        );
      }
    } else {
      seenUnverified.add(product.slug);
      for (const offer of offers) {
        assert(offer.availability == null, `${slug} ${product.slug} offer has no availability`);
      }
    }
  }
}

assert(seenVerified.size === 17, `availability appears for 17 verified products, got ${seenVerified.size}`);
for (const slug of UNVERIFIED_WALLET_SLUGS) {
  assert(seenUnverified.has(slug), `${slug} was checked on a wallet landing`);
}

const futureExpiry = "2027-01-28T08:03:15.541Z";
const pastExpiry = "2026-12-20T21:59:59.000Z";
const now = Date.parse("2026-12-31T12:00:00.000Z");
assert(
  listingImportBackOrderAvailability(
    {
      status: "active",
      availability_status: "available",
      expires_at: futureExpiry,
      title: "Mercedes-Benz EQS 500 SUV – 449 CP, 100% electric, 4MATIC, 2025, la comandă",
      description: "Mașina se aduce la comandă. Prețul include livrarea și taxele vamale.",
      details: { delivery_status: "la comandă" },
    },
    now,
  ) === "https://schema.org/BackOrder",
  "EQS import-order text gets BackOrder while active",
);
assert(
  listingImportBackOrderAvailability(
    {
      status: "active",
      availability_status: "available",
      expires_at: futureExpiry,
      title: "ZEEKR 9X HYPER",
      description: "Localizare: Disponibil la comandă (Import)",
      details: { delivery_status: "import la comandă" },
    },
    now,
  ) === "https://schema.org/BackOrder",
  "import delivery_status gets BackOrder while active",
);
assert(
  listingImportBackOrderAvailability(
    {
      status: "active",
      availability_status: "available",
      expires_at: pastExpiry,
      title: "ZEEKR 9X HYPER",
      description: "Localizare: Disponibil la comandă (Import)",
      details: { delivery_status: "import la comandă" },
    },
    now,
  ) == null,
  "expired import listing does not get BackOrder",
);
assert(
  listingImportBackOrderAvailability(
    {
      status: "active",
      availability_status: "available",
      expires_at: futureExpiry,
      title: "CADILLAC ESCALADE PREMIUM LUXURY (2026) – PE STOC",
      description: "Mașină disponibilă imediat.",
      details: { delivery_status: "Disponibil imediat" },
    },
    now,
  ) == null,
  "in-stock listing does not get BackOrder",
);

assert(listingPage.includes("listingImportBackOrderAvailability"), "listing JSON-LD uses import BackOrder helper");
assert(!listingPage.includes("44d32b5d-38e9-45d4-b062-4be489dd8ba2"), "listing JSON-LD does not hardcode the EQS id");

console.log("OK seo-aeo");
