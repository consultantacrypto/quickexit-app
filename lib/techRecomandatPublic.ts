/**
 * Client-safe public types and constants for the Tech catalog.
 * No unpublished flags and no commission fields.
 */

export const TECH_OUTBOUND_REL = "sponsored noopener noreferrer nofollow";
export const TECH_OFFICIAL_REL = "noopener noreferrer";

export const TECH_AFFILIATE_DISCLOSURE_RO =
  "Unele linkuri din acest catalog sunt sau vor deveni linkuri de partener, marcate clar pe fiecare card. QuickExit poate primi un comision la achizițiile prin linkuri de partener, fără costuri suplimentare pentru tine. Produsele sunt vândute și livrate de magazinele oficiale sau partenere.";

export const TECH_AFFILIATE_DISCLOSURE_EN =
  "Some links in this catalog are or will become partner links, marked clearly on each card. QuickExit may earn a commission on purchases through partner links, at no extra cost to you. Products are sold and shipped by the official or partner stores.";

export const TECH_PRICE_NOTE_RO =
  "Preț verificat la 27.12.2026. Prețul final și disponibilitatea sunt cele de pe site-ul magazinului.";

export const TECH_PRICE_NOTE_EN =
  "Price checked on 27.12.2026. The final price and availability are those on the store website.";

export type TechCurrency = "EUR" | "USD" | "RON";

export type TechPublicProduct = {
  id: string;
  slug: string;
  titlu_ro: string;
  titlu_scurt: string;
  brand: string;
  categorie: string;
  varianta: string;
  pret_verificat: { valoare: number; moneda: TechCurrency };
  pret_formatat: string;
  descriere_card_ro: string;
  specificatii_cheie: [string, string, string];
  verifiedAt: string;
  disponibilitate_verificata?: string;
  data_verificarii?: string;
  imagineUrl: string;
  outboundUrl: string;
  isAffiliate: boolean;
  affiliateNetwork: string;
  featured: boolean;
  featuredOrder: number | null;
  ctaStore: "brand" | "emag";
};

function isHttpsUrl(value: string | null | undefined): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function resolveTechOutbound(input: {
  affiliateUrl: string | null;
  officialUrl: string | null;
}): { outboundUrl: string | null; isAffiliate: boolean; rel: string } {
  const validAffiliateUrl = isHttpsUrl(input.affiliateUrl) ? input.affiliateUrl : null;
  const validOfficialUrl = isHttpsUrl(input.officialUrl) ? input.officialUrl : null;
  const outboundUrl = validAffiliateUrl ?? validOfficialUrl;
  const isAffiliate = Boolean(validAffiliateUrl);
  return {
    outboundUrl,
    isAffiliate,
    rel: isAffiliate ? TECH_OUTBOUND_REL : TECH_OFFICIAL_REL,
  };
}
