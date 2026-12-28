import type { PageLocale } from "@/lib/seo";

export type TechFaqItem = {
  question: string;
  answer: string;
};

export type TechProductCopy = {
  title: string;
  category: string;
  variant: string;
  description: string;
  specs: [string, string, string];
  highlight: string;
};

export type TechCatalogPageCopy = {
  locale: PageLocale;
  localeTag: "ro-RO" | "en-GB";
  inLanguage: "ro-RO" | "en";
  catalogEyebrow: string;
  h1: string;
  metadataTitle: string;
  metadataDescription: string;
  collectionName: string;
  collectionDescription: string;
  itemListName: string;
  breadcrumbHome: string;
  breadcrumbCatalog: string;
  aeoHeading: string;
  aeoBody: string;
  comparisonHeading: string;
  comparisonProduct: string;
  comparisonCategory: string;
  comparisonHighlight: string;
  comparisonPrice: string;
  comparisonAnchor: string;
  catalogHeading: string;
  faqHeading: string;
  filterAll: string;
  partnerLabel: string;
  officialLabel: string;
  emagLabel: string;
  ctaBrand: string;
  ctaEmag: string;
  disclosure: string;
  priceNote: string;
  relatedHeading: string;
  relatedGadgets: string;
  relatedRealEstate: string;
  relatedAuto: string;
  relatedWallets: string;
  faqs: TechFaqItem[];
};

export const TECH_CATALOG_VERIFIED_ON = "2026-12-27";
export const TECH_CATALOG_DATE_MODIFIED = "2026-12-27";

export const TECH_COMPARISON_ORDER = [
  "bluetti-apex-300",
  "anker-solix-s2000",
  "mammotion-luba-4-awd",
  "roborock-saros-20",
  "beatbot-aquasense-2-pro",
  "starlink-mini",
  "eufymake-e1",
  "dji-osmo-pocket-3",
  "insta360-x5",
] as const;

