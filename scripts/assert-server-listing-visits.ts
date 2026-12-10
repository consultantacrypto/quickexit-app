/**
 * Server-side listing visits. CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildListingServerVisitRow,
  bucharestMinuteKey,
  classifyListingServerVisit,
  insertListingServerVisit,
  isMissingListingServerVisitStore,
  isYtNoReferrerPublishMinute,
  listingServerVisitsEnabled,
  parseListingServerVisitUtm,
  shouldRecordListingServerVisit,
  type ListingServerVisitRequest,
  type ListingServerVisitRow,
} from "../lib/listingServerVisit";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const CHROME =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const PUBLISHED = new Date("2026-12-10T12:00:44.000Z");
const SAME_MINUTE = new Date("2026-12-10T12:00:59.000Z");
const NEXT_MINUTE = new Date("2026-12-10T12:01:00.000Z");

function request(overrides: Partial<ListingServerVisitRequest> = {}): ListingServerVisitRequest {
  return {
    method: "GET",
    pathname: "/ro/anunt/voyah-dreamer",
    search: "?utm_source=youtube&utm_medium=social&utm_campaign=shorts&utm_content=voyah_price&utm_term=drop",
    referrer: null,
    userAgent: CHROME,
    purpose: null,
    xPurpose: null,
    secPurpose: null,
    secFetchMode: "navigate",
    secFetchDest: "document",
    secFetchUser: "?1",
    nextRouterPrefetch: null,
    rsc: null,
    visitedAt: SAME_MINUTE,
    publishedAt: null,
    ipForHash: "203.0.113.10",
    hashSalt: "test-salt",
    ...overrides,
  };
}

async function main() {
  assert(listingServerVisitsEnabled("1"), "flag 1 enables writes");
  assert(!listingServerVisitsEnabled("true"), "flag true stays off");
  assert(!listingServerVisitsEnabled("0"), "flag 0 stays off");
  assert(!listingServerVisitsEnabled(undefined), "missing flag stays off");
  assert(!listingServerVisitsEnabled(""), "empty flag stays off");

  assert(
    !shouldRecordListingServerVisit({
      enabled: false,
      method: "GET",
      pathname: "/ro/anunt/voyah-dreamer",
      status: 200,
    }),
    "disabled flag does not record",
  );
  assert(
    !shouldRecordListingServerVisit({
      enabled: true,
      method: "POST",
      pathname: "/ro/anunt/voyah-dreamer",
      status: 200,
    }),
    "POST is not a visit",
  );
  assert(
    !shouldRecordListingServerVisit({
      enabled: true,
      method: "GET",
      pathname: "/ro/anunt/voyah-dreamer",
      status: 308,
    }),
    "redirect hop is not a visit",
  );
  assert(
    !shouldRecordListingServerVisit({
      enabled: true,
      method: "GET",
      pathname: "/r/x6",
      status: 200,
    }),
    "short redirect path is not recorded",
  );
  assert(
    shouldRecordListingServerVisit({
      enabled: true,
      method: "GET",
      pathname: "/en/anunt/voyah-dreamer",
      status: 200,
    }),
    "english listing GET is recorded",
  );

  const utm = parseListingServerVisitUtm(
    "?utm_source=YouTube&utm_medium=social&utm_campaign=shorts&utm_content=voyah_price&utm_term=secret&email=person@example.com",
  );
  assert(utm.utm_source === "yt", "utm_source normalizes youtube to yt");
  assert(utm.utm_medium === "social", "utm_medium kept");
  assert(utm.utm_campaign === "shorts", "utm_campaign kept");
  assert(utm.utm_content === "voyah_price", "utm_content kept");
  assert(!("utm_term" in utm), "utm_term is not stored");
  assert(parseListingServerVisitUtm("?utm_source=person@example.com").utm_source === undefined, "email utm dropped");
  assert(parseListingServerVisitUtm("?utm_source=gclid_abc").utm_source === undefined, "click id utm dropped");
  assert(parseListingServerVisitUtm("?utm_source=").utm_source === undefined, "empty utm dropped");

  const publishedKey = bucharestMinuteKey(PUBLISHED);
  const sameKey = bucharestMinuteKey(SAME_MINUTE);
  const nextKey = bucharestMinuteKey(NEXT_MINUTE);
  assert(publishedKey === "2026-12-10T14:00", "publish instant is 14:00 in Bucharest");
  assert(sameKey === publishedKey, "14:00:59 Bucharest is the same minute");
  assert(nextKey === "2026-12-10T14:01", "the next minute is distinct");
  assert(
    isYtNoReferrerPublishMinute({
      utmSource: "youtube",
      hasReferrer: false,
      visitedAt: SAME_MINUTE,
      publishedAt: PUBLISHED,
    }),
    "yt without referrer in the publish minute is the suspect cluster",
  );
  assert(
    !isYtNoReferrerPublishMinute({
      utmSource: "yt",
      hasReferrer: false,
      visitedAt: NEXT_MINUTE,
      publishedAt: PUBLISHED,
    }),
    "the following minute is not the publish cluster",
  );
  assert(
    !isYtNoReferrerPublishMinute({
      utmSource: "yt",
      hasReferrer: true,
      visitedAt: SAME_MINUTE,
      publishedAt: PUBLISHED,
    }),
    "a referrer keeps the hit out of the publish-minute rule",
  );
  assert(
    !isYtNoReferrerPublishMinute({
      utmSource: "yt",
      hasReferrer: false,
      visitedAt: SAME_MINUTE,
      publishedAt: null,
    }),
    "missing publish time cannot mark the minute rule",
  );
  assert(
    !isYtNoReferrerPublishMinute({
      utmSource: "ig",
      hasReferrer: false,
      visitedAt: SAME_MINUTE,
      publishedAt: PUBLISHED,
    }),
    "instagram is not the yt publish-minute rule",
  );

  const navigation = await buildListingServerVisitRow(request());
  assert(navigation, "browser navigation builds a row");
  if (!navigation) fail("unreachable");
  assert(navigation.suspect === false, "yt app navigation with an empty referrer is kept as a visit");
  assert(navigation.suspect_reason === null, "browser navigation has no suspect reason");
  assert(navigation.utm_source === "yt" && navigation.utm_content === "voyah_price", "row keeps normalized utm");
  assert(navigation.has_referrer === false && navigation.referrer_host === null, "missing referrer stays empty");
  assert(navigation.visitor_day_hash?.length === 64, "daily hash is sha-256 hex");
  const rowKeys = Object.keys(navigation).sort();
  assert(!rowKeys.includes("ip") && !rowKeys.includes("user_agent") && !rowKeys.includes("email"), "row has no pii fields");
  assert(!JSON.stringify(navigation).includes("203.0.113.10"), "raw ip is not stored");
  assert(!JSON.stringify(navigation).includes("Pixel 8"), "user agent is not stored");
  assert(!JSON.stringify(navigation).includes("utm_term"), "utm_term is not stored");

  const publishMinute = await buildListingServerVisitRow(
    request({ publishedAt: PUBLISHED }),
  );
  assert(
    publishMinute?.suspect === true &&
      publishMinute.suspect_reason === "yt_no_referrer_publish_minute",
    "publish-minute yt hit is marked and still returned",
  );

  const previewShaped = await buildListingServerVisitRow(
    request({
      secFetchMode: null,
      secFetchDest: null,
      secFetchUser: null,
      userAgent: "python-requests/2.32.0",
    }),
  );
  assert(
    previewShaped?.suspect === true &&
      previewShaped.suspect_reason === "yt_no_referrer_non_navigation",
    "yt without referrer and without a browser navigation is suspect",
  );
  assert(previewShaped?.listing_id === "voyah-dreamer", "suspect rows are not dropped");

  const clientNavigation = await buildListingServerVisitRow(
    request({
      secFetchMode: "cors",
      secFetchDest: "empty",
      secFetchUser: null,
      rsc: "1",
    }),
  );
  assert(clientNavigation?.suspect === false, "an RSC navigation is a real visit");

  const googlebot = await buildListingServerVisitRow(
    request({
      userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      search: "",
      secFetchMode: null,
      secFetchDest: null,
      secFetchUser: null,
    }),
  );
  assert(googlebot?.bot_class === "crawler" && googlebot.suspect_reason === "crawler", "googlebot is a crawler");
  assert(!JSON.stringify(googlebot).includes("Googlebot"), "crawler user agent is not stored");

  const facebook = classifyListingServerVisit({
    userAgent: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    purpose: null,
    xPurpose: null,
    secPurpose: null,
    secFetchMode: null,
    secFetchDest: null,
    secFetchUser: null,
    nextRouterPrefetch: null,
    rsc: null,
    utmSource: null,
    hasReferrer: false,
    visitedAt: SAME_MINUTE,
    publishedAt: null,
  });
  assert(facebook.botClass === "preview" && facebook.suspectReason === "preview", "facebook unfurl is preview");

  const purposePreview = classifyListingServerVisit({
    userAgent: CHROME,
    purpose: "preview",
    xPurpose: null,
    secPurpose: null,
    secFetchMode: "navigate",
    secFetchDest: "document",
    secFetchUser: "?1",
    nextRouterPrefetch: null,
    rsc: null,
    utmSource: null,
    hasReferrer: false,
    visitedAt: SAME_MINUTE,
    publishedAt: null,
  });
  assert(purposePreview.suspectReason === "preview", "purpose preview header is suspect");

  const prefetch = classifyListingServerVisit({
    userAgent: CHROME,
    purpose: null,
    xPurpose: null,
    secPurpose: "prefetch",
    secFetchMode: "no-cors",
    secFetchDest: "empty",
    secFetchUser: null,
    nextRouterPrefetch: null,
    rsc: null,
    utmSource: "yt",
    hasReferrer: false,
    visitedAt: SAME_MINUTE,
    publishedAt: null,
  });
  assert(prefetch.botClass === "prefetch" && prefetch.suspect, "prefetch header is marked, not dropped");

  const routerPrefetch = classifyListingServerVisit({
    userAgent: CHROME,
    purpose: null,
    xPurpose: null,
    secPurpose: null,
    secFetchMode: "cors",
    secFetchDest: "empty",
    secFetchUser: null,
    nextRouterPrefetch: "1",
    rsc: null,
    utmSource: null,
    hasReferrer: true,
    visitedAt: SAME_MINUTE,
    publishedAt: null,
  });
  assert(routerPrefetch.suspectReason === "prefetch", "next router prefetch is marked");

  const withReferrer = await buildListingServerVisitRow(
    request({
      referrer: "https://www.youtube.com/watch?v=abc&email=person@example.com",
      search: "",
    }),
  );
  assert(withReferrer?.has_referrer === true, "external referrer is noted");
  assert(withReferrer?.referrer_host === "youtube.com", "referrer host drops www");
  assert(!JSON.stringify(withReferrer).includes("person@example.com"), "referrer query email is dropped");
  assert(!JSON.stringify(withReferrer).includes("/watch"), "referrer path is not stored");
  assert(withReferrer?.suspect === false, "a normal referrer visit is not suspect");

  const internal = await buildListingServerVisitRow(
    request({
      referrer: "https://www.quickexit.ro/ro/anunt/other?utm_source=yt",
      search: "",
    }),
  );
  assert(internal?.has_referrer === true && internal.referrer_host === null, "own host is not stored as a source");
  assert(!JSON.stringify(internal).includes("utm_source=yt"), "internal referrer query is dropped");

  const salted = navigation.visitor_day_hash;
  const otherDay = await buildListingServerVisitRow(
    request({ visitedAt: new Date("2026-12-11T12:00:59.000Z") }),
  );
  assert(otherDay?.visitor_day_hash && otherDay.visitor_day_hash !== salted, "hash changes with the Bucharest day");
  const unsalted = await buildListingServerVisitRow(request({ hashSalt: "  " }));
  assert(unsalted?.visitor_day_hash === null, "missing salt stores no hash");
  const shortLink = await buildListingServerVisitRow(request({ pathname: "/r/x6" }));
  assert(shortLink === null, "short link route builds no row");

  const slow = await insertListingServerVisit({
    row: navigation,
    timeoutMs: 30,
    insert: () => new Promise<{ errorCode: string | null }>(() => undefined),
  });
  assert(slow === "ignored", "a slow insert times out without throwing");

  const missing = await insertListingServerVisit({
    row: navigation,
    insert: async () => ({
      errorCode: "PGRST205",
      message: "Could not find the table public.listing_server_visits in the schema cache",
    }),
  });
  assert(missing === "ignored", "a missing table does not throw");
  assert(isMissingListingServerVisitStore("42P01", "relation listing_server_visits does not exist"), "undefined table is ignored");
  const rejected = await insertListingServerVisit({
    row: navigation,
    insert: async () => ({ errorCode: "23514", message: "check constraint" }),
  });
  assert(rejected === "failed", "a real insert error is reported as failed");
  const inserted = await insertListingServerVisit({
    row: navigation,
    insert: async (row: ListingServerVisitRow) => {
      assert(!("ip" in row), "insert callback does not receive an ip");
      return { errorCode: null };
    },
  });
  assert(inserted === "inserted", "a clean insert resolves");

  const page = readFileSync(resolve("app/[locale]/anunt/[id]/page.tsx"), "utf8");
  const seo = readFileSync(resolve("lib/listingSeo.ts"), "utf8");
  const revalidateRoute = readFileSync(resolve("app/api/revalidate/route.ts"), "utf8");
  const middleware = readFileSync(resolve("middleware.ts"), "utf8");
  const migration = readFileSync(
    resolve("supabase/migrations/20261210120000_listing_server_visits.sql"),
    "utf8",
  );
  const banner = readFileSync(resolve("app/components/ConsentBanner.tsx"), "utf8");
  assert(page.includes("export const revalidate = 60"), "listing page is ISR for 60 seconds");
  assert(page.includes("generateStaticParams"), "listing page can cache unknown ids on demand");
  assert(seo.includes('cache: "force-cache"'), "listing reads opt into the data cache");
  assert(seo.includes("PUBLIC_LISTING_PAGE_REVALIDATE_SECONDS = 60"), "listing read window matches the page");
  assert(!page.includes('dynamic = "force-dynamic"'), "listing page is no longer force-dynamic");
  assert(page.includes("<ListingTrafficBeacon />"), "client beacon stays mounted");
  assert(page.includes("LISTING_PAGE_CACHE"), "listing reads opt into the revalidate window");
  assert(seo.includes('cache: "no-store"'), "other listing reads stay uncached");
  assert(seo.includes("next: { revalidate }"), "listing detail reads can revalidate");
  assert(revalidateRoute.includes('revalidatePath("/", "layout")'), "manual revalidate still flushes the layout");
  assert(!middleware.includes("utm_source"), "middleware does not special-case utm");
  assert(!middleware.includes('"/r/'), "middleware does not retarget short links");
  assert(middleware.includes("scheduleListingServerVisit"), "visit write is scheduled from middleware");
  assert(/ENABLE ROW LEVEL SECURITY/i.test(migration), "migration enables rls");
  assert(/FORCE ROW LEVEL SECURITY/i.test(migration), "migration forces rls");
  assert(/REVOKE ALL ON TABLE public\.listing_server_visits FROM anon/i.test(migration), "anon revoked");
  assert(/GRANT SELECT, INSERT ON TABLE public\.listing_server_visits TO service_role/i.test(migration), "service role insert");
  assert(!/CREATE POLICY/i.test(migration), "no public policy");
  assert(/security_invoker\s*=\s*true/i.test(migration), "daily view is security invoker");
  assert(migration.includes("listing_server_visit_yt_publish_minute"), "publish-minute function exists");
  assert(!/\bip\b/i.test(migration.split("COMMENT")[0] ?? migration) || !migration.includes("ip text"), "no ip column");
  assert(!migration.includes("user_agent"), "no user agent column");
  assert(!migration.includes("email text"), "no email column");
  assert(banner.includes("acceptAll") && banner.includes("rejectOptional") && banner.includes("openPreferences"), "consent actions stay");
  assert(banner.includes("bannerButtonClass"), "accept and reject share one button style");
  assert(banner.includes("md:p-5"), "desktop banner padding stays");
  assert(banner.includes("line-clamp-2") && banner.includes("grid-cols-3"), "mobile banner is a compact row");
  assert(banner.includes('type="checkbox"'), "granular toggles stay");

  console.log("OK server-listing-visits");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
