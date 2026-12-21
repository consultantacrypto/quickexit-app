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
    "Producție video de vânzare, nu doar clipuri AI: voce în română, hook, preț și distribuție pe 6 canale. Pachete Esențial, Accelerare și Custom.",
} as const;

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
    label: "Instagram",
    account: "quickexit_corporate",
    guaranteed: true,
    pendingVerification: false,
    personalAccountForbidden: true,
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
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

export const MEDIA_SERVICE_DISTRIBUTION_OPTION = "baseline_copy_pending_ceo" as const;

export type MediaServicePackageScope = {
  distinctAssets: string;
  creativeConcepts: string;
  videoVariants: string;
  publications: string;
  distributionDuration: string;
  revisionPolicy: string;
  deliveryTime: string;
  usageRights: string;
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
  scope: MediaServicePackageScope;
  popular?: boolean;
};

export const MEDIA_SERVICE_SCOPE_LABELS: Array<{
  key: keyof MediaServicePackageScope;
  label: string;
}> = [
  { key: "distinctAssets", label: "Active distincte" },
  { key: "creativeConcepts", label: "Concepte creative" },
  { key: "videoVariants", label: "Variante video" },
  { key: "publications", label: "Publicări" },
  { key: "distributionDuration", label: "Durată distribuție" },
  { key: "revisionPolicy", label: "Revizii" },
  { key: "deliveryTime", label: "Termen de livrare" },
  { key: "usageRights", label: "Drepturi de utilizare" },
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
      "5 clipuri verticale orientate pe vânzare",
      "Voce în română, hook, preț și CTA",
      "Text optimizat pentru anunț",
      "Distribuție pe canalele QuickExit",
    ],
    platforms: ["YouTube Shorts", "TikTok", "Instagram", "Facebook"],
    scope: {
      distinctAssets: "1 activ",
      creativeConcepts: "1 concept creativ",
      videoVariants: "5 variante video",
      publications: "4 publicări (Shorts, TikTok, Instagram, Facebook)",
      distributionDuration: "7 zile",
      revisionPolicy: "1 rundă de revizii după prima livrare",
      deliveryTime: "5 zile lucrătoare după materiale complete",
      usageRights:
        "Folosești clipurile pe canalele tale. QuickExit le poate publica pe canalele proprii pe durata pachetului.",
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
      "10 clipuri din unghiuri diferite",
      "Strategie de vânzare și optimizare anunț",
      "Distribuție completă pe 6 canale",
      "Raport de rezultate",
    ],
    platforms: ["YouTube Shorts", "TikTok", "Instagram", "Facebook", "X", "LinkedIn"],
    scope: {
      distinctAssets: "1 activ",
      creativeConcepts: "2 concepte creative",
      videoVariants: "10 variante video",
      publications: "6 publicări (toate canalele pachetului)",
      distributionDuration: "14 zile",
      revisionPolicy: "2 runde de revizii după prima livrare",
      deliveryTime: "7 zile lucrătoare după materiale complete",
      usageRights:
        "Folosești clipurile pe canalele tale. QuickExit le poate publica pe canalele proprii pe durata pachetului.",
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
    platforms: ["YouTube Shorts", "TikTok", "Instagram", "Facebook", "X", "LinkedIn"],
    scope: {
      distinctAssets: "Portofoliu, la cerere",
      creativeConcepts: "La cerere",
      videoVariants: "La cerere",
      publications: "La cerere",
      distributionDuration: "La cerere",
      revisionPolicy: "Stabilită în ofertă",
      deliveryTime: "Stabilită în ofertă",
      usageRights: "Stabilite în ofertă, înainte de producție",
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
    a: "Momentan înregistrăm cererea și te contactăm. Plata online se activează separat, după confirmare. Poți alege și ordin de plată; producția începe numai după confirmarea încasării.",
  },
  {
    q: "Ce se întâmplă dacă nu am un link public?",
    a: "Bifează fallback-ul manual și descrie activul: tip, locație, preț și ce trebuie filmat. Revenim cu pașii pentru poze sau clipuri.",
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