const PRODUCT_COPY_EN: Record<string, TechProductCopy> = {
  "bluetti-apex-300": {
    title: "BLUETTI Apex 300 – home and off-grid power station",
    category: "Off-grid power",
    variant: "Apex 300, base station",
    description:
      "Keep power in the house during an outage or when you are away from the grid. BLUETTI Apex 300 starts at 2,764.8 Wh and can be expanded as you need more runtime.",
    specs: [
      "2,764.8 Wh capacity, expandable up to 58 kWh",
      "3,840 W output",
      "LiFePO4 battery and 20 ms UPS switchover",
    ],
    highlight: "2,764.8 Wh (exp. 58 kWh), 3,840 W, 20 ms UPS",
  },
  "anker-solix-s2000": {
    title: "Anker SOLIX S2000 – 2 kWh portable power station",
    category: "Off-grid power",
    variant: "S2000 Portable Power Station, base station",
    description:
      "Power a laptop, fridge and other essential appliances, even in a house without grid access. Anker SOLIX S2000 delivers 2 kWh in a compact format and can recharge in six ways.",
    specs: [
      "2 kWh capacity and 16.2 kg weight",
      "LFP battery rated for 10,000 cycles",
      "Six charging modes and seven outputs",
    ],
    highlight: "2 kWh, 16.2 kg, LFP 10,000 cycles",
  },
  "mammotion-luba-4-awd": {
    title: "Mammotion LUBA 4 AWD 3000F – wire-free robot lawn mower",
    category: "Garden robots",
    variant: "LUBA 4 AWD 3000F | 3000㎡ / Standard",
    description:
      "Leave the lawn to a robot that works without a perimeter wire and without installing an RTK antenna. LUBA 4 AWD has all-wheel drive and climbs slopes of up to 80%.",
    specs: [
      "No perimeter wire; 360° LiDAR, NetRTK and four cameras",
      "All-wheel drive for slopes of up to 80%",
      "3000F version for 3,000 m²",
    ],
    highlight: "No wire / RTK, 360° LiDAR, 80% slopes",
  },
  "roborock-saros-20": {
    title: "Roborock Saros 20 – robot vacuum that climbs thresholds",
    category: "Home robots",
    variant: "Saros 20, main listed offer (SKU RRDE-Saros205-M1)",
    description:
      "A robot vacuum that climbs double thresholds of up to 8.8 cm and cleans room edges. The RockDock station cleans itself with hot water, so there is less for you to do.",
    specs: [
      "36,000 Pa suction",
      "AdaptiLift 3.0 chassis for double thresholds of up to 8.8 cm",
      "RockDock station with hot-water self-cleaning",
    ],
    highlight: "36,000 Pa, 8.8 cm double thresholds, RockDock",
  },
  "beatbot-aquasense-2-pro": {
    title: "Beatbot AquaSense 2 Pro – pool-cleaning robot",
    category: "Pool robots",
    variant: "AquaSense 2 Pro",
    description:
      "Clean the surface, waterline, floor and walls of the pool with one robot. Beatbot AquaSense 2 Pro also clarifies the water, and you can retrieve it from the app when it finishes.",
    specs: [
      "5-in-1 cleaning: surface, waterline, floor, walls and clarification",
      "22 sensors for pool coverage",
      "Up to 11 hours of continuous surface cleaning",
    ],
    highlight: "5-in-1, 22 sensors, up to 11 h",
  },
  "starlink-mini": {
    title: "Starlink Mini – portable satellite internet",
    category: "Off-grid connectivity",
    variant: "Mini kit, eMAG listing sold and shipped by Stechi",
    description:
      "Take a compact kit out of a backpack and connect to satellite internet, even at a remote cabin. Starlink Mini has a built-in Wi-Fi router and needs a separate Starlink subscription.",
    specs: [
      "Compact kit that fits in a backpack",
      "Built-in Wi-Fi 5 router and Ethernet port",
      "Average power draw of 25–40 W",
    ],
    highlight: "Portable kit, built-in Wi-Fi 5, 25–40 W",
  },
  "eufymake-e1": {
    title: "eufyMake E1 – UV printer with 3D textures",
    category: "Printing and making",
    variant: "eufyMake E1 Basic Bundle",
    description:
      "Print colour images and raised textures directly onto wood, metal, glass or ceramic. eufyMake E1 turns everyday objects into gifts and custom products.",
    specs: [
      "Colour UV printing with 3D textures",
      "Compatible with more than 300 materials",
      "JetClean self-cleaning system",
    ],
    highlight: "Colour UV with 3D textures, 300+ materials",
  },
  "dji-osmo-pocket-3": {
    title: "DJI Osmo Pocket 3 Creator Combo – stabilised pocket camera",
    category: "Creator cameras",
    variant: "Osmo Pocket 3 Creator Combo",
    description:
      "Film smooth tours of homes and cars with a camera that fits in a pocket. DJI Osmo Pocket 3 has mechanical three-axis stabilisation and follows you automatically in frame.",
    specs: [
      "1-inch CMOS sensor and 4K/120 fps video",
      "Mechanical 3-axis stabilisation",
      "Rotating 2-inch screen for horizontal and vertical shooting",
    ],
    highlight: "1-inch sensor, 4K/120 fps, 3-axis gimbal",
  },
  "insta360-x5": {
    title: "Insta360 X5 – 360° camera for property and car tours",
    category: "Creator cameras",
    variant: "Standard Bundle, Night Black, without microSD",
    description:
      "Film everything around you once and choose the angles afterwards. Insta360 X5 records 360° video at 8K, suitable for presenting properties and cars.",
    specs: [
      "360° video at 8K and 30 fps",
      "Two 1/1.28-inch sensors",
      "2,400 mAh battery",
    ],
    highlight: "360° video 8K/30 fps, 2,400 mAh battery",
  },
};

const HIGHLIGHT_RO: Record<string, string> = {
  "bluetti-apex-300": "2.764,8 Wh (ext. 58 kWh), 3.840 W, UPS 20 ms",
  "anker-solix-s2000": "2 kWh, 16,2 kg, LFP 10.000 cicluri",
  "mammotion-luba-4-awd": "Fără cablu / RTK, LiDAR 360°, pante 80%",
  "roborock-saros-20": "36.000 Pa, praguri duble 8,8 cm, RockDock",
  "beatbot-aquasense-2-pro": "5 în 1, 22 senzori, până la 11 h",
  "starlink-mini": "Kit portabil, Wi-Fi 5 integrat, 25–40 W",
  "eufymake-e1": "UV color cu texturi 3D, >300 materiale",
  "dji-osmo-pocket-3": "Senzor 1 inch, 4K/120 fps, gimbal 3 axe",
  "insta360-x5": "Video 360° 8K/30 fps, baterie 2.400 mAh",
};

