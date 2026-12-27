/**
 * Tech & Roboți catalog. CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { staticAndCategorySitemapPaths } from "../lib/sitemapEntries";
import {
  TECH_AFFILIATE_DISCLOSURE_RO,
  TECH_OUTBOUND_REL,
  TECH_PRICE_NOTE_RO,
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
  assert(item.published === false, `${item.slug} stays unpublished`);
  assert(item.produs_url.startsWith("https://"), `${item.slug} official URL is https`);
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

function isPreview(env: { VERCEL_ENV?: string; NODE_ENV?: string }): boolean {
  return env.VERCEL_ENV === "preview" || env.NODE_ENV !== "production";
}

function isProduction(env: { VERCEL_ENV?: string; NODE_ENV?: string }): boolean {
  return env.VERCEL_ENV === "production";
}

function visibleRows(env: { VERCEL_ENV?: string; NODE_ENV?: string }): CatalogRow[] {
  if (isPreview(env) && !isProduction(env)) return catalog;
  return catalog.filter(
    (item) => item.published === true && typeof item.affiliate_url === "string" && item.affiliate_url.startsWith("https://"),
  );
}

assert(visibleRows({ NODE_ENV: "development" }).length === 9, "dev shows all 9 products");
assert(visibleRows({ VERCEL_ENV: "preview", NODE_ENV: "production" }).length === 9, "preview shows all 9 products");
assert(visibleRows({ VERCEL_ENV: "production", NODE_ENV: "production" }).length === 0, "production hides unpublished rows");
assert(
  visibleRows({ NODE_ENV: "production" }).length === 0,
  "local production build hides unpublished rows",
);

const loader = readFileSync(resolve("lib/techRecomandat.ts"), "utf8");
assert(loader.includes('import "server-only"'), "loader is server-only");
assert(loader.includes('env.VERCEL_ENV === "preview"'), "preview activation is explicit");
assert(loader.includes('env.NODE_ENV !== "production"'), "dev activation is explicit");
assert(loader.includes('env.VERCEL_ENV === "production"'), "production activation is explicit");
assert(loader.includes("item.published === true"), "production requires published");
assert(loader.includes("isAllowedTechAffiliateUrl"), "affiliate URLs are validated");
assert(loader.includes("TECH_AFFILIATE_ALLOWED_HOSTS"), "allowed host list is easy to extend");
assert(!loader.includes("produs_url as fallback") && !loader.includes("affiliateUrl ?? product.produs_url"), "official URL is never an affiliate fallback");
assert(loader.includes("never") && loader.includes("fallback"), "loader documents the no-fallback rule");

const page = readFileSync(resolve("app/[locale]/tech-recomandat/page.tsx"), "utf8");
const catalogUi = readFileSync(resolve("app/[locale]/tech-recomandat/TechCatalog.tsx"), "utf8");
const card = readFileSync(resolve("app/[locale]/tech-recomandat/TechProductCard.tsx"), "utf8");
const home = readFileSync(resolve("app/[locale]/page.tsx"), "utf8");
const homeShelf = readFileSync(resolve("app/components/HomeTechShelf.tsx"), "utf8");
const header = readFileSync(resolve("app/components/Header.tsx"), "utf8");
const footer = readFileSync(resolve("app/components/Footer.tsx"), "utf8");
const publicSrc = readFileSync(resolve("lib/techRecomandatPublic.ts"), "utf8");

assert(page.includes("permanentRedirect(\"/ro/tech-recomandat\")"), "EN catalog redirects to RO");
assert(page.includes("notFound()"), "empty production catalog is notFound");
assert(page.includes("buildPageMetadata"), "metadata uses buildPageMetadata");
assert(page.includes("Tech recomandat: roboți și gadgeturi | Quick Exit"), "metadata title");
assert(catalogUi.includes("TECH_AFFILIATE_DISCLOSURE_RO"), "catalog renders the disclosure constant");
assert(
  readFileSync(resolve("lib/techRecomandatPublic.ts"), "utf8").includes(TECH_AFFILIATE_DISCLOSURE_RO),
  "catalog shows the exact disclosure",
);
assert(catalogUi.includes("tech_catalog_view"), "catalog view event");
assert(card.includes(TECH_OUTBOUND_REL) || card.includes("TECH_OUTBOUND_REL"), "outbound rel is set");
assert(TECH_OUTBOUND_REL === "sponsored noopener noreferrer nofollow", "rel tokens");
assert(card.includes('target="_blank"'), "approved CTA opens a new tab");
assert(card.includes("În așteptarea aprobării") || catalogUi.includes("În așteptarea aprobării"), "pending CTA copy");
assert(card.includes("id={product.slug}"), "card anchors use the slug");
assert(card.includes("affiliate_click"), "affiliate click event");
assert(!card.includes("produs_url"), "card never links the official product URL");
assert(card.includes(TECH_PRICE_NOTE_RO) || catalogUi.includes("TECH_PRICE_NOTE_RO"), "price note is shown");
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

const uiBundle = `${page}\n${catalogUi}\n${card}\n${homeShelf}\n${publicSrc}`.toLowerCase();
for (const phrase of ["comision de", "câștig estimat", "castig estimat", "cpc", "payout"]) {
  assert(!uiBundle.includes(phrase), `UI contains internal phrase ${phrase}`);
}

assert(
  !staticAndCategorySitemapPaths().includes("/tech-recomandat"),
  "sitemap omits the catalog until a product is published",
);
assert(staticAndCategorySitemapPaths().includes("/capital-disponibil"), "capital route stays in the sitemap");
assert(staticAndCategorySitemapPaths().includes("/wallets"), "wallets stay in the sitemap");

const walletCatalog = readFileSync(resolve("lib/walletCatalog.ts"), "utf8");
assert(walletCatalog.includes("https://shop.ledger.com/?r=9111c54498ec"), "Ledger wallet link is unchanged");
assert(walletCatalog.includes("DANIELMIHAI"), "Tangem checkout code is unchanged");

const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
  Navigation: { techRecommended: string; mediaServices: string };
  Home: { tech: { title: string; seeAll: string } };
};
const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as {
  Navigation: { techRecommended: string };
  Home: { tech: { title: string; seeAll: string; pending: string } };
};
assert(ro.Navigation.techRecommended === "Tech recomandat", "RO nav label");
assert(en.Navigation.techRecommended === "Recommended tech", "EN nav label");
assert(ro.Home.tech.title === "Tech & Roboți recomandați", "RO home title");
assert(en.Home.tech.title === "Recommended Tech & Robots", "EN home title");
assert(en.Home.tech.pending === "Awaiting approval", "EN pending label");
assert(ro.Navigation.mediaServices === "Servicii media", "RO media header label unchanged");

console.log("OK assert-tech-recomandat");
