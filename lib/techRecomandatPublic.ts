/**
 * Client-safe public types and constants for the Tech catalog.
 * No catalog rows, no official product URLs, no unpublished flags.
 */

export const TECH_OUTBOUND_REL = "sponsored noopener noreferrer nofollow";

export const TECH_AFFILIATE_DISCLOSURE_RO =
  "Linkuri de partener: QuickExit poate primi un comision dacă cumperi prin aceste linkuri, fără costuri suplimentare pentru tine. Produsele sunt vândute și livrate de magazinele partenere.";

export const TECH_PRICE_NOTE_RO =
  "Preț verificat la 27.12.2026. Prețul final și disponibilitatea sunt cele de pe site-ul magazinului.";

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
  affiliateUrl: string | null;
  affiliateNetwork: string;
  featured: boolean;
  featuredOrder: number | null;
  awaitingApproval: boolean;
  ctaStore: "brand" | "emag";
};
