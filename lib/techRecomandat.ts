import "server-only";

import catalogJson from "@/lib/data/tech-recomandat.json";
import { techProductEnglishCopy } from "@/lib/techRecomandatCopy";
import {
  resolveTechOutbound,
  type TechCurrency,
  type TechPublicProduct,
} from "@/lib/techRecomandatPublic";
import {
  verifiedAvailabilityDate,
  verifiedSchemaAvailability,
} from "@/lib/verifiedAvailability";

export type { TechCurrency, TechPublicProduct };
export {
  TECH_AFFILIATE_DISCLOSURE_EN,
  TECH_AFFILIATE_DISCLOSURE_RO,
  TECH_OFFICIAL_REL,
  TECH_OUTBOUND_REL,
  TECH_PRICE_NOTE_EN,
  TECH_PRICE_NOTE_RO,
  resolveTechOutbound,
} from "@/lib/techRecomandatPublic";

/**
 * Hardware catalog for Tech & Roboți recomandați.
 * Local JSON only. No database. Preview shows every row; production shows
 * published rows that have a validated affiliate URL or official URL.
 *
 * CTA uses affiliate_url when it is valid, otherwise official_url.
 */

/**
 * Hosts allowed on affiliate_url. Add a host here when a network or brand
 * store is approved. Matching is exact or a subdomain of the listed host.
 */
export const TECH_AFFILIATE_ALLOWED_HOSTS = [
  // Impact.com tracking hops
  "impact.com",
  "ojrq.net",
  "sjv.io",
  "pxf.io",
  "evyy.net",
  // Profitshare / eMAG
  "profitshare.ro",
  "emag.ro",
  // Webgains
  "webgains.com",
  // DJI / Insta360
  "dji.com",
  "insta360.com",
  // Official brand stores
  "bluettipower.eu",
  "bluettipower.com",
  "eufymake.com",
  "mammotion.com",
  "ankersolix.com",
  "anker.com",
  "roborock.com",
  "starlink.com",
  "beatbot.com",
] as const;

const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const ID_RE = /^tech-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCIES = new Set(["EUR", "USD", "RON"]);
const NETWORKS = new Set([
  "Impact.com",
  "Profitshare (eMAG)",
  "Webgains",
  "Direct",
]);
const FORBIDDEN_KEYS = [
  "commission",
  "comision",
  "payout",
  "earnings",
  "castig",
  "câștig",
  "cpc",
  "epc",
  "rate",
  "internal_note",
  "nota_interna",
];

const EXPECTED_SLUGS = [
  "bluetti-apex-300",
  "eufymake-e1",
  "mammotion-luba-4-awd",
  "anker-solix-s2000",
  "roborock-saros-20",
  "starlink-mini",
  "beatbot-aquasense-2-pro",
  "dji-osmo-pocket-3",
  "insta360-x5",
] as const;

export type TechCatalogRecord = {
  id: string;
  slug: string;
  titlu_ro: string;
  brand: string;
  categorie: string;
  varianta: string;
  pret_verificat: { valoare: number; moneda: TechCurrency };
  produs_url: string;
  official_url: string;
  imagine_url: string;
  retea_afiliere: string;
  descriere_card_ro: string;
  specificatii_cheie: [string, string, string];
  verificare: { data: string; produs: string };
  disponibilitate_verificata?: string;
  data_verificarii?: string;
  affiliate_url: string | null;
  published: boolean;
  featured: boolean;
  featured_order: number | null;
};

export type TechCatalogEnv = {
  VERCEL_ENV?: string;
  NODE_ENV?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hostAllowed(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  return TECH_AFFILIATE_ALLOWED_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function isAllowedTechAffiliateUrl(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  return hostAllowed(parsed.hostname);
}

function assertHttpsUrl(url: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${label} is not a URL`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`${label} must be https`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${label} has credentials`);
  }
}

function assertNoForbiddenKeys(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenKeys(item, `${path}[${index}]`));
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, nested] of Object.entries(value)) {
    const lowered = key.toLowerCase();
    if (FORBIDDEN_KEYS.some((banned) => lowered.includes(banned))) {
      throw new Error(`tech catalog ${path} has forbidden key ${key}`);
    }
    assertNoForbiddenKeys(nested, `${path}.${key}`);
  }
}

