/**
 * G02: every listing offer carries a source (utm, first/last touch, heard_from), even for direct visits.
 * Checkout metadata: sanitized, truncated to Stripe's 500-char value limit, never blocks payment, no PII.
 * CI-safe: no network, no database, no live Stripe session.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type Stripe from "stripe";
import {
  CHECKOUT_HEARD_FROM_MAX,
  STRIPE_METADATA_VALUE_MAX,
  checkoutAttributionMetadata,
} from "../lib/checkoutAttribution";
import { insertListingOfferRow, offerAttributionColumns } from "../lib/listingOfferInsert";
import {
  OFFER_HEARD_FROM_OPTIONS,
  buildOfferAttributionFields,
  referrerHost,
} from "../lib/offerAttribution";
import { buildPaymentLedgerRow } from "../lib/stripePaymentLedger";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}
function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

// Direct visit: nothing in URL, tab, storage, referrer.
const direct = buildOfferAttributionFields({});
assert(direct.heard_from === "direct", "direct visit is labelled direct, not NULL");
assert(direct.utm === null && direct.attribution_first === null, "direct visit has no utm and no first touch");
assert(direct.attribution_last?.heard_basis === "direct", "basis recorded for direct");

// External referrer without UTM.
const organic = buildOfferAttributionFields({
  referrer: "https://www.google.com/search?q=quickexit",
  ownHost: "www.quickexit.ro",
  sessionId: "0b0e1f7e-aaaa-bbbb-cccc-123456789abc",
  landingPath: "/ro/anunt/abc",
});
assert(organic.heard_from === "google.com", "organic visit uses referrer host");
assert(organic.attribution_last?.referrer_host === "google.com", "referrer host stored");
assert(organic.attribution_last?.session_id === "0b0e1f7e-aaaa-bbbb-cccc-123456789abc", "session id stored");
assert(!JSON.stringify(organic).includes("q=quickexit"), "referrer query string never stored");
assert(referrerHost("https://www.quickexit.ro/ro", "quickexit.ro") === null, "same-site referrer ignored");
assert(referrerHost("javascript:alert(1)") === null, "non-http referrer ignored");
assert(referrerHost("not a url") === null, "invalid referrer ignored");

// UTM wins over referrer; stored first touch kept separately.
const utm = buildOfferAttributionFields({
  urlUtm: { utm_source: "yt", utm_medium: "social", utm_content: "murighiol" },
  storedUtm: { utm_source: "tiktok" },
  referrer: "https://m.youtube.com/",
});
assert(utm.heard_from === "yt", "utm_source beats referrer");
assert(utm.utm?.utm_source === "yt" && utm.utm?.utm_content === "murighiol", "utm preserved");
assert(utm.attribution_first?.utm_source === "tiktok", "first touch from storage");
assert(utm.attribution_last?.utm_source === "yt", "last touch from URL");

// Self-reported answer wins and keeps the utm channel as detail.
const self = buildOfferAttributionFields({ urlUtm: { utm_source: "yt" }, selfReported: "friend" });
assert(self.heard_from === "friend" && self.attribution_last?.heard_basis === "self", "self-reported wins");
assert(self.heard_from_detail === "utm:yt", "utm kept as detail next to the answer");
const junk = buildOfferAttributionFields({ selfReported: "<script>x</script>" });
assert(junk.heard_from === "direct", "unknown self-reported value is ignored");
assert(OFFER_HEARD_FROM_OPTIONS.includes("youtube"), "options exported");

// Bad session id / path are dropped.
const bad = buildOfferAttributionFields({ sessionId: "x'; drop", landingPath: "//evil.com?x" });
assert(!bad.attribution_last?.session_id && !bad.attribution_last?.landing_path, "unsafe session/path dropped");

// Checkout metadata. No Stripe session is created.
const EMAIL = "ada.lovelace@example.com";
const PHONE = "+40722111222";
const PHONE_DIGITS = "0722111222";
const PERSON = "Ada Lovelace";
const CLICK_URL = "https://evil.example/path?gclid=CjwKEAiwsecret";
const USER_ID = "11111111-1111-4111-8111-111111111111";

function assertNoPersonalData(encoded: string, label: string) {
  assert(!encoded.includes("@"), `${label} has no email`);
  assert(!encoded.includes("://"), `${label} has no url`);
  assert(!encoded.toLowerCase().includes("gclid"), `${label} has no gclid`);
  assert(!encoded.toLowerCase().includes("fbclid"), `${label} has no fbclid`);
  assert(!encoded.toLowerCase().includes("ttclid"), `${label} has no ttclid`);
  assert(!encoded.includes(PHONE_DIGITS), `${label} has no phone`);
  assert(!encoded.includes(PERSON), `${label} has no name`);
  assert(!encoded.includes(USER_ID), `${label} has no user id`);
  assert(!encoded.includes("example.com"), `${label} has no email domain`);
}

assert(
  Object.keys(checkoutAttributionMetadata(undefined)).length === 0 &&
    Object.keys(checkoutAttributionMetadata(null)).length === 0 &&
    Object.keys(checkoutAttributionMetadata("yt")).length === 0 &&
    Object.keys(checkoutAttributionMetadata([])).length === 0 &&
    Object.keys(checkoutAttributionMetadata(12)).length === 0,
  "missing or invalid attribution is empty metadata",
);

const clean = checkoutAttributionMetadata({
  utm: { utm_source: EMAIL },
  email: EMAIL,
  phone: PHONE,
  name: PERSON,
  userId: USER_ID,
  attribution_first: {
    utm_source: "  tiktok  ",
    utm_medium: "social",
    utm_campaign: EMAIL,
    utm_content: CLICK_URL,
    utm_term: "spring-fbclid-sale",
    email: EMAIL,
    phone: PHONE,
    name: PERSON,
  },
  attribution_last: { utm_source: "yt", utm_content: " murighiol " },
  heard_from: "  yt  ",
});
assert(clean.attribution_first, "first touch is written");
assert(clean.attribution_last, "last touch is written");
const firstTouch = JSON.parse(clean.attribution_first) as Record<string, string>;
const lastTouch = JSON.parse(clean.attribution_last) as Record<string, string>;
assert(firstTouch.utm_source === "tiktok" && firstTouch.utm_medium === "social", "safe utm values are kept and trimmed");
assert(!firstTouch.utm_campaign && !firstTouch.utm_content && !firstTouch.utm_term, "email, url, and click id values are dropped");
assert(!("email" in firstTouch) && !("phone" in firstTouch) && !("name" in firstTouch), "personal-data keys are not metadata");
assert(lastTouch.utm_source === "yt" && lastTouch.utm_content === "murighiol", "last touch sanitized");
assert(clean.heard_from === "yt", "heard_from is plain text, not a JSON string");
assertNoPersonalData(JSON.stringify(clean), "checkout metadata");
for (const value of Object.values(clean)) {
  assert(value.length <= STRIPE_METADATA_VALUE_MAX, "each metadata value is within the Stripe limit");
}

const longTouch = {
  utm_source: "s".repeat(200),
  utm_medium: "m".repeat(200),
  utm_campaign: "c".repeat(200),
  utm_content: "n".repeat(200),
  utm_term: "t".repeat(200),
};
const unsanitizedJson = JSON.stringify({
  utm_source: "s".repeat(120),
  utm_medium: "m".repeat(120),
  utm_campaign: "c".repeat(120),
  utm_content: "n".repeat(120),
  utm_term: "t".repeat(120),
});
assert(unsanitizedJson.length > STRIPE_METADATA_VALUE_MAX, "five full utm values exceed 500 characters");
const truncated = checkoutAttributionMetadata({
  attribution_first: { ...longTouch, email: EMAIL, note: PERSON },
  heard_from: "h".repeat(200),
});
assert(truncated.attribution_first, "over-long attribution is truncated, not dropped");
assert(
  truncated.attribution_first.length <= STRIPE_METADATA_VALUE_MAX,
  "truncated JSON respects the Stripe limit",
);
const truncatedTouch = JSON.parse(truncated.attribution_first) as Record<string, string>;
assert(truncatedTouch.utm_source === "s".repeat(120), "utm_source stays whole; lower-priority keys are shortened");
assert(JSON.stringify(truncatedTouch) === truncated.attribution_first, "stored JSON round-trips");
for (const [key, value] of Object.entries(truncatedTouch)) {
  assert(
    key === "utm_source" || key === "utm_medium" || key === "utm_campaign" || key === "utm_content" || key === "utm_term",
    "truncated object has only utm keys",
  );
  assert(value.length > 0 && value.length <= 120, "truncated utm value stays inside the field cap");
}
assert(truncated.heard_from === "h".repeat(CHECKOUT_HEARD_FROM_MAX), "heard_from is capped at the ledger length");
assertNoPersonalData(JSON.stringify(truncated), "truncated metadata");

const hostileHeard = checkoutAttributionMetadata({
  attribution_last: { utm_source: "newsletter" },
  heard_from: "<script>alert(1)</script>",
});
assert(hostileHeard.attribution_last && !hostileHeard.heard_from, "invalid heard_from is omitted");
assert(JSON.parse(hostileHeard.attribution_last).utm_source === "newsletter", "sibling utm still stored");

const circular: Record<string, unknown> = { heard_from: "youtube" };
circular.self = circular;
circular.attribution_first = circular;
const circularMeta = checkoutAttributionMetadata(circular);
assert(circularMeta.heard_from === "youtube" && !circularMeta.attribution_first, "circular input does not throw");

function ledgerFromMetadata(metadata: Record<string, string>) {
  return buildPaymentLedgerRow({
    session: {
      id: "cs_test_attribution",
      amount_total: 4900,
      currency: "ron",
      payment_intent: null,
      metadata,
    } as Stripe.Checkout.Session,
    paidAtIso: "2026-12-04T00:00:00.000Z",
    product: "listing",
  });
}

const recorded = ledgerFromMetadata(clean);
assert(recorded, "ledger accepts attribution metadata");
assert(
  recorded!.attribution_first &&
    (recorded!.attribution_first as { utm_source?: string }).utm_source === "tiktok",
  "ledger parses attribution_first JSON",
);
assert(
  (recorded!.attribution_last as { utm_content?: string }).utm_content === "murighiol",
  "ledger parses attribution_last JSON",
);
assert(recorded!.heard_from === "yt", "ledger stores heard_from as plain text");
assertNoPersonalData(JSON.stringify(recorded), "payment ledger row");

const emptyLedger = ledgerFromMetadata({});
assert(
  emptyLedger?.attribution_first === null &&
    emptyLedger.attribution_last === null &&
    emptyLedger.heard_from === null,
  "missing attribution leaves the ledger fields null",
);

// Insert columns.
const cols = offerAttributionColumns(organic);
assert(cols.heard_from === "google.com" && "attribution_last" in cols && !("utm" in cols), "columns map one to one");

async function main() {
  const attempts: Record<string, unknown>[] = [];
  const ok = await insertListingOfferRow(
    async (row) => {
      attempts.push(row);
      return { error: null };
    },
    { listing_id: "l", status: "new" },
    direct,
  );
  assert(ok.error === null && attempts.length === 1, "direct offer inserts once");
  assert(attempts[0]!.heard_from === "direct", "direct offer is stored with heard_from=direct");

  attempts.length = 0;
  const fallback = await insertListingOfferRow(
    async (row) => {
      attempts.push(row);
      if ("heard_from" in row) {
        return {
          error: {
            code: "PGRST204",
            message: "Could not find the 'heard_from' column of 'listing_offers' in the schema cache",
          },
        };
      }
      return { error: null };
    },
    { listing_id: "l", status: "new" },
    self,
  );
  assert(fallback.error === null && attempts.length === 2, "missing attribution column falls back to the bare row");
  assert(!("heard_from" in attempts[1]!), "fallback row has no attribution columns");

  attempts.length = 0;
  const rls = await insertListingOfferRow(
    async (row) => {
      attempts.push(row);
      return { error: { code: "42501", message: "new row violates row-level security policy" } };
    },
    { listing_id: "l", status: "new" },
    self,
  );
  assert(rls.error?.code === "42501" && attempts.length === 1, "RLS errors are not retried");

  const client = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
  assert(client.includes("resolveOfferSubmitAttribution(heardFrom)"), "both offer inserts use the full attribution");
  assert(client.includes("}, offerHeardFrom);"), "offer form passes the self-reported answer");
  const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
    ListingDetail: { modals: { offer: { heardFromOptions: Record<string, string> } } };
  };
  const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as typeof ro;
  for (const option of OFFER_HEARD_FROM_OPTIONS) {
    assert(ro.ListingDetail.modals.offer.heardFromOptions[option], `ro label for ${option}`);
    assert(en.ListingDetail.modals.offer.heardFromOptions[option], `en label for ${option}`);
  }

  const checkout = readFileSync(resolve("app/api/stripe/checkout/route.ts"), "utf8");
  assert(
    checkout.includes("checkoutAttributionMetadata(body?.attribution)"),
    "checkout accepts optional attribution",
  );
  assert(checkout.includes("...attributionMetadata"), "attribution is copied into checkout metadata");
  assert(checkout.includes("attributionMetadata = {}"), "attribution errors do not fail checkout");
  const webhook = readFileSync(resolve("app/api/stripe/webhook/route.ts"), "utf8");
  assert(webhook.includes("buildPaymentLedgerRow("), "webhook still records payments from session metadata");
  assert(!webhook.includes("checkoutAttributionMetadata"), "webhook does not grow a second attribution writer");

  const callers = [
    "app/[locale]/pune-anunt/PuneAnuntClient.tsx",
    "app/[locale]/dashboard/page.tsx",
    "app/[locale]/posteaza-cerere/PosteazaCerereClient.tsx",
  ];
  for (const file of callers) {
    const source = readFileSync(resolve(file), "utf8");
    assert(source.includes("resolveCheckoutAttribution()"), `${file} sends viewing attribution`);
  }
  const dashboard = readFileSync(resolve("app/[locale]/dashboard/page.tsx"), "utf8");
  assert(
    (dashboard.match(/resolveCheckoutAttribution\(\)/g) ?? []).length >= 2,
    "dashboard sends attribution on listing and demand checkout",
  );
  const offerLib = readFileSync(resolve("lib/offerAttribution.ts"), "utf8");
  assert(
    /export function resolveCheckoutAttribution\(\)[\s\S]*?resolveOfferSubmitAttribution\(null\);/.test(offerLib),
    "checkout attribution uses the offer derivation (utm, referrer host, direct)",
  );

  // Direct checkout: no UTM anywhere. The payment must still get a source.
  const directCheckout = checkoutAttributionMetadata(direct);
  assert(directCheckout.heard_from === "direct", "direct checkout stores heard_from=direct");
  assert(
    (JSON.parse(directCheckout.attribution_last ?? "{}") as Record<string, string>).heard_basis === "direct",
    "direct checkout stores heard_basis in attribution_last",
  );
  const organicCheckout = checkoutAttributionMetadata(organic);
  assert(organicCheckout.heard_from === "google.com", "organic checkout stores the referrer host as source");
  const organicLast = JSON.parse(organicCheckout.attribution_last ?? "{}") as Record<string, string>;
  assert(organicLast.referrer_host === "google.com" && organicLast.heard_basis === "referrer", "organic last touch keeps referrer_host");
  assert(!("session_id" in organicLast) && !("landing_path" in organicLast), "visit session id and landing path are not copied to Stripe");
  const organicLedger = ledgerFromMetadata(organicCheckout);
  assert(organicLedger?.heard_from === "google.com", "ledger persists the organic source");
  assert(
    (organicLedger?.attribution_last as { referrer_host?: string } | null)?.referrer_host === "google.com",
    "ledger persists referrer_host",
  );
  const utmCheckout = checkoutAttributionMetadata(utm);
  assert(utmCheckout.heard_from === "yt", "utm checkout keeps utm_source as source");
  const hostileExtras = checkoutAttributionMetadata({
    attribution_last: { referrer_host: "evil.com/path?x=1", heard_basis: "admin", email: EMAIL },
  });
  assert(!hostileExtras.attribution_last, "unsafe referrer_host and unknown heard_basis are dropped");
  const emailHost = checkoutAttributionMetadata({ attribution_last: { referrer_host: EMAIL } });
  assert(!emailHost.attribution_last, "email-like referrer_host is dropped");
  assertNoPersonalData(JSON.stringify({ directCheckout, organicCheckout, utmCheckout }), "checkout source metadata");

  console.log("PASS offer attribution (G02)");
}

void main();
