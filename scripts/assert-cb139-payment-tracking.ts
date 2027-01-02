/**
 * CB-139: GA4 purchase after Stripe-confirmed payment, WhatsApp click event, payment source.
 * CI-safe: no network, no database, no Stripe session is created.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type Stripe from "stripe";
import { confirmationFromSession } from "../app/api/stripe/checkout-confirmation/route";
import {
  confirmedPurchaseFromResponse,
  isStripeCheckoutSessionId,
  purchaseEventParams,
} from "../lib/ga4Purchase";
import { WHATSAPP_CLICK_EVENT } from "../lib/whatsappClickEvent";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}
function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const read = (p: string) => readFileSync(resolve(p), "utf8");
const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const SID = "cs_test_a1B2c3D4e5F6g7H8";

type S = Pick<Stripe.Checkout.Session, "id" | "payment_status" | "amount_total" | "currency" | "metadata">;
const sess = (over: Partial<S> = {}): S =>
  ({
    id: SID,
    payment_status: "paid",
    amount_total: 7900,
    currency: "ron",
    metadata: { userId: USER, type: "listing" },
    ...over,
  }) as S;

// Server confirmation.
const ok = confirmationFromSession(sess(), USER);
assert(ok.status === 200 && ok.body.paid === true, "paid owner session is confirmed");
if (ok.status === 200) {
  assert(ok.body.transaction_id === SID, "transaction_id is the Checkout Session id");
  assert(ok.body.value === 79 && ok.body.currency === "RON", "value is in major units, currency upper-case");
  assert(ok.body.checkout_type === "listing", "listing type");
  assert(!JSON.stringify(ok.body).includes(USER), "response has no user id");
}
assert(confirmationFromSession(sess({ payment_status: "unpaid" }), USER).status === 409, "unpaid session is not a purchase");
assert(confirmationFromSession(sess(), OTHER).status === 404, "another user's session is refused");
assert(confirmationFromSession(sess({ metadata: { type: "listing" } }), USER).status === 404, "session without owner is refused");
assert(
  confirmationFromSession(sess({ metadata: { userId: USER, type: "dealer" } }), USER).status === 404,
  "non listing/demand session is refused",
);
const demand = confirmationFromSession(sess({ metadata: { userId: USER, type: "demand" }, amount_total: 4900 }), USER);
assert(demand.status === 200 && demand.body.checkout_type === "demand" && demand.body.value === 49, "demand purchase");
assert(confirmationFromSession(sess({ amount_total: null }), USER).status === 409, "missing amount is refused");

const route = read("app/api/stripe/checkout-confirmation/route.ts");
assert(!/\.(insert|update|upsert|delete)\(/.test(route), "confirmation route writes nothing");
assert(!/sessions\.(create|update|expire)\(/.test(route), "confirmation route does not change Stripe sessions");
assert(route.includes("auth.getUser()"), "confirmation route requires a signed-in user");

// Browser side.
assert(isStripeCheckoutSessionId(SID) && isStripeCheckoutSessionId("cs_live_" + "a".repeat(24)), "session id format accepted");
assert(!isStripeCheckoutSessionId("cs_live_<script>") && !isStripeCheckoutSessionId("") && !isStripeCheckoutSessionId(null), "bad session ids rejected");
const parsed = confirmedPurchaseFromResponse({ paid: true, transaction_id: SID, value: 79, currency: "ron", checkout_type: "listing" });
assert(parsed && parsed.currency === "RON", "client accepts confirmed purchase");
assert(confirmedPurchaseFromResponse({ paid: false, transaction_id: SID, value: 79, currency: "ron" }) === null, "unpaid response ignored");
assert(confirmedPurchaseFromResponse({ paid: true, transaction_id: "x", value: 79, currency: "ron" }) === null, "bad id ignored");
assert(confirmedPurchaseFromResponse({ paid: true, transaction_id: SID, value: -1, currency: "ron" }) === null, "negative value ignored");
if (parsed) {
  const params = purchaseEventParams(parsed);
  assert(params.transaction_id === SID && params.value === 79 && params.currency === "RON", "purchase params");
  assert(!("email" in params) && !("listing_id" in params), "purchase params carry no personal data or listing id");
}

const client = read("lib/ga4Purchase.ts");
assert(client.includes("if (!hasAnalyticsConsent())"), "purchase waits for analytics consent");
assert(client.includes("alreadySent(purchase.transaction_id)"), "purchase dedupes per transaction_id");
assert(client.includes('trackEvent("purchase"'), "purchase is sent as GA4 purchase");
assert(client.includes(JSON.stringify("/api/stripe/checkout-confirmation").slice(1, -1)), "client verifies through the confirmation route");

const dashboard = read("app/[locale]/dashboard/page.tsx");
assert(dashboard.includes("reportConfirmedPurchase(sessionIdParam"), "dashboard reports confirmed purchase");
assert(dashboard.includes('trackEvent("checkout_listing_success", baseParams)'), "legacy checkout_listing_success kept");
assert(dashboard.includes('trackEvent("checkout_demand_success", baseParams)'), "legacy checkout_demand_success kept");

// WhatsApp: one clean event on each WhatsApp contact placement.
assert(WHATSAPP_CLICK_EVENT === "whatsapp_click", "event name is whatsapp_click");
for (const [file, placement] of [
  ["app/[locale]/anunt/[id]/PremiumSellerCard.tsx", "sidebar"],
  ["app/[locale]/anunt/[id]/StickyContactBar.tsx", "mobile_sticky_bar"],
  ["app/[locale]/anunt/[id]/AnuntClient.tsx", "schedule_viewing"],
] as const) {
  assert(read(file).includes(`trackWhatsAppClickGa4("${placement}"`), `${file} sends whatsapp_click (${placement})`);
}
const wa = read("lib/whatsappClickEvent.ts");
assert(wa.includes("trackEvent(WHATSAPP_CLICK_EVENT"), "whatsapp_click goes through consent-aware trackEvent");
assert(!/phone|listing_id/.test(wa.split("*/")[1] ?? ""), "whatsapp_click carries no phone or listing id");

// Constraints: this change does not touch /r/{slug}, reorder (bumped_at), or revalidation.
import { execSync } from "node:child_process";
try {
  const changed = execSync("git diff --name-only origin/main", { encoding: "utf8" }).split("\n").filter(Boolean);
  assert(!changed.some((f) => /(^|\/)r\/\[slug\]/.test(f)), "/r/{slug} untouched");
  assert(!changed.some((f) => /revalidate|bump/i.test(f)), "revalidate and bump untouched");
} catch (e) {
  if (e instanceof Error && e.message.startsWith("FAIL")) throw e;
}

console.log("PASS cb139 payment tracking");