function readString(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function parseRecord(raw: unknown, index: number): TechCatalogRecord {
  if (!isRecord(raw)) {
    throw new Error(`tech catalog row ${index} is not an object`);
  }
  assertNoForbiddenKeys(raw, `row ${index}`);

  const id = readString(raw.id, `row ${index} id`);
  const slug = readString(raw.slug, `row ${index} slug`);
  if (!ID_RE.test(id)) throw new Error(`tech ${slug} id is invalid`);
  if (!SLUG_RE.test(slug)) throw new Error(`tech slug is not a catalog slug: ${slug}`);
  if (slug.includes("ledger") || raw.brand === "Ledger") {
    throw new Error("Ledger does not belong in the Tech catalog");
  }

  const pret = raw.pret_verificat;
  if (!isRecord(pret) || typeof pret.valoare !== "number" || !Number.isFinite(pret.valoare)) {
    throw new Error(`tech ${slug} needs a verified price`);
  }
  if (typeof pret.moneda !== "string" || !CURRENCIES.has(pret.moneda)) {
    throw new Error(`tech ${slug} currency is invalid`);
  }

  const specs = raw.specificatii_cheie;
  if (!Array.isArray(specs) || specs.length !== 3 || specs.some((item) => typeof item !== "string" || !item.trim())) {
    throw new Error(`tech ${slug} needs exactly 3 key specs`);
  }

  const verificare = raw.verificare;
  if (!isRecord(verificare)) throw new Error(`tech ${slug} needs verification`);
  const verifiedAt = readString(verificare.data, `tech ${slug} verification date`);
  if (!DATE_RE.test(verifiedAt)) throw new Error(`tech ${slug} verification date is not YYYY-MM-DD`);

  const produsUrl = readString(raw.produs_url, `tech ${slug} produs_url`);
  assertHttpsUrl(produsUrl, `tech ${slug} produs_url`);
  const officialUrl = readString(raw.official_url, `tech ${slug} official_url`);
  assertHttpsUrl(officialUrl, `tech ${slug} official_url`);
  if (!isAllowedTechAffiliateUrl(officialUrl)) {
    throw new Error(`tech ${slug} official_url host is not allowed`);
  }
  if (officialUrl !== produsUrl) {
    throw new Error(`tech ${slug} official_url must match the verified produs_url`);
  }
  const imagineUrl = readString(raw.imagine_url, `tech ${slug} imagine_url`);
  if (imagineUrl !== `/images/tech-recomandat/${slug}.webp`) {
    throw new Error(`tech ${slug} imagine_url must be the local catalog image`);
  }

  const network = readString(raw.retea_afiliere, `tech ${slug} retea_afiliere`);
  if (!NETWORKS.has(network)) throw new Error(`tech ${slug} affiliate network is unknown`);

  let affiliateUrl: string | null = null;
  if (raw.affiliate_url !== null) {
    if (typeof raw.affiliate_url !== "string") {
      throw new Error(`tech ${slug} affiliate_url must be a string or null`);
    }
    const trimmed = raw.affiliate_url.trim();
    if (!trimmed) {
      throw new Error(`tech ${slug} affiliate_url is empty`);
    }
    if (!isAllowedTechAffiliateUrl(trimmed)) {
      throw new Error(`tech ${slug} affiliate_url is not an allowed https URL`);
    }
    affiliateUrl = trimmed;
  }

  let disponibilitateVerificata: string | undefined;
  if (raw.disponibilitate_verificata != null && raw.disponibilitate_verificata !== "") {
    const availability = verifiedSchemaAvailability(raw.disponibilitate_verificata);
    if (!availability) {
      throw new Error(`tech ${slug} disponibilitate_verificata must be a schema.org availability URL`);
    }
    disponibilitateVerificata = availability;
  }

  let dataVerificarii: string | undefined;
  if (raw.data_verificarii != null && raw.data_verificarii !== "") {
    const checkedOn = verifiedAvailabilityDate(raw.data_verificarii);
    if (!checkedOn) {
      throw new Error(`tech ${slug} data_verificarii is not YYYY-MM-DD`);
    }
    dataVerificarii = checkedOn;
  }
  if (Boolean(disponibilitateVerificata) !== Boolean(dataVerificarii)) {
    throw new Error(`tech ${slug} needs both disponibilitate_verificata and data_verificarii`);
  }

  if (typeof raw.published !== "boolean") throw new Error(`tech ${slug} published must be boolean`);
  if (typeof raw.featured !== "boolean") throw new Error(`tech ${slug} featured must be boolean`);

  let featuredOrder: number | null = null;
  if (raw.featured) {
    if (typeof raw.featured_order !== "number" || !Number.isInteger(raw.featured_order)) {
      throw new Error(`tech ${slug} featured_order must be an integer`);
    }
    featuredOrder = raw.featured_order;
  } else if (raw.featured_order !== null) {
    throw new Error(`tech ${slug} featured_order must be null when not featured`);
  }

  return {
    id,
    slug,
    titlu_ro: readString(raw.titlu_ro, `tech ${slug} titlu_ro`),
    brand: readString(raw.brand, `tech ${slug} brand`),
    categorie: readString(raw.categorie, `tech ${slug} categorie`),
    varianta: readString(raw.varianta, `tech ${slug} varianta`),
    pret_verificat: { valoare: pret.valoare, moneda: pret.moneda as TechCurrency },
    produs_url: produsUrl,
    official_url: officialUrl,
    imagine_url: imagineUrl,
    retea_afiliere: network,
    descriere_card_ro: readString(raw.descriere_card_ro, `tech ${slug} descriere_card_ro`),
    specificatii_cheie: [specs[0].trim(), specs[1].trim(), specs[2].trim()],
    verificare: {
      data: verifiedAt,
      produs: readString(verificare.produs, `tech ${slug} verification status`),
    },
    ...(disponibilitateVerificata && dataVerificarii
      ? {
          disponibilitate_verificata: disponibilitateVerificata,
          data_verificarii: dataVerificarii,
        }
      : {}),
    affiliate_url: affiliateUrl,
    published: raw.published,
    featured: raw.featured,
    featured_order: featuredOrder,
  };
}

function assertCatalogIntegrity(products: readonly TechCatalogRecord[]): void {
  if (products.length !== 9) {
    throw new Error(`tech catalog must contain exactly 9 hardware products, got ${products.length}`);
  }
  const slugs = new Set<string>();
  const ids = new Set<string>();
  const featuredOrders = new Set<number>();
  for (const item of products) {
    if (slugs.has(item.slug) || ids.has(item.id)) {
      throw new Error(`duplicate tech identity: ${item.slug}`);
    }
    slugs.add(item.slug);
    ids.add(item.id);
    if (item.featured) {
      if (item.featured_order == null || item.featured_order < 1 || item.featured_order > 5) {
        throw new Error(`tech ${item.slug} featured_order must be 1..5`);
      }
      if (featuredOrders.has(item.featured_order)) {
        throw new Error(`duplicate featured_order ${item.featured_order}`);
      }
      featuredOrders.add(item.featured_order);
    }
  }
  for (const slug of EXPECTED_SLUGS) {
    if (!slugs.has(slug)) throw new Error(`missing tech product ${slug}`);
  }
  if (featuredOrders.size !== 5) {
    throw new Error("tech catalog needs exactly 5 featured products");
  }
}

function loadCatalog(): TechCatalogRecord[] {
  if (!Array.isArray(catalogJson)) {
    throw new Error("tech catalog JSON must be an array");
  }
  const products = catalogJson.map((row, index) => parseRecord(row, index));
  assertCatalogIntegrity(products);
  return products;
}

const TECH_CATALOG = loadCatalog();

export function isTechPreviewRuntime(env: TechCatalogEnv = process.env): boolean {
  return env.VERCEL_ENV === "preview" || env.NODE_ENV !== "production";
}

export function isTechProductionRuntime(env: TechCatalogEnv = process.env): boolean {
  return env.VERCEL_ENV === "production";
}

function hasApprovedAffiliate(product: TechCatalogRecord): boolean {
  return typeof product.affiliate_url === "string" && isAllowedTechAffiliateUrl(product.affiliate_url);
}

function hasValidOfficialUrl(product: TechCatalogRecord): boolean {
  return isAllowedTechAffiliateUrl(product.official_url);
}

function hasLaunchOutbound(product: TechCatalogRecord): boolean {
  return hasApprovedAffiliate(product) || hasValidOfficialUrl(product);
}

export function techCatalogRecordsForRuntime(
  env: TechCatalogEnv = process.env,
): TechCatalogRecord[] {
  if (isTechPreviewRuntime(env) && !isTechProductionRuntime(env)) {
    return TECH_CATALOG.slice();
  }
  return TECH_CATALOG.filter((item) => item.published === true && hasLaunchOutbound(item));
}

export function hasPublishedTechProducts(): boolean {
  return TECH_CATALOG.some((item) => item.published === true && hasLaunchOutbound(item));
}

export function isTechCatalogVisible(env: TechCatalogEnv = process.env): boolean {
  return techCatalogRecordsForRuntime(env).length > 0;
}

export function formatTechPrice(
  amount: number,
  currency: TechCurrency,
  localeTag = "ro-RO",
): string {
  return new Intl.NumberFormat(localeTag, {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function shortTechTitle(title: string): string {
  const cut = title.split("–")[0]?.trim();
  return cut || title;
}

function localizedCatalogFields(product: TechCatalogRecord, localeTag: string) {
  if (localeTag.toLowerCase().startsWith("en")) {
    const english = techProductEnglishCopy(product.slug);
    if (!english) {
      throw new Error(`tech ${product.slug} is missing English catalog copy`);
    }
    return {
      title: english.title,
      category: english.category,
      variant: english.variant,
      description: english.description,
      specs: english.specs,
    };
  }
  return {
    title: product.titlu_ro,
    category: product.categorie,
    variant: product.varianta,
    description: product.descriere_card_ro,
    specs: product.specificatii_cheie,
  };
}

function toPublicProduct(product: TechCatalogRecord, localeTag: string): TechPublicProduct {
  const validAffiliateUrl = hasApprovedAffiliate(product) ? product.affiliate_url : null;
  const validOfficialUrl = hasValidOfficialUrl(product) ? product.official_url : null;
  const resolved = resolveTechOutbound({
    affiliateUrl: validAffiliateUrl,
    officialUrl: validOfficialUrl,
  });
  if (!resolved.outboundUrl) {
    throw new Error(`tech ${product.slug} has no valid outbound URL`);
  }
  const localized = localizedCatalogFields(product, localeTag);
  return {
    id: product.id,
    slug: product.slug,
    titlu_ro: localized.title,
    titlu_scurt: shortTechTitle(localized.title),
    brand: product.brand,
    categorie: localized.category,
    varianta: localized.variant,
    pret_verificat: product.pret_verificat,
    pret_formatat: formatTechPrice(product.pret_verificat.valoare, product.pret_verificat.moneda, localeTag),
    descriere_card_ro: localized.description,
    specificatii_cheie: localized.specs,
    verifiedAt: product.verificare.data,
    ...(product.disponibilitate_verificata && product.data_verificarii
      ? {
          disponibilitate_verificata: product.disponibilitate_verificata,
          data_verificarii: product.data_verificarii,
        }
      : {}),
    imagineUrl: product.imagine_url,
    outboundUrl: resolved.outboundUrl,
    isAffiliate: resolved.isAffiliate,
    affiliateNetwork: product.retea_afiliere,
    featured: product.featured,
    featuredOrder: product.featured_order,
    ctaStore: product.slug === "starlink-mini" ? "emag" : "brand",
  };
}

export function techCatalogForPage(
  localeTag = "ro-RO",
  env: TechCatalogEnv = process.env,
): TechPublicProduct[] {
  return techCatalogRecordsForRuntime(env).map((item) => toPublicProduct(item, localeTag));
}

export function techFeaturedForHome(
  localeTag = "ro-RO",
  env: TechCatalogEnv = process.env,
): TechPublicProduct[] {
  return techCatalogForPage(localeTag, env)
    .filter((item) => item.featured)
    .sort((a, b) => (a.featuredOrder ?? 99) - (b.featuredOrder ?? 99));
}

export function techCategoriesForPage(
  localeTag = "ro-RO",
  env: TechCatalogEnv = process.env,
): string[] {
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const item of techCatalogForPage(localeTag, env)) {
    if (seen.has(item.categorie)) continue;
    seen.add(item.categorie);
    categories.push(item.categorie);
  }
  return categories;
}