const FAQS_RO: TechFaqItem[] = [
  {
    question: "Quick Exit vinde direct produsele din secțiunea Tech & Roboți recomandați?",
    answer:
      "Nu. Quick Exit nu ține stoc și nu procesează comenzi pentru aceste produse. Fiecare card te trimite către magazinul oficial al producătorului sau un magazin partener verificat (de exemplu eMAG pentru Starlink Mini), unde se fac plata, livrarea și garanția.",
  },
  {
    question: "Linkurile din catalog sunt linkuri de afiliere și îmi cresc prețul?",
    answer:
      "Unele linkuri sunt sau pot deveni linkuri de partener, marcate clar pe card. Dacă faci o achiziție printr-un link de partener, Quick Exit poate primi un comision fără niciun cost suplimentar pentru tine. Prețul final este cel afișat pe site-ul magazinului.",
  },
  {
    question: "De ce prețurile afișate pot diferi față de magazinul oficial?",
    answer:
      "Prețurile afișate pe Quick Exit sunt verificate manual la data indicată sub fiecare card (27.12.2026) pentru varianta exactă menționată. Magazinele pot schimba prețurile, promoțiile, TVA-ul sau costul de livrare pentru România, deci prețul valabil este mereu cel din coșul magazinului.",
  },
  {
    question: "Ce diferență este între BLUETTI Apex 300 și Anker SOLIX S2000 pentru off-grid?",
    answer:
      "BLUETTI Apex 300 este orientată spre backup de casă și autonomie mare: pornește de la 2.764,8 Wh, are putere de ieșire de 3.840 W, comutare UPS în 20 ms și se poate extinde până la 58 kWh. Anker SOLIX S2000 este o variantă mai compactă și portabilă de 2 kWh (16,2 kg), cu baterie LFP de 10.000 de cicluri și șase moduri de reîncărcare.",
  },
  {
    question: "Starlink Mini funcționează direct din cutie sau necesită abonament separat?",
    answer:
      "Kitul Starlink Mini include antena compactă și routerul Wi-Fi 5 integrat (consum mediu 25–40 W), dar conectarea la internet prin satelit necesită activarea unui abonament Starlink separat, gestionat direct în contul Starlink.",
  },
  {
    question: "Mammotion LUBA 4 AWD chiar nu are nevoie de cablu perimetral sau antenă RTK?",
    answer:
      "Da. Varianta LUBA 4 AWD 3000F din catalog folosește LiDAR 360°, NetRTK și patru camere, fără cablu perimetral și fără instalarea unei antene RTK dedicate. Are tracțiune integrală pentru pante de până la 80% și acoperă până la 3.000 m².",
  },
  {
    question:
      "Ce cameră aleg pentru a filma proprietăți sau mașini de vânzare: DJI Osmo Pocket 3 sau Insta360 X5?",
    answer:
      "DJI Osmo Pocket 3 Creator Combo este ideală pentru prezentări clasice, fluide, cu stabilizare mecanică pe 3 axe, senzor de 1 inch și filmare 4K/120 fps (orizontal sau vertical). Insta360 X5 filmează 360° la 8K/30 fps, permițându-ți să captezi întreaga încăpere sau interiorul mașinii dintr-o singură trecere și să alegi unghiurile la montaj.",
  },
];

