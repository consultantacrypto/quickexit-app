/**
 * Amplitude wiring: consent-gated, no-op without a key, no PII, GA4 files untouched.
 * CI-safe: no network.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import {
  AMPLITUDE_EU_INGEST_HOST,
  AMPLITUDE_EVENTS,
  AMPLITUDE_SERVER_ZONE,
  isWhatsAppHref,
  listingIdFromPath,
  listingPriceRange,
  readAmplitudeApiKey,
  sanitizeAmplitudeProps,
  sanitizeListingId,
} from "../lib/amplitude";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

assert(readAmplitudeApiKey(undefined) === null, "missing key is a no-op");
assert(readAmplitudeApiKey("") === null, "empty key is a no-op");
assert(readAmplitudeApiKey("   ") === null, "blank key is a no-op");
assert(readAmplitudeApiKey("not a key!") === null, "invalid key is a no-op");
assert(readAmplitudeApiKey("abc123XYZ") === "abc123XYZ", "valid key is accepted");

assert(AMPLITUDE_SERVER_ZONE === "EU", "EU server zone");
assert(AMPLITUDE_EU_INGEST_HOST === "api.eu.amplitude.com", "EU ingest host");

assert(listingPriceRange(null) === "unknown", "missing price is unknown");
assert(listingPriceRange(0) === "unknown", "zero price is unknown");
assert(listingPriceRange(999) === "0-999", "sub-1000 bucket");
assert(listingPriceRange(1000) === "1000-4999", "1000 bucket");
assert(listingPriceRange(25000) === "25000-49999", "25000 bucket");
assert(listingPriceRange(150000) === "100000+", "top bucket");

assert(sanitizeListingId("voyah-dreamer") === "voyah-dreamer", "slug listing id kept");
assert(sanitizeListingId("user@example.com") === undefined, "email is not a listing id");

assert(listingIdFromPath("/ro/anunt/abc-123") === "abc-123", "listing id from RO path");
assert(listingIdFromPath("/en/anunt/abc-123") === "abc-123", "listing id from EN path");
assert(listingIdFromPath("/ro/dashboard") === undefined, "non-listing path has no id");

assert(isWhatsAppHref("https://wa.me/40700000000") === true, "wa.me href detected");
assert(isWhatsAppHref("https://example.com") === false, "non-whatsapp href ignored");

const cleaned = sanitizeAmplitudeProps({
  listing_id: "abc-123",
  category: "auto",
  price_range: "1000-4999",
  email: "buyer@example.com",
  phone: "+40722111222",
  buyer_phone: "0722111222",
  wallet: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  name: "Ion Popescu",
  session_id: "cs_test_123",
  note: "reach me at buyer@example.com",
  href: "https://wa.me/40722111222",
});
assert(cleaned.listing_id === "abc-123", "listing_id is kept");
assert(cleaned.category === "auto", "category is kept");
assert(cleaned.price_range === "1000-4999", "price_range is kept");
assert(cleaned.email === undefined, "email key dropped");
assert(cleaned.phone === undefined, "phone key dropped");
assert(cleaned.buyer_phone === undefined, "buyer_phone dropped");
assert(cleaned.wallet === undefined, "wallet key dropped");
assert(cleaned.name === undefined, "name key dropped");
assert(cleaned.session_id === undefined, "session_id dropped");
assert(cleaned.note === undefined, "email value dropped");
assert(cleaned.href === undefined, "wa.me value dropped");

const amplitudeSrc = readFileSync(resolve("lib/amplitude.ts"), "utf8");
assert(amplitudeSrc.includes('serverZone: AMPLITUDE_SERVER_ZONE'), "init uses EU server zone");
assert(amplitudeSrc.includes("api.eu.amplitude.com"), "init targets EU ingest host");
assert(amplitudeSrc.includes("formInteractions: false"), "form input capture disabled");
assert(amplitudeSrc.includes("elementInteractions: false"), "element/form field capture disabled");
assert(amplitudeSrc.includes("fetchRemoteConfig: false"), "remote config cannot re-enable capture");
assert(!amplitudeSrc.includes("sessionReplay"), "session replay is not installed");
assert(!amplitudeSrc.includes("@amplitude/plugin-session-replay"), "session replay plugin absent");
assert(amplitudeSrc.includes('import("@amplitude/analytics-browser")'), "SDK loads lazily");
assert(amplitudeSrc.includes("NEXT_PUBLIC_AMPLITUDE_API_KEY"), "key comes from env");
assert(!/init\(\s*["'][A-Za-z0-9]{8,}/.test(amplitudeSrc), "API key is not hardcoded");

const layout = readFileSync(resolve("app/[locale]/layout.tsx"), "utf8");
assert(layout.includes("<AmplitudeConsentGate />"), "layout mounts the consent gate");
assert(
  layout.indexOf("<ConsentProvider>") < layout.indexOf("<AmplitudeConsentGate />"),
  "Amplitude gate sits inside ConsentProvider",
);

const listing = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
assert(listing.includes("trackListingViewed"), "listing viewed is instrumented");
assert(listing.includes("trackOfferOpened"), "offer opened is instrumented");
assert(listing.includes("trackOfferSubmitted"), "offer submitted is instrumented");
assert(listing.includes("trackWhatsAppClick"), "programmatic WhatsApp open is instrumented");
assert(listing.includes('trackEvent("view_listing"'), "existing GA4 listing view stays");
assert(listing.includes('trackFunnelEvent("offer_started"'), "existing offer_started stays");
assert(listing.includes('trackFunnelEvent("offer_submitted"'), "existing offer_submitted stays");

const sticky = readFileSync(resolve("app/[locale]/anunt/[id]/StickyContactBar.tsx"), "utf8");
assert(sticky.includes('trackEvent("click_listing_whatsapp"'), "existing WhatsApp GA4 event stays");
assert(sticky.includes("https://wa.me/") || sticky.includes("buildListingWhatsAppHref"), "WhatsApp href unchanged");

const publish = readFileSync(resolve("app/[locale]/pune-anunt/PuneAnuntClient.tsx"), "utf8");
assert(publish.includes("trackCheckoutStarted"), "listing Stripe checkout is instrumented");
assert(publish.includes("/api/stripe/checkout"), "existing Stripe checkout request stays");

const demand = readFileSync(resolve("app/[locale]/posteaza-cerere/PosteazaCerereClient.tsx"), "utf8");
assert(demand.includes("trackCheckoutStarted"), "demand Stripe checkout is instrumented");

const dashboard = readFileSync(resolve("app/[locale]/dashboard/page.tsx"), "utf8");
assert(dashboard.includes("trackCheckoutStarted"), "dashboard Stripe resume is instrumented");
assert(dashboard.includes("trackPaymentSuccessPage"), "dashboard payment success is instrumented");
assert(dashboard.includes('trackEvent("checkout_listing_success"'), "existing GA4 payment success stays");

const dealerButton = readFileSync(resolve("app/[locale]/dealeri/DealerSubscribeButton.tsx"), "utf8");
assert(dealerButton.includes("trackCheckoutStarted"), "dealer Stripe checkout is instrumented");

const dealerPage = readFileSync(resolve("app/[locale]/dealeri/page.tsx"), "utf8");
assert(dealerPage.includes("DealerPaymentSuccessTracker"), "dealer success page is instrumented");

const gaTouched = execFileSync(
  "git",
  [
    "diff",
    "--name-only",
    "HEAD",
    "--",
    "lib/analytics.ts",
    "lib/consentTags.ts",
    "app/components/ConsentedPageViewTracker.tsx",
    "app/components/ConsentProvider.tsx",
    "lib/consentPreferences.ts",
  ],
  { encoding: "utf8" },
).trim();
assert(gaTouched === "", `GA4 files stay unmodified, got: ${gaTouched || "(empty)"}`);

assert(AMPLITUDE_EVENTS.listingViewed === "listing_viewed", "listing event name");
assert(AMPLITUDE_EVENTS.whatsappClick === "whatsapp_click", "whatsapp event name");
assert(AMPLITUDE_EVENTS.offerOpened === "offer_opened", "offer opened event name");
assert(AMPLITUDE_EVENTS.offerSubmitted === "offer_submitted", "offer submitted event name");
assert(AMPLITUDE_EVENTS.checkoutStarted === "checkout_started", "checkout event name");
assert(AMPLITUDE_EVENTS.paymentSuccessPage === "payment_success_page", "payment success event name");

const pkg = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as {
  dependencies?: Record<string, string>;
};
assert(
  Boolean(pkg.dependencies?.["@amplitude/analytics-browser"]),
  "analytics-browser SDK is a dependency",
);
assert(
  !pkg.dependencies?.["@amplitude/plugin-session-replay-browser"] &&
    !pkg.dependencies?.["@amplitude/unified"],
  "session replay packages are not installed",
);

console.log("OK amplitude");
