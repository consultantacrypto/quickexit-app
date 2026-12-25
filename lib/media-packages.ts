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
  ro: {
    title: "Clipuri pentru anunțul tău pe QuickExit",
    description:
      "Ceri clipuri de vânzare pentru mașina sau proprietatea de pe QuickExit. Trimiți cererea de pe site, iar echipa te contactează în cel mult 24 de ore.",
    heroTitle: "Clipuri pentru anunțul tău",
    heroIntro:
      "De pe QuickExit ceri materialele de promovare pentru vânzare. Completezi formularul de pe această pagină, iar noi revenim cu pașii următori.",
  },
  en: {
    title: "Sale clips for your QuickExit listing",
    description:
      "Request sale clips for the car or property on your QuickExit listing. Send the form on this page and the team replies within 24 hours.",
    heroTitle: "Sale clips for your listing",
    heroIntro:
      "From QuickExit you can request promotional clips for a sale. Fill in the form on this page and we will come back with the next steps.",
  },
} as const;

export function listingReferenceForMediaPackage(
  mediaPackage: MediaServicePackageId,
): { durationDays: number | null; referenceRon: number | null } {
  if (mediaPackage === "esential") return { durationDays: 30, referenceRon: 99 };
  if (mediaPackage === "accelerare") return { durationDays: 60, referenceRon: 179 };
  return { durationDays: null, referenceRon: null };
}

export const MEDIA_SERVICE_PLATFORMS = [
  "YouTube Shorts",
  "TikTok",
  "Instagram",
  "Facebook",
  "X",
  "LinkedIn",
] as const;

export const MEDIA_SERVICE_CHANNEL_IDS = [
  "youtube",
  "instagram",
  "facebook",
  "tiktok",
  "linkedin",
  "x_corporate",
] as const;
export type MediaServiceChannelId = (typeof MEDIA_SERVICE_CHANNEL_IDS)[number];

export type MediaServiceChannelCapability = {
  id: MediaServiceChannelId;
  label: string;
  account: "quickexit_corporate";
  guaranteed: boolean;
  pendingVerification: boolean;
  personalAccountForbidden: boolean;
};

/**
 * Structured channel capability. Public package copy stays unchanged until CEO
 * chooses Option B/C. Guaranteed today: YouTube, Instagram, Facebook on
 * QuickExit corporate accounts only. TikTok / LinkedIn / X corporate remain
 * optional pending verification. Daniel's personal X account is never used.
 */
export const MEDIA_SERVICE_CHANNEL_CAPABILITIES: Record<
  MediaServiceChannelId,
  MediaServiceChannelCapability
> = {
  youtube: {
    id: "youtube",
    label: "YouTube Shorts",
    account: "quickexit_corporate",
    guaranteed: true,
    pendingVerification: false,
    personalAccountForbidden: true,
  },
  instagram: {
    id: "instagram",
    label: "Instagram Reels",
    account: "quickexit_corporate",
    guaranteed: true,
    pendingVerification: false,
    personalAccountForbidden: true,
  },
  facebook: {
    id: "facebook",
    label: "Facebook Reels",
    account: "quickexit_corporate",
    guaranteed: true,
    pendingVerification: false,
    personalAccountForbidden: true,
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    account: "quickexit_corporate",
    guaranteed: false,
    pendingVerification: true,
    personalAccountForbidden: true,
  },
  linkedin: {
    id: "linkedin",
    label: "LinkedIn",
    account: "quickexit_corporate",
    guaranteed: false,
    pendingVerification: true,
    personalAccountForbidden: true,
  },
  x_corporate: {
    id: "x_corporate",
    label: "X",
    account: "quickexit_corporate",
    guaranteed: false,
    pendingVerification: true,
    personalAccountForbidden: true,
  },
};

export const MEDIA_SERVICE_DISTRIBUTION_OPTION = "guaranteed_three_corporate_channels" as const;

export const MEDIA_SERVICE_GUARANTEED_CHANNELS = [
  "YouTube Shorts",
  "Instagram Reels",
  "Facebook Reels",
] as const;

export const MEDIA_SERVICE_PENDING_CHANNELS = ["TikTok", "LinkedIn", "X"] as const;

export type MediaServicePackageScope = {
  videoVariants: string;
  organicPublications: string;
  guaranteedChannels: string;
  listingDuration: string;
  revisionRounds: string;
  productionTurnaround: string;
  campaignDuration: string;
  performanceReporting: string;
  paidAdsBudget: string;
};