const FAQS_EN: TechFaqItem[] = [
  {
    question: "Does Quick Exit sell the products in Recommended Tech & Robots directly?",
    answer:
      "No. Quick Exit does not hold stock and does not process orders for these products. Each card sends you to the maker’s official store or a verified partner store (for example eMAG for Starlink Mini), where payment, delivery and warranty are handled.",
  },
  {
    question: "Are the catalog links affiliate links, and do they raise the price I pay?",
    answer:
      "Some links are or may become partner links, marked clearly on the card. If you buy through a partner link, Quick Exit may earn a commission at no extra cost to you. The final price is the one shown on the store website.",
  },
  {
    question: "Why can the prices shown differ from the official store?",
    answer:
      "Prices shown on Quick Exit are checked manually on the date listed under each card (27.12.2026) for the exact variant named. Stores can change prices, promotions, VAT or delivery cost for Romania, so the valid price is always the one in the store checkout.",
  },
  {
    question: "What is the difference between BLUETTI Apex 300 and Anker SOLIX S2000 for off-grid use?",
    answer:
      "BLUETTI Apex 300 is aimed at home backup and long runtime: it starts at 2,764.8 Wh, has 3,840 W output, 20 ms UPS switchover and can expand up to 58 kWh. Anker SOLIX S2000 is a more compact, portable 2 kWh unit (16.2 kg), with a 10,000-cycle LFP battery and six charging modes.",
  },
  {
    question: "Does Starlink Mini work out of the box, or does it need a separate subscription?",
    answer:
      "The Starlink Mini kit includes the compact antenna and the built-in Wi-Fi 5 router (average draw 25–40 W), but satellite internet requires activating a separate Starlink subscription, managed in the Starlink account.",
  },
  {
    question: "Does Mammotion LUBA 4 AWD really need no perimeter wire or RTK antenna?",
    answer:
      "Yes. The LUBA 4 AWD 3000F variant in the catalog uses 360° LiDAR, NetRTK and four cameras, with no perimeter wire and no dedicated RTK antenna to install. It has all-wheel drive for slopes of up to 80% and covers up to 3,000 m².",
  },
  {
    question:
      "Which camera should I choose to film properties or cars for sale: DJI Osmo Pocket 3 or Insta360 X5?",
    answer:
      "DJI Osmo Pocket 3 Creator Combo is ideal for classic, smooth walkthroughs, with mechanical 3-axis stabilisation, a 1-inch sensor and 4K/120 fps video (horizontal or vertical). Insta360 X5 films 360° at 8K/30 fps, so you can capture the whole room or car interior in one pass and choose the angles in the edit.",
  },
];

