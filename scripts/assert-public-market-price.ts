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
  details: { pricing_mode: "fixed_price", make: "Xiaomi", model: "YU7" },
});
assert(hiddenCar.market_price === null, "fixed-price payload nulls market_price");
assert(hiddenCar.exit_price === 60990, "exit_price stays");
assert(hiddenCar.discount === null, "discount stays");
assert(hiddenCar.title === "Xiaomi YU7 Max", "title stays");
assert(
  (hiddenCar.details as { pricing_mode?: string }).pricing_mode === "fixed_price",
  "pricing mode stays",
);
assert(!JSON.stringify(hiddenCar).includes("56990"), "hidden list price is absent from the payload");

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

const noField = toPublicListingPayload({
  id: "dddddddd-eeee-4fff-8000-111111111111",
  category: "Auto & Moto",
  title: "Fara camp",
});
assert(!Object.prototype.hasOwnProperty.call(noField, "market_price"), "absent market_price is not added");

console.log("assert-public-market-price: PASS");
