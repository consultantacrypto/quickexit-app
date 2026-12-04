/**
 * Public market_price is sent to the browser only for a real comparison.
 * Fake ids and prices only. CI-safe: no network, no database.
 */
import { hasPublicMarketComparison } from "../lib/listingPrice";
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

console.log("assert-public-market-price: PASS");
