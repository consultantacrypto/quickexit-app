/**
 * Servicii Media — single source of truth for packages, prices, and copy.
 * Change prices and texts here; the public page reads this file.
 */

export const MEDIA_SERVICE_PACKAGE_IDS = ["esential", "accelerare", "custom"] as const;
export type MediaServicePackageId = (typeof MEDIA_SERVICE_PACKAGE_IDS)[number];

export const MEDIA_SERVICE_ASSET_TYPES = [
  "auto",
  "apartament",
  "vila_teren",
  "comercial",
] as const;
export type MediaServiceAssetType = (typeof MEDIA_SERVICE_ASSET_TYPES)[number];

export const MEDIA_SERVICE_VALUE_THRESHOLDS_EUR = {
  accelerare: 180_000,
  custom: 500_000,
} as const;

export const MEDIA_SERVICE_PAGE_PATH = "/servicii-media";

export const MEDIA_SERVICE_SEO = {
  title: "Servicii media pentru vânzare rapidă | Quick Exit",
  description:
    "Clipuri verticale pentru vânzare rapidă: pachete Esențial, Accelerare și Custom. Trimite anunțul și te contactăm în cel mult 24h.",
} as const;

export type MediaServicePackage = {
  id: MediaServicePackageId;
  name: string;
  priceRon: number | null;
  priceLabel: string;
  audience: string;
  includes: string[];
};

export const MEDIA_SERVICE_PACKAGES: Record<MediaServicePackageId, MediaServicePackage> = {
  esential: {
    id: "esential",
    name: "Esențial",
    priceRon: 1000,
    priceLabel: "1.000 RON",
    audience: "Mașini și apartamente standard",
    includes: [
      "5 clipuri verticale orientate pe vânzare (YouTube Shorts, TikTok, Instagram, Facebook Reels)",
      "Text optimizat",
      "Listare și distribuție pe canalele QuickExit",
    ],
  },
  accelerare: {
    id: "accelerare",
    name: "Accelerare",
    priceRon: 2000,
    priceLabel: "2.000 RON",
    audience: "Proprietăți 180.000–500.000 € și mașini premium",
    includes: [
      "10 clipuri din unghiuri diferite",
      "Strategie de vânzare și optimizare anunț",
      "Distribuție completă (inclusiv X și LinkedIn unde e relevant)",
      "Raport de rezultate",
    ],
  },
  custom: {
    id: "custom",
    name: "Custom / Portofoliu",
    priceRon: null,
    priceLabel: "La cerere",
    audience:
      "Vile peste 500.000 €, hoteluri, comercial, terenuri mari, dezvoltatori, dealeri multi-activ",
    includes: [
      "Număr personalizat de clipuri",
      "Video lung / interviu",
      "Strategie completă de vânzare",
      "Conexiune cu rețeaua de cumpărători",
    ],
  },
};

export const MEDIA_SERVICE_ASSET_OPTIONS: Array<{
  id: MediaServiceAssetType;
  label: string;
  note: string;
}> = [
  {
    id: "auto",
    label: "Auto",
    note: "Mașină premium → Accelerare",
  },
  {
    id: "apartament",
    label: "Apartament",
    note: "Peste 180.000 € → Accelerare",
  },
  {
    id: "vila_teren",
    label: "Vilă & Teren",
    note: "Peste 500.000 € → Custom",
  },
  {
    id: "comercial",
    label: "Comercial & Portofoliu",
    note: "Ofertă personalizată",
  },
];

export const MEDIA_SERVICE_HOW_STEPS = [
  {
    title: "Trimiți anunțul",
    body: "Ne lași linkul QuickExit sau de pe imobiliare.ro, olx.ro, anuntul.ro — sau alt link public.",
  },
  {
    title: "Filmăm și edităm",
    body: "Pregătim clipuri verticale orientate pe vânzare, cu text optimizat pentru cumpărători.",
  },
  {
    title: "Distribuim + raport",
    body: "Publicăm pe canalele potrivite pachetului și, la Accelerare, primești raport de rezultate.",
  },
] as const;

export const MEDIA_SERVICE_FAQ = [
  {
    q: "Cât durează până mă contactați?",
    a: "Te contactăm în cel mult 24 de ore după ce trimiți formularul.",
  },
  {
    q: "Pot trimite un anunț care nu e pe QuickExit?",
    a: "Da. Acceptăm link QuickExit sau un link extern de pe imobiliare.ro, olx.ro, anuntul.ro ori alt site public.",
  },
  {
    q: "Când plătesc pachetul?",
    a: "Momentan înregistrăm cererea și te contactăm. Plata online se activează separat, după confirmare.",
  },
  {
    q: "Ce pachet mi se potrivește?",
    a: "Alege tipul de activ. Pentru Auto și Apartament recomandăm Esențial; peste 180.000 €, Accelerare. Peste 500.000 € sau pentru portofoliu, Custom.",
  },
] as const;

export function isMediaServicePackageId(value: unknown): value is MediaServicePackageId {
  return (
    typeof value === "string" &&
    (MEDIA_SERVICE_PACKAGE_IDS as readonly string[]).includes(value)
  );
}

export function isMediaServiceAssetType(value: unknown): value is MediaServiceAssetType {
  return (
    typeof value === "string" &&
    (MEDIA_SERVICE_ASSET_TYPES as readonly string[]).includes(value)
  );
}

export function parseEstimatedValueEur(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric =
    typeof value === "number" ? value : Number(String(value).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return Math.round(numeric);
}

/**
 * Recommended package from asset type and optional estimated value (€).
 * Thresholds: 180.000 € → Accelerare, 500.000 € → Custom.
 */
export function recommendMediaServicePackage(
  assetType: MediaServiceAssetType,
  estimatedValueEur?: number | null,
): MediaServicePackageId {
  if (assetType === "comercial") return "custom";

  const value = parseEstimatedValueEur(estimatedValueEur ?? null);
  if (value !== null) {
    if (value >= MEDIA_SERVICE_VALUE_THRESHOLDS_EUR.custom) return "custom";
    if (value >= MEDIA_SERVICE_VALUE_THRESHOLDS_EUR.accelerare) return "accelerare";
  }

  if (assetType === "vila_teren") return "accelerare";
  return "esential";
}

export function mediaServicePackageCta(packageId: MediaServicePackageId): "order" | "quote" {
  return packageId === "custom" ? "quote" : "order";
}
