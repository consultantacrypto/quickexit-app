/**
 * G02: every listing offer carries a source (utm, first/last touch, heard_from), even for direct visits.
 * CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  OFFER_HEARD_FROM_OPTIONS,
  buildOfferAttributionFields,
  referrerHost,
} from "../lib/offerAttribution";
import { insertListingOfferRow, offerAttributionColumns } from "../lib/listingOfferInsert";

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
  console.log("PASS offer attribution (G02)");
}

void main();
