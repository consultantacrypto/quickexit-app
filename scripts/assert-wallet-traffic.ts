/**
 * Wallets page and homepage-band measurement. CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LISTING_TRAFFIC_PRODUCTION_SUPABASE_HOST } from "../lib/listingTraffic";
import { handleWalletTrafficPost } from "../lib/walletTrafficHandle";
import {
  parseWalletTrafficBody,
  recordWalletTrafficEvent,
  toWalletTrafficInsert,
  walletTrafficWriteAllowed,
  type WalletTrafficInsert,
  type WalletTrafficStore,
} from "../lib/walletTraffic";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const SESSION = "11111111-1111-4111-8111-111111111111";

function memoryStore(rows: WalletTrafficInsert[] = []): WalletTrafficStore & { rows: WalletTrafficInsert[] } {
  return {
    rows,
    async findRecent(filter) {
      const since = Date.parse(filter.sinceIso);
      const found = rows.some((row) => {
        if (row.session_id !== filter.sessionId) return false;
        if (row.event_type !== filter.eventType) return false;
        if (row.placement !== filter.placement) return false;
        if (row.partner !== filter.partner) return false;
        if (row.product !== filter.product) return false;
        if (row.slot_index !== filter.slotIndex) return false;
        return Date.parse("2026-12-02T12:00:00.000Z") >= since;
      });
      return { found, error: false };
    },
    async insert(row) {
      rows.push(row);
      return { error: false };
    },
  };
}

const pageView = {
  event_type: "view",
  placement: "wallets_page",
  partner: null,
  product: null,
  slot_index: null,
  session_id: SESSION,
  utm_source: "youtube",
  utm_medium: "social",
  utm_campaign: "wallets",
  utm_content: "ledger",
  utm_term: "cold wallet",
  referrer: "https://www.youtube.com/watch?v=abc&email=person@example.com",
  email: "person@example.com",
  ip: "203.0.113.10",
  user_agent: "Mozilla/5.0 Secret",
  affiliate_url: "https://shop.example/r?click=1",
};

const parsedView = parseWalletTrafficBody(pageView);
assert(parsedView.ok, "page view parses");
if (!parsedView.ok) fail("page view");
assert(parsedView.event.referrer === "https://www.youtube.com/watch", "referrer keeps origin and path and drops the query");
assert(parsedView.event.utm.utm_source === "youtube", "utm source kept");
assert(parsedView.event.utm.utm_content === "ledger", "utm content kept");
const insertedView = toWalletTrafficInsert(parsedView.event);
assert(!("email" in insertedView), "insert has no email");
assert(!("ip" in insertedView), "insert has no ip");
assert(!("user_agent" in insertedView), "insert has no user agent");
assert(!("affiliate_url" in insertedView), "insert has no affiliate url");
assert(insertedView.event_type === "view", "view event type");
assert(insertedView.placement === "wallets_page", "wallets page placement");

const band = parseWalletTrafficBody({
  ...pageView,
  placement: "home_band",
  referrer: "https://www.google.com/search?q=ledger",
});
assert(band.ok && band.event.placement === "home_band", "homepage band impression");
assert(band.ok && band.event.referrer === "https://www.google.com/search", "search referrer drops the query");

const click = parseWalletTrafficBody({
  event_type: "click",
  placement: "wallets_page",
  partner: "ledger",
  product: "ledger-stax",
  slot_index: 2,
  session_id: SESSION,
  utm_source: "newsletter person@example.com",
  referrer: "javascript:alert(1)",
});
assert(click.ok, "affiliate click parses");
if (!click.ok) fail("click");
assert(click.event.partner === "ledger" && click.event.product === "ledger-stax", "click product and partner");
assert(click.event.slotIndex === 2, "slot index kept");
assert(click.event.utm.utm_source == null, "email-like utm is dropped");
assert(click.event.referrer == null, "non-http referrer is dropped");

const codeCopy = parseWalletTrafficBody({
  event_type: "code_copy",
  placement: "wallets_page",
  partner: "tangem",
  product: "tangem-3-pack",
  slot_index: null,
  session_id: SESSION,
  utm_source: "gclid-secret",
});
assert(codeCopy.ok && codeCopy.event.eventType === "code_copy", "checkout code copy parses");
assert(codeCopy.ok && codeCopy.event.utm.utm_source == null, "click id utm is dropped");
assert(codeCopy.ok && !JSON.stringify(toWalletTrafficInsert(codeCopy.event)).includes("DANIEL"), "code value is not stored");

assert(!parseWalletTrafficBody({ ...pageView, event_type: "pageview" }).ok, "listing pageview type is rejected");
assert(!parseWalletTrafficBody({ ...pageView, partner: "ledger" }).ok, "a view cannot name a partner");
assert(!parseWalletTrafficBody({ event_type: "click", placement: "home_band", session_id: SESSION }).ok, "click needs a partner");
assert(
  !parseWalletTrafficBody({ ...pageView, session_id: "not-a-uuid" }).ok,
  "session must be a uuid",
);
assert(
  !parseWalletTrafficBody({
    event_type: "click",
    placement: "home_band",
    partner: "Ledger",
    session_id: SESSION,
  }).ok,
  "partner stays a slug",
);

const store = memoryStore();
async function main() {
  const first = await recordWalletTrafficEvent(store, parsedView.event, new Date("2026-12-02T12:00:00.000Z"));
  const second = await recordWalletTrafficEvent(store, parsedView.event, new Date("2026-12-02T12:05:00.000Z"));
  assert(first === "inserted" && second === "duplicate", "same view is deduped inside the window");
  assert(store.rows.length === 1, "duplicate does not insert");

  assert(
    walletTrafficWriteAllowed({
      vercelEnv: "preview",
      supabaseUrl: "https://staging-example.supabase.co",
    }),
    "staging host stays writable from preview",
  );
  assert(
    !walletTrafficWriteAllowed({
      vercelEnv: "preview",
      supabaseUrl: `https://${LISTING_TRAFFIC_PRODUCTION_SUPABASE_HOST}`,
    }),
    "preview pointed at production does not write",
  );
  assert(
    walletTrafficWriteAllowed({
      vercelEnv: "production",
      supabaseUrl: `https://${LISTING_TRAFFIC_PRODUCTION_SUPABASE_HOST}`,
    }),
    "production runtime can write production",
  );

  const ignored = await handleWalletTrafficPost({
    sameOrigin: false,
    rateAllowed: true,
    bodyText: JSON.stringify(pageView),
    vercelEnv: "preview",
    supabaseUrl: "https://staging-example.supabase.co",
    openStore: () => memoryStore(),
  });
  assert(ignored.outcome === "ignored", "cross-origin beacon is ignored");

  const accepted = await handleWalletTrafficPost({
    sameOrigin: true,
    rateAllowed: true,
    bodyText: JSON.stringify({
      event_type: "code_copy",
      placement: "wallets_page",
      partner: "tangem",
      product: "tangem-2",
      slot_index: null,
      session_id: SESSION,
    }),
    vercelEnv: "preview",
    supabaseUrl: "https://staging-example.supabase.co",
    openStore: () => memoryStore(),
  });
  assert(accepted.outcome === "inserted", "same-origin code copy is inserted");
}

void main().then(() => {
const migration = readFileSync(
  resolve("supabase/migrations/20261202191000_wallet_traffic_events.sql"),
  "utf8",
);
assert(migration.includes("CREATE TABLE IF NOT EXISTS public.wallet_traffic_events"), "events table");
assert(migration.includes("event_type IN ('view', 'click', 'code_copy')"), "event types");
assert(migration.includes("placement IN ('wallets_page', 'home_band')"), "placements");
assert(migration.includes("CREATE OR REPLACE VIEW public.wallet_click_daily"), "daily view");
assert(migration.includes("security_invoker = true"), "view is security invoker");
assert(migration.includes("REVOKE ALL ON TABLE public.wallet_traffic_events FROM anon"), "anon cannot use the table");
assert(migration.includes("REVOKE ALL ON TABLE public.wallet_click_daily FROM anon"), "anon cannot read the view");
assert(migration.includes("REVOKE ALL ON TABLE public.wallet_click_daily FROM authenticated"), "authenticated cannot read the view");
assert(migration.includes("GRANT SELECT, INSERT ON TABLE public.wallet_traffic_events TO service_role"), "service role writes");
assert(!migration.includes("GRANT SELECT ON TABLE public.wallet_traffic_events TO anon"), "no anon select grant");
assert(!migration.includes("TO anon, authenticated"), "no shared anon grant");
assert(migration.includes("DROP TABLE IF EXISTS public.wallet_traffic_events"), "rollback drops the table");
assert(!migration.includes("listing_traffic_events"), "migration does not alter listing traffic");
assert(!/^\s*INSERT\b/im.test(migration), "migration has no insert");

const dailyView = readFileSync(
  resolve("supabase/migrations/20261203153000_wallet_click_daily_v2.sql"),
  "utf8",
);
assert(dailyView.includes("CREATE OR REPLACE VIEW public.wallet_click_daily"), "v2 replaces the daily view");
assert(dailyView.includes("CREATE OR REPLACE VIEW public.wallet_placement_daily"), "v2 adds the placement view");
assert(dailyView.includes("security_invoker = true"), "v2 views are security invoker");
assert(dailyView.includes("Europe/Bucharest"), "v2 keeps Bucharest days");
assert(dailyView.includes("utm_campaign"), "v2 groups by utm_campaign");
assert(dailyView.includes("NULLIF"), "v2 ctr divides by placement views");
assert(dailyView.includes("REVOKE ALL ON TABLE public.wallet_click_daily FROM anon"), "anon cannot read the replaced view");
assert(dailyView.includes("REVOKE ALL ON TABLE public.wallet_click_daily FROM authenticated"), "authenticated cannot read the replaced view");
assert(dailyView.includes("GRANT SELECT ON TABLE public.wallet_click_daily TO service_role"), "service role reads the replaced view");
assert(dailyView.includes("REVOKE ALL ON TABLE public.wallet_placement_daily FROM anon"), "anon cannot read the placement view");
assert(dailyView.includes("REVOKE ALL ON TABLE public.wallet_placement_daily FROM authenticated"), "authenticated cannot read the placement view");
assert(dailyView.includes("GRANT SELECT ON TABLE public.wallet_placement_daily TO service_role"), "service role reads the placement view");
assert(!dailyView.includes("GRANT SELECT ON TABLE public.wallet_click_daily TO anon"), "no anon select on the replaced view");
assert(!dailyView.includes("TO anon, authenticated"), "v2 has no shared anon grant");
assert(!/^\s*INSERT\b/im.test(dailyView), "v2 migration has no insert");
assert(!dailyView.includes("listing_traffic_events"), "v2 migration does not alter listing traffic");

const scorecard = readFileSync(resolve("docs/wallets-scorecard.sql"), "utf8");
assert(scorecard.includes("FROM public.wallet_click_daily"), "scorecard reads the view");
assert(scorecard.includes("FROM public.wallet_placement_daily"), "scorecard reads placement totals");
assert(scorecard.includes("utm_campaign"), "scorecard shows utm_campaign");
assert(scorecard.includes("Europe/Bucharest"), "scorecard keeps the Bucharest day");
assert(!/^\s*(INSERT|UPDATE|DELETE|ALTER|DROP)\b/im.test(scorecard), "scorecard is read-only");

const route = readFileSync(resolve("app/api/traffic/wallet-measure/route.ts"), "utf8");
assert(route.includes('from("wallet_traffic_events")'), "route writes the dedicated table");
assert(!route.includes("listing_traffic_events"), "route does not reuse listing traffic");
assert(route.includes("takeListingTrafficRateLimit"), "route rate-limits like listing traffic");
assert(route.includes('createHash("sha256")'), "rate-limit key is a hash");
assert(!route.includes("affiliate_url"), "route does not store an affiliate url");
assert(route.includes("status: 204"), "route answers 204");

const client = readFileSync(resolve("lib/walletTrafficClient.ts"), "utf8");
assert(client.includes("navigator.sendBeacon"), "client prefers sendBeacon");
assert(client.includes("keepalive: true"), "fetch stays keepalive");
assert(!client.includes("preventDefault"), "client does not cancel navigation");
assert(client.includes("readOrCreateVisitSessionId"), "client reuses the visit session");
assert(client.includes("rememberVisitUtm"), "client reuses first-touch utm");

const catalog = readFileSync(resolve("app/[locale]/wallets/WalletCatalog.tsx"), "utf8");
assert(catalog.includes("buildWalletOutboundUrl"), "catalog href builder is unchanged");
assert(catalog.includes("WALLET_OUTBOUND_REL"), "catalog rel is unchanged");
assert(catalog.includes('eventType: "code_copy"'), "catalog reports a code copy");
assert(catalog.includes("reportWalletMeasure"), "catalog reports the new measurement");
assert(!catalog.includes("DANIELMIHAI"), "catalog does not embed the checkout code");

const home = readFileSync(resolve("app/components/HomeWalletShelf.tsx"), "utf8");
assert(home.includes("HomeWalletCardLink"), "homepage cards report a click");
assert(home.includes("href={`/wallets#brand-${brand.slug}`}"), "homepage card href is unchanged");
const cardLink = readFileSync(resolve("app/components/HomeWalletCardLink.tsx"), "utf8");
assert(cardLink.includes('placement: "home_band"'), "homepage card click is a band placement");
assert(cardLink.includes("eventType: \"click\""), "homepage card click uses the click type");
assert(!cardLink.includes("preventDefault"), "homepage card click does not cancel navigation");

const rail = readFileSync(resolve("app/components/HomeWalletRail.tsx"), "utf8");
assert(rail.includes('placement: "home_band"'), "homepage band reports an impression");
assert(!rail.includes("preventDefault"), "homepage click does not cancel navigation");

const beacon = readFileSync(resolve("app/[locale]/wallets/WalletTrafficBeacon.tsx"), "utf8");
assert(beacon.includes('placement: "wallets_page"'), "wallets page reports a view");
assert(beacon.includes("eventType: \"view\""), "wallets page view uses the view type");

console.log("ok wallet traffic");
});
