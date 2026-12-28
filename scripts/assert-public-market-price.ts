/**
 * Public market_price is sent to the browser only for a real comparison.
 * details.asked_price stays only when it is a finite number above exit_price.
 * Fake ids and prices only. CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import {
  adCardPricingProps,
  formatPriceOrNull,
  hasPublicMarketComparison,
  publicListingPriceAdvantage,
} from "../lib/listingPrice";
import { toPublicListingPayload } from "../lib/publicListingPayload";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const evaluatedComparison = {
  details: { pricing_mode: "evaluated" },
  market_price: 30000,
  exit_price: 28000,
};
const defaultModeComparison = {
  details: { make: "Porsche" },
  market_price: 139000,
  exit_price: 119000,
};
const fixedBelowExit = {
  details: { pricing_mode: "fixed_price", make: "Xiaomi", model: "YU7" },
  market_price: 56990,
  exit_price: 60990,
};
const fixedAboveExit = {
  details: { pricing_mode: "fixed_price" },
  market_price: 120000,
  exit_price: 100000,
};
const evaluatedBelowExit = {
  details: { pricing_mode: "evaluated" },
  market_price: 90000,
  exit_price: 95000,
};
const priceOnRequest = {
  details: { pricing_mode: "price_on_request" },
  market_price: 50000,
  exit_price: 50000,
};

assert(hasPublicMarketComparison(evaluatedComparison), "evaluated comparison stays public");
assert(
  hasPublicMarketComparison(defaultModeComparison),
  "missing pricing_mode defaults to evaluated",
);
assert(!hasPublicMarketComparison(fixedBelowExit), "fixed price below exit is hidden");
assert(hasPublicMarketComparison(fixedAboveExit), "higher market price stays public");
assert(hasPublicMarketComparison(evaluatedBelowExit), "evaluated price stays public");
assert(!hasPublicMarketComparison(priceOnRequest), "equal price on request is hidden");
assert(
  !hasPublicMarketComparison({
    details: { pricing_mode: "evaluated" },
    market_price: null,
    exit_price: 100,
  }),
  "empty evaluated price is hidden",
);

const hiddenCar = toPublicListingPayload({
  id: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
  category: "Auto & Moto",
  title: "Xiaomi YU7 Max",
  description: "Descriere fara pret de lista.",
  market_price: 56990,
  exit_price: 60990,
  discount: null,
  details: {
    pricing_mode: "fixed_price",
    make: "Xiaomi",
    model: "YU7",
    source_partner_ro_eur: 56990,
    source_partner_list_price: "61.000",
    source_partner_note: "not a price field",
    source_tg: "https://t.me/example/1",
    nested: { source_partner_usd: 61000, color: "negru" },
  },
});
const hiddenDetails = hiddenCar.details as {
  pricing_mode?: string;
  make?: string;
  source_partner_ro_eur?: unknown;
  source_partner_list_price?: unknown;
  source_partner_note?: unknown;
  source_tg?: unknown;
  nested?: { source_partner_usd?: unknown; color?: unknown };
};
assert(hiddenCar.market_price === null, "fixed-price payload nulls market_price");
assert(hiddenCar.exit_price === 60990, "exit_price stays");
assert(hiddenCar.discount === null, "discount stays");
assert(hiddenCar.title === "Xiaomi YU7 Max", "title stays");
assert(hiddenDetails.pricing_mode === "fixed_price", "pricing mode stays");
assert(hiddenDetails.make === "Xiaomi", "make stays");
assert(hiddenDetails.source_partner_note === "not a price field", "non-price source_partner field stays");
assert(hiddenDetails.source_tg === "https://t.me/example/1", "non-price source link stays");
assert(hiddenDetails.nested?.color === "negru", "nested non-price field stays");
assert(!("source_partner_ro_eur" in hiddenDetails), "source_partner_ro_eur is stripped");
assert(!("source_partner_list_price" in hiddenDetails), "source_partner list price is stripped");
assert(
  hiddenDetails.nested != null && !("source_partner_usd" in hiddenDetails.nested),
  "nested source_partner price is stripped",
);
const hiddenSerialized = JSON.stringify(hiddenCar);
assert(!hiddenSerialized.includes("56990"), "hidden list price is absent from the payload");
assert(!hiddenSerialized.includes("61000"), "nested source partner price is absent");
assert(!hiddenSerialized.includes("61.000"), "string source partner price is absent");

const keptBmw = toPublicListingPayload({
  id: "cccccccc-dddd-4eee-8fff-000000000000",
  category: "Auto & Moto",
  title: "BMW",
  market_price: 30000,
  exit_price: 28000,
  discount: 7,
  details: { pricing_mode: "evaluated", make: "BMW" },
});
assert(keptBmw.market_price === 30000, "evaluated comparison keeps market_price");
assert(keptBmw.exit_price === 28000, "evaluated exit_price stays");
assert(keptBmw.discount === 7, "evaluated discount stays");

const comparedWithSourcePrice = toPublicListingPayload({
  id: "eeeeeeee-ffff-4000-8000-222222222222",
  category: "Auto & Moto",
  title: "Porsche Cayenne Coupe 2026",
  market_price: 139000,
  exit_price: 119000,
  details: { make: "Porsche", source_partner_ro_eur: 93200 },
});
assert(comparedWithSourcePrice.market_price === 139000, "real comparison keeps market_price");
assert(
  !JSON.stringify(comparedWithSourcePrice).includes("93200"),
  "source partner price is absent even when market_price stays",
);
assert(
  !("source_partner_ro_eur" in (comparedWithSourcePrice.details as object)),
  "source partner price key is absent on a real comparison",
);

const noField = toPublicListingPayload({
  id: "dddddddd-eeee-4fff-8000-111111111111",
  category: "Auto & Moto",
  title: "Fara camp",
});
assert(!Object.prototype.hasOwnProperty.call(noField, "market_price"), "absent market_price is not added");

type AskedDetails = {
  pricing_mode?: string;
  asked_price?: unknown;
  source_partner_ro_eur?: unknown;
  source_partner_asked_price?: unknown;
  source_partner_list_price?: unknown;
};

function askedDetails(row: { details?: unknown }): AskedDetails {
  return (row.details ?? {}) as AskedDetails;
}

const peninsula = toPublicListingPayload({
  id: "1523c382-0000-4000-8000-000000000001",
  category: "Imobiliare",
  title: "Peninsula Resort",
  market_price: 5000000,
  exit_price: 3500000,
  discount: 30,
  details: {
    pricing_mode: "evaluated",
    asked_price: 7000000,
    source_partner_ro_eur: 7000000,
    source_partner_asked_price: 8000000,
    source_partner_list_price: "7.000.000",
  },
});
assert(peninsula.market_price === 5000000, "asked_price does not change market_price");
assert(peninsula.exit_price === 3500000, "asked_price does not change exit_price");
assert(peninsula.discount === 30, "asked_price does not change discount");
assert(askedDetails(peninsula).asked_price === 7000000, "asked_price kept when above exit_price");
assert(askedDetails(peninsula).pricing_mode === "evaluated", "pricing mode stays with asked_price");
assert(!("source_partner_ro_eur" in askedDetails(peninsula)), "source_partner_ro_eur still stripped");
assert(
  !("source_partner_asked_price" in askedDetails(peninsula)),
  "source_partner_asked_price still stripped",
);
assert(
  !("source_partner_list_price" in askedDetails(peninsula)),
  "source_partner list price still stripped beside asked_price",
);
const peninsulaSerialized = JSON.stringify(peninsula);
assert(!peninsulaSerialized.includes("8000000"), "stripped partner asked price is absent");
assert(!peninsulaSerialized.includes("7.000.000"), "stripped partner list price string is absent");
assert(peninsulaSerialized.includes("7000000"), "kept asked_price is present");

const stringExit = toPublicListingPayload({
  id: "1523c382-0000-4000-8000-000000000002",
  category: "Imobiliare",
  title: "Numeric string exit",
  exit_price: "3500000",
  market_price: 5000000,
  details: { pricing_mode: "evaluated", asked_price: 7000000 },
});
assert(askedDetails(stringExit).asked_price === 7000000, "numeric-string exit_price still compares");
assert(stringExit.market_price === 5000000, "numeric-string exit keeps evaluated market_price");

const droppedCases: Array<{ label: string; asked: unknown; exit?: unknown }> = [
  { label: "equal to exit_price", asked: 3500000 },
  { label: "below exit_price", asked: 1000000 },
  { label: "numeric string", asked: "7000000" },
  { label: "blank string", asked: "  " },
  { label: "null", asked: null },
  { label: "NaN", asked: Number.NaN },
  { label: "Infinity", asked: Number.POSITIVE_INFINITY },
  { label: "boolean", asked: true },
  { label: "object", asked: { eur: 7000000 } },
];
for (const [index, item] of droppedCases.entries()) {
  const row = toPublicListingPayload({
    id: `1523c382-0000-4000-8000-${String(index + 10).padStart(12, "0")}`,
    category: "Imobiliare",
    title: item.label,
    market_price: 5000000,
    exit_price: item.exit ?? 3500000,
    details: { pricing_mode: "evaluated", asked_price: item.asked, city: "Constanta" },
  });
  assert(!("asked_price" in askedDetails(row)), `asked_price dropped when ${item.label}`);
  assert(askedDetails(row).city === "Constanta", `other details stay when asked_price is ${item.label}`);
  assert(row.market_price === 5000000, `market_price unchanged when asked_price is ${item.label}`);
  if (typeof item.asked === "string" && item.asked.trim()) {
    assert(
      !JSON.stringify(row).includes(item.asked),
      `non-numeric asked_price string is absent when ${item.label}`,
    );
  }
}

const missingExit = toPublicListingPayload({
  id: "1523c382-0000-4000-8000-000000000099",
  category: "Imobiliare",
  title: "No exit",
  market_price: 5000000,
  details: { pricing_mode: "evaluated", asked_price: 7000000 },
});
assert(!("asked_price" in askedDetails(missingExit)), "asked_price dropped without exit_price");
assert(missingExit.market_price === 5000000, "missing exit still keeps evaluated market_price");

const fixedWithAsked = toPublicListingPayload({
  id: "1523c382-0000-4000-8000-000000000100",
  category: "Auto & Moto",
  title: "Fixed with original price",
  market_price: 40000,
  exit_price: 50000,
  discount: 12,
  details: { pricing_mode: "fixed_price", asked_price: 80000 },
});
assert(fixedWithAsked.market_price === null, "fixed price below exit still nulls market_price");
assert(askedDetails(fixedWithAsked).asked_price === 80000, "fixed price keeps a higher asked_price");

const cardRo = adCardPricingProps(peninsula, "ro-RO");
assert(cardRo.struckPriceKind === "asked", "card uses the asked-price label when asked_price is valid");
assert(
  cardRo.marketPrice === formatPriceOrNull(7000000, "ro-RO"),
  "card strikes asked_price with the locale price format",
);
assert(cardRo.exitPrice === formatPriceOrNull(3500000, "ro-RO"), "card exit price stays the current price");
assert(cardRo.discount === "50", "card discount vs asked_price 7000000 -> 3500000 is 50");
assert(peninsula.discount === 30, "stored discount field stays the market comparison");

const cardEn = adCardPricingProps(peninsula, "en-GB");
assert(cardEn.discount === "50", "english card uses the same asked-price discount");
assert(cardEn.struckPriceKind === "asked", "english card uses the asked-price label");
assert(
  cardEn.marketPrice === formatPriceOrNull(7000000, "en-GB"),
  "english card formats asked_price like other prices",
);
assert(cardEn.marketPrice !== cardRo.marketPrice, "RO and EN price grouping differ");

const cardWithoutAsked = adCardPricingProps(
  {
    details: { pricing_mode: "evaluated" },
    market_price: 5000000,
    exit_price: 3500000,
    discount: 30,
  },
  "ro-RO",
);
assert(cardWithoutAsked.struckPriceKind === "market", "card without asked_price keeps the market label");
assert(
  cardWithoutAsked.marketPrice === formatPriceOrNull(5000000, "ro-RO"),
  "card without asked_price still strikes market_price",
);
assert(cardWithoutAsked.discount === "30", "card discount unchanged without asked_price");

const fixedCard = adCardPricingProps(fixedWithAsked, "en-GB");
assert(fixedCard.struckPriceKind === "asked", "fixed-price card can strike asked_price");
assert(fixedCard.marketPrice === formatPriceOrNull(80000, "en-GB"), "fixed-price card shows asked_price");
assert(
  fixedCard.discount === "38",
  "fixed-price card with asked_price discounts vs asked_price",
);

const askedAdvantage = publicListingPriceAdvantage(peninsula);
assert(askedAdvantage?.savings === 3500000, "listing savings vs asked_price are 3500000");
assert(askedAdvantage?.savingsPercent === 50, "listing percent vs asked_price is 50");
assert(
  askedAdvantage?.marketReference == null,
  "listing page omits the market reference when asked_price is valid",
);
assert(
  String(askedAdvantage?.savingsPercent) === cardRo.discount,
  "listing page percent matches the card discount vs asked_price",
);

const stringExitAdvantage = publicListingPriceAdvantage(stringExit);
assert(stringExitAdvantage?.savings === 3500000, "numeric-string exit still saves against asked_price");
assert(stringExitAdvantage?.savingsPercent === 50, "numeric-string exit still discounts 50 against asked_price");
assert(
  stringExitAdvantage?.marketReference == null,
  "numeric-string exit omits the market reference",
);

const fixedAdvantage = publicListingPriceAdvantage(fixedWithAsked);
assert(fixedAdvantage?.savings === 30000, "fixed asked savings are asked minus exit");
assert(fixedAdvantage?.savingsPercent === Number(fixedCard.discount), "fixed asked percent matches the card");
assert(fixedAdvantage?.marketReference == null, "fixed asked price omits the market reference");

const withoutAskedAdvantage = publicListingPriceAdvantage({
  details: { pricing_mode: "evaluated" },
  market_price: 5000000,
  exit_price: 3500000,
  discount: 99,
});
assert(withoutAskedAdvantage?.savings === 1500000, "without asked_price, savings stay market minus exit");
assert(
  withoutAskedAdvantage?.savingsPercent === 30,
  "without asked_price, percent stays the market comparison",
);
assert(
  withoutAskedAdvantage?.marketReference === 5000000,
  "without asked_price, market reference stays",
);
assert(
  withoutAskedAdvantage?.savingsPercent !== 99,
  "without asked_price, a stored discount does not replace the market comparison",
);

const anunt = readFileSync("app/[locale]/anunt/[id]/AnuntClient.tsx", "utf8");
assert(anunt.includes("publicAskedPrice"), "listing page reads asked_price");
assert(anunt.includes("publicListingPriceAdvantage"), "listing page uses the shared savings calculation");
assert(anunt.includes('t("pricing.askedPrice")'), "listing page labels the original price");
assert(anunt.includes("ListingPriceAdvantage"), "savings block stays on the listing page");
assert(
  anunt.includes("showDiscount && !priceAdvantage && askedPrice == null"),
  "stored discount badge stays only when there is no asked price",
);
assert(
  anunt.includes("Math.round(Number(adData.discount))"),
  "listing page discount stays the stored market comparison without asked_price",
);
assert(anunt.includes('t("detailV2.priceAdvantage.marketReference")'), "market reference label stays");
assert(anunt.includes('t("detailV2.priceAdvantage.versusOriginalPrice")'), "asked savings name the original price");
assert(anunt.includes('t("detailV2.priceAdvantage.savingsLabel")'), "savings label stays");
const advantageUi = readFileSync("app/[locale]/anunt/[id]/ListingPriceAdvantage.tsx", "utf8");
assert(advantageUi.includes("data.marketReference != null"), "market reference row renders only for the market comparison");
assert(advantageUi.includes("labels.versusOriginalPrice"), "asked savings use the original-price line");
assert(!advantageUi.includes("data.marketPrice"), "asked savings do not keep a required market reference");
const priceLib = readFileSync("lib/listingPrice.ts", "utf8");
const advantageFn = priceLib.slice(priceLib.indexOf("export function publicListingPriceAdvantage"));
assert(advantageFn.includes("discountVersusAskedPrice(asked, listing.exit_price)"), "asked savings reuse discountVersusAskedPrice");
assert(advantageFn.includes("getListingPriceAdvantage(listing)"), "missing asked price keeps the market comparison");
assert(advantageFn.includes("marketReference: null"), "asked savings omit the market reference");
const cardSource = readFileSync("app/components/AdCard.tsx", "utf8");
assert(
  cardSource.includes('t(struckPriceKind === "asked" ? "askedPrice" : "marketPrice")'),
  "card switches the struck-through caption",
);

const ro = JSON.parse(readFileSync("messages/ro.json", "utf8")) as {
  AdCard: { askedPrice: string; marketPrice: string };
  ListingDetail: {
    pricing: { askedPrice: string; marketPrice: string };
    detailV2: { priceAdvantage: { versusOriginalPrice: string } };
  };
};
const en = JSON.parse(readFileSync("messages/en.json", "utf8")) as {
  AdCard: { askedPrice: string; marketPrice: string };
  ListingDetail: {
    pricing: { askedPrice: string; marketPrice: string };
    detailV2: { priceAdvantage: { versusOriginalPrice: string } };
  };
};
assert(ro.AdCard.askedPrice === "Preț inițial", "RO card label");
assert(en.AdCard.askedPrice === "Original price", "EN card label");
assert(ro.ListingDetail.pricing.askedPrice === "Preț inițial", "RO listing label");
assert(en.ListingDetail.pricing.askedPrice === "Original price", "EN listing label");
assert(ro.AdCard.marketPrice === "Preț piață", "RO market label unchanged");
assert(en.AdCard.marketPrice === "Market price", "EN market label unchanged");
assert(ro.ListingDetail.pricing.marketPrice === "Preț estimat de piață", "RO market reference label unchanged");
assert(en.ListingDetail.pricing.marketPrice === "Estimated market price", "EN market reference label unchanged");
assert(
  ro.ListingDetail.detailV2.priceAdvantage.versusOriginalPrice === "față de prețul inițial",
  "RO asked savings say față de prețul inițial",
);
assert(
  en.ListingDetail.detailV2.priceAdvantage.versusOriginalPrice === "vs original price",
  "EN asked savings say vs original price",
);

console.log("assert-public-market-price: PASS");