export type MediaServicePackage = {
  id: MediaServicePackageId;
  name: string;
  priceRon: number | null;
  priceLabel: string;
  clipLabel: string;
  audience: string;
  includes: string[];
  platforms: readonly string[];
  pendingPlatforms: readonly string[];
  includedListingLabel: string | null;
  includedListingReferenceRon: number | null;
  scope: MediaServicePackageScope;
  popular?: boolean;
};

export const MEDIA_SERVICE_SCOPE_LABELS: Array<{
  key: keyof MediaServicePackageScope;
  label: string;
}> = [
  { key: "videoVariants", label: "Variante video livrate" },
  { key: "organicPublications", label: "Publicări organice totale" },
  { key: "guaranteedChannels", label: "Canale garantate" },
  { key: "listingDuration", label: "Durată listare inclusă" },
  { key: "revisionRounds", label: "Runde de revizii" },
  { key: "productionTurnaround", label: "Termen de producție" },
  { key: "campaignDuration", label: "Durată campanie" },
  { key: "performanceReporting", label: "Raport de performanță" },
  { key: "paidAdsBudget", label: "Buget de advertising plătit" },
];

export const MEDIA_SERVICE_PACKAGES: Record<MediaServicePackageId, MediaServicePackage> = {
  esential: {
    id: "esential",
    name: "Esențial",
    priceRon: 1000,
    priceLabel: "1.000 RON",
    clipLabel: "5 clipuri",
    audience: "Mașini și apartamente standard",
    includes: [
      "5 clipuri pentru o proprietate sau o mașină",
      "Fișiere MP4 pentru canalele tale",
      "Plan personalizat de promovare",
      "Campanie organică pe canalele corporate garantate",
      "Listare QuickExit inclusă — 30 de zile",
    ],
    platforms: ["YouTube Shorts", "Instagram Reels", "Facebook Reels"],
    pendingPlatforms: ["TikTok", "LinkedIn", "X"],
    includedListingLabel: "Listare QuickExit inclusă — 30 de zile",
    includedListingReferenceRon: 99,
    scope: {
      videoVariants: "5 variante video",
      organicPublications: "25 de publicări organice planificate (5 clipuri × 5 canale), după confirmarea TikTok și X",
      guaranteedChannels: "YouTube Shorts, Instagram Reels, Facebook Reels",
      listingDuration: "30 de zile, începând la publicare. Valoare de referință standalone: 99 RON (aceleași beneficii economy).",
      revisionRounds: "1 rundă de revizii",
      productionTurnaround:
        "Maximum 24h pentru MP4 și plan în zilele cu cel mult 5 comenzi plătite, după plată confirmată, materiale complete și alegerea opțiunii de listare. Altfel, termen confirmat separat.",
      campaignDuration: "7 zile",
      performanceReporting: "Nu este inclus în Esențial",
      paidAdsBudget: "Nu este inclus",
    },
  },
  accelerare: {
    id: "accelerare",
    name: "Accelerare",
    priceRon: 2000,
    priceLabel: "2.000 RON",
    clipLabel: "10 clipuri + strategie & raport",
    audience: "Proprietăți 180.000–500.000 € și mașini premium",
    includes: [
      "10 clipuri pentru o proprietate sau o mașină, 2 concepte creative",
      "Fișiere MP4 pentru canalele tale",
      "Plan personalizat de promovare",
      "Campanie organică pe canalele corporate garantate",
      "Raport de performanță după colectarea datelor",
      "Listare QuickExit inclusă — 60 de zile",
    ],
    platforms: ["YouTube Shorts", "Instagram Reels", "Facebook Reels"],
    pendingPlatforms: ["TikTok", "LinkedIn", "X"],
    includedListingLabel: "Listare QuickExit inclusă — 60 de zile",
    includedListingReferenceRon: 179,
    scope: {
      videoVariants: "10 variante video",
      organicPublications: "50 de publicări organice planificate (10 clipuri × 5 canale), după confirmarea TikTok și X",
      guaranteedChannels: "YouTube Shorts, Instagram Reels, Facebook Reels",
      listingDuration:
        "60 de zile, începând la publicare. Listare validată, cu beneficiile aplicabile ale Camerei de Negociere. Valoare de referință standalone: 179 RON (aceleași beneficii urgent).",
      revisionRounds: "2 runde de revizii",
      productionTurnaround:
        "Maximum 24h pentru MP4 și plan în zilele cu cel mult 5 comenzi plătite, după plată confirmată, materiale complete și alegerea opțiunii de listare. Altfel, termen confirmat separat.",
      campaignDuration: "14 zile",
      performanceReporting: "Livrat după colectarea datelor de campanie",
      paidAdsBudget: "Nu este inclus",
    },
    popular: true,
  },
  custom: {
    id: "custom",
    name: "Custom / Portofoliu",
    priceRon: null,
    priceLabel: "La cerere",
    clipLabel: "Clipuri la cerere",
    audience:
      "Vile peste 500.000 €, hoteluri, comercial, terenuri mari, dezvoltatori, dealeri multi-activ",
    includes: [
      "Număr personalizat de clipuri",
      "Video lung / interviu",
      "Strategie completă de vânzare",
      "Conexiune cu rețeaua de cumpărători",
    ],
    platforms: ["YouTube Shorts", "Instagram Reels", "Facebook Reels"],
    pendingPlatforms: ["TikTok", "LinkedIn", "X"],
    includedListingLabel: null,
    includedListingReferenceRon: null,
    scope: {
      videoVariants: "La cerere",
      organicPublications: "La cerere",
      guaranteedChannels: "YouTube Shorts, Instagram Reels, Facebook Reels",
      listingDuration: "Stabilită în ofertă",
      revisionRounds: "Stabilite în ofertă",
      productionTurnaround: "Stabilită în ofertă",
      campaignDuration: "La cerere",
      performanceReporting: "La cerere",
      paidAdsBudget: "Nu este inclus, decât dacă oferta spune altfel",
    },
  },
};

