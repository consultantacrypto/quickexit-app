/**
 * Tech & Roboți catalog. CI-safe: no network, no database.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { staticAndCategorySitemapPaths } from "../lib/sitemapEntries";
import {
  TECH_AFFILIATE_DISCLOSURE_RO,
  TECH_OFFICIAL_REL,
  TECH_OUTBOUND_REL,
  TECH_PRICE_NOTE_RO,
  resolveTechOutbound,
} from "../lib/techRecomandatPublic";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

type CatalogRow = {
  id: string;
  slug: string;
  brand: string;
  specificatii_cheie: string[];
  affiliate_url: string | null;
  official_url: string;
  imagine_url: string;
  published: boolean;
  featured: boolean;
  featured_order: number | null;
  produs_url: string;
};

const EXPECTED = [
  "bluetti-apex-300",
  "eufymake-e1",
  "mammotion-luba-4-awd",
  "anker-solix-s2000",
  "roborock-saros-20",
  "starlink-mini",
  "beatbot-aquasense-2-pro",
  "dji-osmo-pocket-3",
  "insta360-x5",
];

const FEATURED = [
  "bluetti-apex-300",
  "eufymake-e1",
  "mammotion-luba-4-awd",
  "anker-solix-s2000",
  "roborock-saros-20",
];

const FORBIDDEN = [
  "commission",
  "comision",
  "payout",
  "earnings",
  "castig",
  "câștig",
  "internal_note",
  "nota_interna",
];

const catalog = JSON.parse(
  readFileSync(resolve("lib/data/tech-recomandat.json"), "utf8"),
) as CatalogRow[];

assert(Array.isArray(catalog), "catalog is an array");
assert(catalog.length === 9, "exactly 9 hardware products");
assert(
  catalog.every((item) => item.brand !== "Ledger" && !item.slug.includes("ledger")),
  "no Ledger in the Tech catalog",
);
assert(
  catalog.map((item) => item.slug).join(",") === EXPECTED.join(","),
  "catalog order and slugs match the approved list",
);
assert(new Set(catalog.map((item) => item.slug)).size === 9, "slugs are unique");
assert(new Set(catalog.map((item) => item.id)).size === 9, "ids are unique");

for (const item of catalog) {
  assert(item.specificatii_cheie.length === 3, `${item.slug} has 3 specs`);
  assert(item.affiliate_url === null, `${item.slug} affiliate_url stays null until approval`);
  assert(item.published === true, `${item.slug} is published for launch`);
  assert(item.produs_url.startsWith("https://"), `${item.slug} official URL is https`);
  assert(item.official_url === item.produs_url, `${item.slug} official_url matches produs_url`);
  assert(item.imagine_url === `/images/tech-recomandat/${item.slug}.webp`, `${item.slug} local image path`);
  assert(
    existsSync(resolve(`public/images/tech-recomandat/${item.slug}.webp`)),
    `${item.slug} image file exists`,
  );
  const official = resolveTechOutbound({ affiliateUrl: item.affiliate_url, officialUrl: item.official_url });
  assert(official.isAffiliate === false, `${item.slug} falls back to official_url`);
  assert(official.outboundUrl === item.official_url, `${item.slug} outbound is official_url`);
  assert(official.rel === "noopener noreferrer", `${item.slug} official rel`);
}

const featured = catalog.filter((item) => item.featured);
assert(featured.length === 5, "five featured products");
assert(
  featured
    .slice()
    .sort((a, b) => (a.featured_order ?? 0) - (b.featured_order ?? 0))
    .map((item) => item.slug)
    .join(",") === FEATURED.join(","),
  "featured order is the five Impact.com hero products",
);

const catalogText = JSON.stringify(catalog).toLowerCase();
for (const phrase of FORBIDDEN) {
  assert(!catalogText.includes(phrase), `catalog JSON contains internal field ${phrase}`);
}

const affiliateMode = resolveTechOutbound({
  affiliateUrl: "https://www.bluettipower.eu/products/apex-300-home-battery-backup?ref=partner",
  officialUrl: "https://www.bluettipower.eu/products/apex-300-home-battery-backup",
});
assert(affiliateMode.isAffiliate === true, "valid affiliate_url sets isAffiliate");
assert(affiliateMode.rel === "sponsored noopener noreferrer nofollow", "affiliate rel");
assert(
  affiliateMode.outboundUrl === "https://www.bluettipower.eu/products/apex-300-home-battery-backup?ref=partner",
  "affiliate_url wins over official_url",
);

function isPreview(env: { VERCEL_ENV?: string; NODE_ENV?: string }): boolean {
  return env.VERCEL_ENV === "preview" || env.NODE_ENV !== "production";
}

function isProduction(env: { VERCEL_ENV?: string; NODE_ENV?: string }): boolean {
  return env.VERCEL_ENV === "production";
}

function visibleRows(
  rows: CatalogRow[],
  env: { VERCEL_ENV?: string; NODE_ENV?: string },
): CatalogRow[] {
  if (isPreview(env) && !isProduction(env)) return rows;
  return rows.filter(
    (item) =>
      item.published === true &&
      ((typeof item.affiliate_url === "string" && item.affiliate_url.startsWith("https://")) ||
        item.official_url.startsWith("https://")),
  );
}

assert(visibleRows(catalog, { NODE_ENV: "development" }).length === 9, "dev shows all 9 products");
assert(visibleRows(catalog, { VERCEL_ENV: "preview", NODE_ENV: "production" }).length === 9, "preview shows all 9 products");
assert(visibleRows(catalog, { VERCEL_ENV: "production", NODE_ENV: "production" }).length === 9, "production shows published official rows");

const unpublished = catalog.map((item, index) =>
  index === 0 ? { ...item, published: false } : item,
);
assert(
  visibleRows(unpublished, { VERCEL_ENV: "production", NODE_ENV: "production" }).every((item) => item.slug !== "bluetti-apex-300"),
  "published:false stays hidden in production",
);
assert(
  visibleRows(unpublished, { VERCEL_ENV: "production", NODE_ENV: "production" }).length === 8,
  "production drops the unpublished row",
);

const loader = readFileSync(resolve("lib/techRecomandat.ts"), "utf8");
assert(loader.includes('import "server-only"'), "loader is server-only");
assert(loader.includes('env.VERCEL_ENV === "preview"'), "preview activation is explicit");
assert(loader.includes('env.NODE_ENV !== "production"'), "dev activation is explicit");
assert(loader.includes('env.VERCEL_ENV === "production"'), "production activation is explicit");
assert(loader.includes("item.published === true"), "production requires published");
assert(loader.includes("isAllowedTechAffiliateUrl"), "affiliate URLs are validated");
assert(loader.includes("TECH_AFFILIATE_ALLOWED_HOSTS"), "allowed host list is easy to extend");
assert(loader.includes("resolveTechOutbound"), "loader resolves affiliate or official outbound");
assert(loader.includes("validAffiliateUrl ?? validOfficialUrl") || loader.includes("affiliateUrl: validAffiliateUrl"), "fallback uses official_url");

const page = readFileSync(resolve("app/[locale]/tech-recomandat/page.tsx"), "utf8");
const catalogUi = readFileSync(resolve("app/[locale]/tech-recomandat/TechCatalog.tsx"), "utf8");
const catalogSeo = readFileSync(resolve("app/[locale]/tech-recomandat/TechCatalogSeo.tsx"), "utf8");
const card = readFileSync(resolve("app/[locale]/tech-recomandat/TechProductCard.tsx"), "utf8");
const home = readFileSync(resolve("app/[locale]/page.tsx"), "utf8");
const homeShelf = readFileSync(resolve("app/components/HomeTechShelf.tsx"), "utf8");
const header = readFileSync(resolve("app/components/Header.tsx"), "utf8");
const footer = readFileSync(resolve("app/components/Footer.tsx"), "utf8");
const publicSrc = readFileSync(resolve("lib/techRecomandatPublic.ts"), "utf8");
const copySrc = readFileSync(resolve("lib/techRecomandatCopy.ts"), "utf8");
const jsonLdSrc = readFileSync(resolve("lib/techRecomandatJsonLd.ts"), "utf8");
const llms = readFileSync(resolve("public/llms.txt"), "utf8");

assert(!page.includes("permanentRedirect"), "EN catalog is a real 200 page");
assert(page.includes('export const revalidate = 3600'), "catalog uses ISR");
assert(!page.includes('dynamic = "force-dynamic"'), "catalog is not force-dynamic");
assert(page.includes("notFound()"), "empty production catalog is notFound");
assert(page.includes("buildPageMetadata"), "metadata uses buildPageMetadata");
assert(copySrc.includes("Tech & Roboți recomandați: off-grid, casă și camere | Quick Exit"), "RO metadata title");
assert(
  copySrc.includes("Recommended Tech & Robots: Off-Grid Power, Home Robots & Cameras | Quick Exit"),
  "EN metadata title",
);
assert(copySrc.includes(TECH_AFFILIATE_DISCLOSURE_RO), "RO disclosure stays exact");
assert(publicSrc.includes(TECH_AFFILIATE_DISCLOSURE_RO), "catalog shows the exact disclosure");
assert(catalogSeo.includes("copy.disclosure"), "hero renders locale disclosure");
assert(catalogSeo.includes("<details"), "FAQ is SSR details");
assert(catalogSeo.includes("copy.aeoHeading"), "AEO block is server-rendered");
assert(catalogSeo.includes("href={`#${product.slug}`}"), "comparison table links to product anchors");
assert(catalogUi.includes("tech_catalog_view"), "catalog view event");
assert(catalogUi.includes('headingLevel="h3"'), "catalog cards use h3 titles");
assert(card.includes("TECH_OUTBOUND_REL"), "affiliate rel constant is used");
assert(card.includes("TECH_OFFICIAL_REL"), "official rel constant is used");
assert(TECH_OUTBOUND_REL === "sponsored noopener noreferrer nofollow", "affiliate rel tokens");
assert(TECH_OFFICIAL_REL === "noopener noreferrer", "official rel tokens");
assert(card.includes('target="_blank"'), "CTA opens a new tab");
assert(card.includes("id={product.slug}"), "card anchors use the slug");
assert(card.includes("affiliate_click"), "affiliate click event");
assert(card.includes("product.imagineUrl"), "card uses the local product image");
assert(card.includes('className="h-full w-full object-contain"') || card.includes("object-contain"), "image is object-contain");
assert(card.includes("aspect-[4/3]"), "image container is 4/3");
assert(card.includes("width={800}"), "image width is explicit");
assert(card.includes("height={600}"), "image height is explicit");
assert(!card.includes("<a href={product.imagineUrl"), "image is not an outbound link");
assert(card.includes("<img"), "card renders a local image");
assert(card.includes("href={product.outboundUrl}"), "only the CTA uses the outbound URL");
assert(!card.includes("<a href={product.imagineUrl}"), "image path is not used as a link");
assert(copySrc.includes("Pagină oficială"), "RO official badge copy");
assert(copySrc.includes("Official page"), "EN official badge copy");
assert(copySrc.includes("Ofertă eMAG"), "RO eMAG badge copy");
assert(copySrc.includes("eMAG listing"), "EN eMAG badge copy");
assert(copySrc.includes("View at {brand}"), "EN brand CTA");
assert(copySrc.includes("View on eMAG"), "EN eMAG CTA");
assert(copySrc.includes(TECH_PRICE_NOTE_RO), "RO price note is shown");
assert(jsonLdSrc.includes("CollectionPage"), "JSON-LD CollectionPage");
assert(jsonLdSrc.includes("ItemList"), "JSON-LD ItemList");
assert(jsonLdSrc.includes("FAQPage"), "JSON-LD FAQPage");
assert(jsonLdSrc.includes("BreadcrumbList"), "JSON-LD BreadcrumbList");
assert(!jsonLdSrc.includes("aggregateRating"), "JSON-LD has no invented ratings");
assert(jsonLdSrc.includes("withVerifiedAvailability"), "JSON-LD emits availability only from verified catalog data");
assert(!jsonLdSrc.includes("https://schema.org/InStock"), "JSON-LD has no InStock fallback");
assert(llms.includes("https://www.quickexit.ro/ro/tech-recomandat"), "llms.txt lists RO catalog");
assert(llms.includes("https://www.quickexit.ro/en/tech-recomandat"), "llms.txt lists EN catalog");
for (const slug of EXPECTED) {
  assert(llms.includes(`#${slug}`), `llms.txt lists anchor ${slug}`);
}
assert(home.includes("<HomeTechShelf"), "homepage renders the Tech band");
assert(home.includes("<HomeWalletShelf"), "wallet shelf stays above the Tech band");
assert(!home.includes('id="active-capital"'), "homepage capital block is replaced");
assert(homeShelf.includes("techFeaturedForHome"), "homepage uses featured products");
assert(header.includes('href="/tech-recomandat"'), "header links to the catalog");
assert(header.includes('href="/capital-disponibil"'), "capital route stays in the header");
assert(header.includes("mediaServices"), "media services header item stays");
assert(footer.includes('href="/tech-recomandat"'), "footer links to the catalog");
assert(footer.includes('href="/capital-disponibil"'), "capital route stays in the footer");
assert(footer.includes('href="/wallets"'), "footer wallets link stays");

const uiBundle = `${page}\n${catalogUi}\n${catalogSeo}\n${card}\n${homeShelf}\n${publicSrc}\n${copySrc}`.toLowerCase();
for (const phrase of ["comision de", "câștig estimat", "castig estimat", "cpc", "payout"]) {
  assert(!uiBundle.includes(phrase), `UI contains internal phrase ${phrase}`);
}
assert(!/\bang\b/i.test(uiBundle), "public tech copy does not mention the forbidden internal name");

assert(
  staticAndCategorySitemapPaths().includes("/tech-recomandat"),
  "sitemap includes the catalog once products are published",
);
assert(staticAndCategorySitemapPaths().includes("/capital-disponibil"), "capital route stays in the sitemap");
assert(staticAndCategorySitemapPaths().includes("/wallets"), "wallets stay in the sitemap");

const walletCatalog = readFileSync(resolve("lib/walletCatalog.ts"), "utf8");
assert(walletCatalog.includes("https://shop.ledger.com/?r=9111c54498ec"), "Ledger wallet link is unchanged");
assert(walletCatalog.includes("DANIELMIHAI"), "Tangem checkout code is unchanged");

const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
  Navigation: { techRecommended: string; mediaServices: string };
  Home: { tech: { title: string; seeAll: string; disclosure: string; official: string; emag: string } };
};
const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as {
  Navigation: { techRecommended: string };
  Home: { tech: { title: string; seeAll: string; pending: string; disclosure: string; official: string; emag: string; ctaBrand: string; ctaEmag: string } };
};
assert(ro.Navigation.techRecommended === "Tech recomandat", "RO nav label");
assert(en.Navigation.techRecommended === "Recommended tech", "EN nav label");
assert(ro.Home.tech.title === "Tech & Roboți recomandați", "RO home title");
assert(en.Home.tech.title === "Recommended Tech & Robots", "EN home title");
assert(ro.Home.tech.disclosure === TECH_AFFILIATE_DISCLOSURE_RO, "RO home disclosure");
assert(en.Home.tech.official === "Official page", "EN official badge");
assert(en.Home.tech.emag === "eMAG listing", "EN eMAG badge");
assert(en.Home.tech.ctaBrand === "View at {brand}", "EN brand CTA");
assert(en.Home.tech.ctaEmag === "View on eMAG", "EN eMAG CTA");
assert(ro.Navigation.mediaServices === "Servicii media", "RO media header label unchanged");

console.log("OK assert-tech-recomandat");