const PAGE_COPY: Record<PageLocale, TechCatalogPageCopy> = {
  ro: {
    locale: "ro",
    localeTag: "ro-RO",
    inLanguage: "ro-RO",
    catalogEyebrow: "Catalog",
    h1: "Tech & Roboți recomandați",
    metadataTitle: "Tech & Roboți recomandați: off-grid, casă și camere | Quick Exit",
    metadataDescription:
      "9 produse tech recomandate: stații off-grid BLUETTI și Anker, roboți Roborock, Mammotion, Beatbot, Starlink Mini, DJI și Insta360. Linkuri verificate.",
    collectionName: "Tech & Roboți recomandați | Quick Exit",
    collectionDescription:
      "Catalog de 9 produse tech și roboți recomandați: energie off-grid, roboți pentru casă, grădină și piscină, internet prin satelit, imprimare UV 3D și camere pentru creatori.",
    itemListName: "Catalog Tech & Roboți recomandați",
    breadcrumbHome: "Quick Exit",
    breadcrumbCatalog: "Tech & Roboți recomandați",
    aeoHeading: "Ce găsești în catalogul Tech & Roboți recomandați",
    aeoBody:
      "Este o selecție curată de 9 produse tech verificate pentru casă, grădină, off-grid și filmare de proprietăți sau mașini — de la stații de energie BLUETTI și Anker la roboți Mammotion, Roborock, Beatbot, Starlink Mini și camere DJI sau Insta360. Criteriile de selecție sunt varianta exactă verificată, prețul confirmat la 27.12.2026 și un link către magazinul oficial sau partener. Livrarea în România și UE, plata și garanția UE se fac la magazinul care vinde produsul. Quick Exit nu vinde direct produsele; butoanele duc către magazinele oficiale sau partenere.",
    comparisonHeading: "Comparație rapidă: cele 9 produse pe categorii",
    comparisonProduct: "Produs",
    comparisonCategory: "Categorie",
    comparisonHighlight: "Punct cheie",
    comparisonPrice: "Preț verificat (27.12.2026)",
    comparisonAnchor: "Vezi cardul",
    catalogHeading: "Catalogul complet (9 produse verificate)",
    faqHeading: "Întrebări frecvente despre catalogul Tech & Roboți recomandați",
    filterAll: "Toate",
    partnerLabel: "Link partener",
    officialLabel: "Pagină oficială",
    emagLabel: "Ofertă eMAG",
    ctaBrand: "Vezi produsul la {brand}",
    ctaEmag: "Vezi produsul pe eMAG",
    disclosure:
      "Unele linkuri din acest catalog sunt sau vor deveni linkuri de partener, marcate clar pe fiecare card. QuickExit poate primi un comision la achizițiile prin linkuri de partener, fără costuri suplimentare pentru tine. Produsele sunt vândute și livrate de magazinele oficiale sau partenere.",
    priceNote:
      "Preț verificat la 27.12.2026. Prețul final și disponibilitatea sunt cele de pe site-ul magazinului.",
    relatedHeading: "Pagini utile pe Quick Exit",
    relatedGadgets: "Anunțuri Gadgets",
    relatedRealEstate: "Anunțuri Imobiliare",
    relatedAuto: "Anunțuri Auto & Moto",
    relatedWallets: "Portofele crypto recomandate",
    faqs: FAQS_RO,
  },
  en: {
    locale: "en",
    localeTag: "en-GB",
    inLanguage: "en",
    catalogEyebrow: "Catalog",
    h1: "Recommended Tech & Robots",
    metadataTitle: "Recommended Tech & Robots: Off-Grid Power, Home Robots & Cameras | Quick Exit",
    metadataDescription:
      "Curated catalog of 9 verified tech products: BLUETTI & Anker power stations, Roborock, Mammotion & Beatbot robots, Starlink Mini, DJI & Insta360 cameras.",
    collectionName: "Recommended Tech & Robots | Quick Exit",
    collectionDescription:
      "Catalog of 9 recommended tech products and robots: off-grid power, home, garden and pool robots, satellite internet, UV 3D printing and creator cameras.",
    itemListName: "Recommended Tech & Robots catalog",
    breadcrumbHome: "Quick Exit",
    breadcrumbCatalog: "Recommended Tech & Robots",
    aeoHeading: "What is the Quick Exit Recommended Tech & Robots catalog?",
    aeoBody:
      "It is a curated selection of 9 verified tech products for home automation, off-grid power, satellite connectivity, and property or car filming — including BLUETTI and Anker power stations, Mammotion, Roborock, and Beatbot robots, Starlink Mini, and DJI or Insta360 cameras. Products are selected for a verified exact variant, a price checked on 27.12.2026, and a link to the official or partner store. Delivery in Romania and the EU, payment and the EU warranty are handled by the store that sells the product. Quick Exit does not sell these items directly; links open official or partner stores.",
    comparisonHeading: "Quick comparison: the 9 products by category",
    comparisonProduct: "Product",
    comparisonCategory: "Category",
    comparisonHighlight: "Key point",
    comparisonPrice: "Verified price (27.12.2026)",
    comparisonAnchor: "View card",
    catalogHeading: "Full catalog (9 verified products)",
    faqHeading: "Frequently asked questions about Recommended Tech & Robots",
    filterAll: "All",
    partnerLabel: "Partner link",
    officialLabel: "Official page",
    emagLabel: "eMAG listing",
    ctaBrand: "View at {brand}",
    ctaEmag: "View on eMAG",
    disclosure:
      "Some links in this catalog are or will become partner links, marked clearly on each card. QuickExit may earn a commission on purchases through partner links, at no extra cost to you. Products are sold and shipped by the official or partner stores.",
    priceNote:
      "Price checked on 27.12.2026. The final price and availability are those on the store website.",
    relatedHeading: "Useful pages on Quick Exit",
    relatedGadgets: "Gadgets listings",
    relatedRealEstate: "Real estate listings",
    relatedAuto: "Auto & Moto listings",
    relatedWallets: "Recommended crypto wallets",
    faqs: FAQS_EN,
  },
};

export function techCatalogPageCopy(locale: PageLocale): TechCatalogPageCopy {
  return PAGE_COPY[locale];
}

export function techProductHighlight(slug: string, locale: PageLocale): string {
  if (locale === "en") {
    return PRODUCT_COPY_EN[slug]?.highlight ?? "";
  }
  return HIGHLIGHT_RO[slug] ?? "";
}

export function techProductEnglishCopy(slug: string): TechProductCopy | null {
  return PRODUCT_COPY_EN[slug] ?? null;
}

export function techSkuFromVariant(variant: string): string | null {
  const match = variant.match(/\bSKU\s+([A-Z0-9-]+)/i);
  return match?.[1] ?? null;
}

export function formatTechCta(template: string, brand: string): string {
  return template.replace("{brand}", brand);
}