export const MEDIA_SERVICE_SHOWCASE = [
  {
    id: "imobiliare",
    format: "Imobiliare Premium",
    hook: "Apartament gata de mutat. Preț clar. Vizionare rapidă.",
    priceTag: "185.000 €",
    poster: null,
    youtubeUrl: "https://youtube.com/shorts/b2wJ04bEJJs",
  },
  {
    id: "auto",
    format: "Auto",
    hook: "Mașină verificată. Istoric clar. Programare azi.",
    priceTag: "42.900 €",
    poster: null,
    youtubeUrl: "https://youtube.com/shorts/KH__KGaZui0",
  },
  {
    id: "vila",
    format: "Vilă / Investiție",
    hook: "Randament și locație. Pentru cumpărători de investiție.",
    priceTag: "La cerere",
    poster: null,
    youtubeUrl: "https://youtube.com/shorts/VpioLWUOnHI",
  },
] as const;

export const MEDIA_SERVICE_SHOOTING_GUIDE = [
  {
    title: "Șterge lentila",
    body: "O lentilă curată face diferența dintre un clip clar și unul cețos.",
  },
  {
    title: "Lumină naturală",
    body: "Filmează ziua, lângă fereastră sau afară. Evită contre-jour puternic.",
  },
  {
    title: "Unghiuri cheie",
    body: "Interior și exterior: față, lateral, living, bucătărie, dormitor sau habitaclu.",
  },
  {
    title: "Detalii care vând",
    body: "Finisaje, kilometraj, view, parcare, avarii — ce întreabă cumpărătorul primul.",
  },
  {
    title: "Trimite din telefon",
    body: "Pozele și clipurile scurte ajung. Noi facem scriptul, vocea, editarea și distribuția.",
  },
] as const;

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
    body: "Ne lași linkul QuickExit sau de pe imobiliare.ro, olx.ro, anuntul.ro. Dacă nu ai link public, folosești fallback-ul manual din formular.",
  },
  {
    title: "Filmăm și edităm",
    body: "Facem script, voce în română, editare, hook, preț și CTA.",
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
    a: "Momentan înregistrăm cererea și te contactăm. Plata online se activează separat, după confirmare. Poți alege și ordin de plată. Producția începe numai după confirmarea încasării.",
  },
  {
    q: "Ce se întâmplă dacă nu am un link public?",
    a: "Bifează fallback-ul manual și descrie activul: tip, locație, preț și ce trebuie filmat. Revenim cu pașii pentru poze sau clipuri.",
  },
  {
    q: "Ce pachet mi se potrivește?",
    a: "Alege tipul de activ. Pentru Auto și Apartament recomandăm Esențial. Peste 180.000 €, Accelerare. Peste 500.000 € sau pentru portofoliu, Custom.",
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
