/**
 * Anonymous listing UTM visits. CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mergeOfferUtm } from "../lib/offerAttribution";
import {
  LISTING_TRAFFIC_DIRECT_SOURCE,
  LISTING_TRAFFIC_PRODUCTION_SUPABASE_HOST,
  externalListingReferrerHost,
  hasListingUtm,
  listingTrafficUtmSourceForWrite,
  listingTrafficWriteAllowed,
  normalizeListingTrafficSource,
  parseListingTrafficBody,
  recordListingTrafficEvent,
  sanitizeListingReferrer,
  sanitizeListingUtmValue,
  takeListingTrafficRateLimit,
  toListingTrafficInsert,
  type ListingTrafficInsert,
  type ListingTrafficStore,
} from "../lib/listingTraffic";
import { handleListingTrafficPost } from "../lib/listingTrafficHandle";
import {
  reportListingPageview,
  reportListingTrafficClick,
  reportListingTrafficLead,
} from "../lib/listingTrafficClient";
import {
  VISIT_SESSION_STORAGE_KEY,
  VISIT_UTM_STORAGE_KEY,
  readVisitUtmFromStore,
  rememberVisitUtm,
} from "../lib/listingTrafficSession";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const SESSION = "11111111-1111-4111-8111-111111111111";
const SHORTS = {
  event_type: "pageview",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  utm_source: "youtube",
  utm_medium: "social",
  utm_campaign: "shorts",
  utm_content: "voyah_dreamer_price",
  referrer: "https://www.youtube.com/watch?v=abc&email=person@example.com",
  email: "person@example.com",
  phone: "+40722111222",
  ip: "203.0.113.10",
};

const parsed = parseListingTrafficBody(SHORTS);
assert(parsed.ok, "shorts landing parses");
if (!parsed.ok) fail("unreachable");
assert(parsed.event.listingId === "voyah-dreamer", "listing slug comes from the path");
assert(parsed.event.utm.utm_source === "youtube", "utm_source kept");
assert(parsed.event.utm.utm_content === "voyah_dreamer_price", "utm_content kept");
assert(
  parsed.event.referrer === "https://www.youtube.com/watch",
  "referrer drops query and hash",
);
const insert = toListingTrafficInsert(parsed.event);
assert(insert.utm_source === "yt", "write normalizes youtube to yt");
assert(parsed.event.utm.utm_source === "youtube", "parse keeps the original utm token");
assert(insert.utm_medium === "social" && insert.utm_campaign === "shorts", "other utm fields stay");
const insertKeys = Object.keys(insert).sort();
assert(!insertKeys.includes("email"), "insert has no email");
assert(!insertKeys.includes("phone"), "insert has no phone");
assert(!insertKeys.includes("ip"), "insert has no ip");
assert(!JSON.stringify(insert).includes("person@example.com"), "referrer query email is dropped");
assert(!JSON.stringify(insert).includes("203.0.113.10"), "ip is not copied into the row");

const emailUtm = parseListingTrafficBody({
  event_type: "pageview",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  utm_source: "not an email @x",
});
assert(emailUtm.ok, "pageview with a rejected utm still parses");
assert(emailUtm.ok && !emailUtm.event.utm.utm_source, "utm with @ is dropped");
assert(
  emailUtm.ok &&
    toListingTrafficInsert(emailUtm.event).utm_source === "(direct)" &&
    !JSON.stringify(toListingTrafficInsert(emailUtm.event)).includes("@"),
  "dropped email utm is not stored",
);
assert(sanitizeListingUtmValue("gclid_abc") === undefined, "click id values are rejected");
const barePageview = parseListingTrafficBody({
  event_type: "pageview",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
});
assert(barePageview.ok, "pageview without utm parses");
if (!barePageview.ok) fail("unreachable");
assert(barePageview.event.referrer === null, "missing referrer stays null");
assert(!hasListingUtm(barePageview.event.utm), "bare pageview has no utm");
assert(
  listingTrafficUtmSourceForWrite(barePageview.event) === LISTING_TRAFFIC_DIRECT_SOURCE,
  "missing referrer source is (direct)",
);
assert(
  toListingTrafficInsert(barePageview.event).utm_source === "(direct)",
  "write stores (direct) when nothing else is known",
);

const googleReferrer =
  "https://www.google.com/search?q=voyah+dreamer&email=person@example.com";
const organic = parseListingTrafficBody({
  event_type: "pageview",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  referrer: googleReferrer,
});
assert(organic.ok, "external referrer pageview parses");
if (!organic.ok) fail("unreachable");
assert(externalListingReferrerHost(googleReferrer) === "google.com", "external host drops www");
assert(
  organic.event.referrer === "https://www.google.com/search",
  "stored referrer drops the query",
);
const organicInsert = toListingTrafficInsert(organic.event);
assert(organicInsert.utm_source === "google.com", "external referrer becomes the host only");
assert(!organicInsert.utm_source?.includes("/"), "derived source has no path");
assert(!organicInsert.utm_source?.includes("?"), "derived source has no query");
assert(!JSON.stringify(organicInsert).includes("person@example.com"), "derived source drops the query email");
assert(!JSON.stringify(organicInsert).includes("q=voyah"), "derived source drops the search query");

const chatgpt = parseListingTrafficBody({
  event_type: "pageview",
  session_id: SESSION,
  path: "/en/anunt/voyah-dreamer",
  referrer: "https://chatgpt.com/c/private-thread?q=secret",
});
assert(
  chatgpt.ok && toListingTrafficInsert(chatgpt.event).utm_source === "chatgpt.com",
  "chatgpt referrer is the host only",
);
assert(
  chatgpt.ok && !toListingTrafficInsert(chatgpt.event).utm_source?.includes("private-thread"),
  "chatgpt path is not stored as the source",
);
assert(
  chatgpt.ok && !toListingTrafficInsert(chatgpt.event).utm_source?.includes("secret"),
  "chatgpt query is not stored as the source",
);

for (const referrer of [
  "https://www.quickexit.ro/ro/anunt/other?utm_source=yt",
  "https://quickexit.ro/",
  "https://staging.quickexit.ro/ro/anunt/voyah-dreamer",
]) {
  const internal = parseListingTrafficBody({
    event_type: "pageview",
    session_id: SESSION,
    path: "/ro/anunt/voyah-dreamer",
    referrer,
  });
  assert(internal.ok, `internal referrer parses: ${referrer}`);
  if (!internal.ok) fail("unreachable");
  assert(externalListingReferrerHost(referrer) === null, `internal host is not a source: ${referrer}`);
  assert(
    toListingTrafficInsert(internal.event).utm_source === "(direct)",
    `internal referrer is (direct): ${referrer}`,
  );
  assert(
    !String(toListingTrafficInsert(internal.event).utm_source).includes("/"),
    "internal source has no path",
  );
}

const credentialReferrer = parseListingTrafficBody({
  event_type: "pageview",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  referrer: "https://user:secret@example.com/path",
});
assert(
  credentialReferrer.ok &&
    credentialReferrer.event.referrer === null &&
    toListingTrafficInsert(credentialReferrer.event).utm_source === "(direct)",
  "referrer credentials are not turned into a source",
);

const partialUtm = parseListingTrafficBody({
  event_type: "pageview",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  utm_medium: "social",
  referrer: "https://www.google.com/search?q=voyah",
});
assert(
  partialUtm.ok && toListingTrafficInsert(partialUtm.event).utm_source === null,
  "a pageview that already has utm does not take the referrer host",
);

assert(normalizeListingTrafficSource("YouTube") === "yt", "YouTube normalizes to yt");
assert(normalizeListingTrafficSource("INSTAGRAM") === "ig", "INSTAGRAM normalizes to ig");
assert(normalizeListingTrafficSource("facebook") === "fb", "facebook normalizes to fb");
assert(normalizeListingTrafficSource("youtube.com") === "youtube.com", "a host is not a campaign alias");
assert(normalizeListingTrafficSource("yt") === "yt", "yt stays yt");

for (const [raw, expected] of [
  ["YouTube", "yt"],
  ["instagram", "ig"],
  ["Facebook", "fb"],
] as const) {
  const tagged = parseListingTrafficBody({
    event_type: "pageview",
    session_id: SESSION,
    path: "/ro/anunt/voyah-dreamer",
    utm_source: raw,
    utm_medium: "social",
    referrer: "https://www.google.com/search?q=voyah",
  });
  assert(tagged.ok && tagged.event.utm.utm_source === raw, `parse keeps ${raw}`);
  assert(
    tagged.ok && toListingTrafficInsert(tagged.event).utm_source === expected,
    `write normalizes ${raw} to ${expected}`,
  );
  assert(
    tagged.ok && toListingTrafficInsert(tagged.event).utm_medium === "social",
    `normalization leaves utm_medium for ${raw}`,
  );
}

const phoneBare = parseListingTrafficBody({
  event_type: "phone_click",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  referrer: "https://www.google.com/search?q=voyah",
});
assert(
  phoneBare.ok && toListingTrafficInsert(phoneBare.event).utm_source === null,
  "phone_click without utm does not become (direct)",
);
const phoneTagged = parseListingTrafficBody({
  event_type: "phone_click",
  session_id: SESSION,
  path: "/ro/anunt/voyah-dreamer",
  utm_source: "YouTube",
});
assert(
  phoneTagged.ok && toListingTrafficInsert(phoneTagged.event).utm_source === "yt",
  "phone_click normalizes utm_source at write",
);
assert(!parseListingTrafficBody({ ...SHORTS, path: "/ro/pune-anunt" }).ok, "non-listing path is rejected");
const pathWithQuery = parseListingTrafficBody({
  ...SHORTS,
  path: "/ro/anunt/voyah-dreamer?email=a@b.com",
});
assert(
  pathWithQuery.ok && pathWithQuery.event.path === "/ro/anunt/voyah-dreamer",
  "query string is stripped from the path",
);
assert(
  pathWithQuery.ok && !JSON.stringify(pathWithQuery.event).includes("a@b.com"),
  "path query email is not stored",
);
assert(sanitizeListingReferrer("javascript:alert(1)") === null, "non-http referrer dropped");
assert(
  sanitizeListingReferrer("https://user:secret@example.com/path") === null,
  "referrer credentials are dropped",
);

const oversized = parseListingTrafficBody({
  ...SHORTS,
  utm_campaign: `${"z".repeat(200)}`,
});
assert(oversized.ok && oversized.event.utm.utm_campaign?.length === 120, "utm campaign is length-capped");

const lead = parseListingTrafficBody({
  event_type: "lead",
  conversion: "offer",
  session_id: SESSION,
  path: "/en/anunt/voyah-dreamer",
  utm_source: "tiktok",
  utm_content: "esc_details",
});
assert(lead.ok && lead.event.conversion === "offer", "lead conversion parses");
assert(!parseListingTrafficBody({ ...SHORTS, event_type: "lead" }).ok, "lead requires a conversion");
assert(!parseListingTrafficBody({ ...SHORTS, conversion: "offer" }).ok, "pageview cannot carry a conversion");

for (const eventType of ["offer_click", "whatsapp_click", "phone_click"] as const) {
  const click = parseListingTrafficBody({
    event_type: eventType,
    conversion: null,
    session_id: SESSION,
    path: "/ro/anunt/voyah-dreamer",
  });
  assert(click.ok && click.event.eventType === eventType, `${eventType} parses without utm`);
  assert(click.ok && click.event.conversion === null, `${eventType} conversion stays null`);
  assert(click.ok && !hasListingUtm(click.event.utm), `${eventType} allows an empty utm`);
  assert(click.ok && click.event.referrer === null, `${eventType} drops referrer`);
  assert(
    !parseListingTrafficBody({
      event_type: eventType,
      conversion: "offer",
      session_id: SESSION,
      path: "/ro/anunt/voyah-dreamer",
      utm_source: "youtube",
    }).ok,
    `${eventType} rejects a conversion`,
  );
}
assert(
  !parseListingTrafficBody({ ...SHORTS, event_type: "click" }).ok,
  "unknown event type is rejected",
);
assert(
  !parseListingTrafficBody({ ...SHORTS, event_type: "phone" }).ok,
  "phone shorthand is rejected",
);
const clickWithUtm = parseListingTrafficBody({
  event_type: "offer_click",
  session_id: SESSION,
  path: "/en/anunt/voyah-dreamer",
  utm_source: "youtube",
  utm_content: "voyah_dreamer_price",
  referrer: "https://wa.me/40722111222",
  href: "tel:+40722111222",
});
assert(
  clickWithUtm.ok &&
    clickWithUtm.event.utm.utm_source === "youtube" &&
    clickWithUtm.event.utm.utm_content === "voyah_dreamer_price" &&
    clickWithUtm.event.referrer === null,
  "click keeps utm and drops referrer and href",
);
assert(
  clickWithUtm.ok && !JSON.stringify(toListingTrafficInsert(clickWithUtm.event)).includes("40722111222"),
  "click insert has no phone or wa.me number",
);
assert(
  clickWithUtm.ok && !JSON.stringify(toListingTrafficInsert(clickWithUtm.event)).includes("href"),
  "click insert has no href field",
);

const productionUrl = `https://${LISTING_TRAFFIC_PRODUCTION_SUPABASE_HOST}`;
assert(
  listingTrafficWriteAllowed({ vercelEnv: "production", supabaseUrl: productionUrl }),
  "production runtime may write the production project",
);
assert(
  !listingTrafficWriteAllowed({ vercelEnv: "preview", supabaseUrl: productionUrl }),
  "preview must not write the production project",
);
assert(
  !listingTrafficWriteAllowed({ vercelEnv: undefined, supabaseUrl: productionUrl }),
  "local/unknown runtime must not write the production project",
);
assert(
  listingTrafficWriteAllowed({
    vercelEnv: "preview",
    supabaseUrl: "https://nlnzlswjjplofpkhoxtr.supabase.co",
  }),
  "preview may write a non-production supabase host",
);
assert(
  !listingTrafficWriteAllowed({ vercelEnv: "preview", supabaseUrl: "https://example.com" }),
  "unrelated hosts are not writable",
);

function memoryStore(rows: ListingTrafficInsert[]): ListingTrafficStore {
  return {
    async findRecent(filter) {
      const since = Date.parse(filter.sinceIso);
      const found = rows.some((row) => {
        return (
          row.session_id === filter.sessionId &&
          row.path === filter.path &&
          row.event_type === filter.eventType &&
          row.conversion === filter.conversion &&
          since <= Date.now()
        );
      });
      return { found, error: false };
    },
    async insert(row) {
      rows.push(row);
      return { error: false };
    },
  };
}

async function main() {
const rows: ListingTrafficInsert[] = [];
const store = memoryStore(rows);
const first = await recordListingTrafficEvent(store, parsed.event, new Date());
const second = await recordListingTrafficEvent(store, parsed.event, new Date());
assert(first === "inserted", "first pageview inserts");
assert(second === "duplicate", "same session and path inside the window does not insert again");
assert(rows.length === 1, "duplicate pageview is not stored");
if (!lead.ok) fail("lead parse");
const leadResult = await recordListingTrafficEvent(store, lead.event, new Date());
assert(leadResult === "inserted", "a lead on the same session is a separate event");
assert(rows.length === 2, "pageview and lead both remain");

const limited = new Map<string, { count: number; resetAt: number }>();
let allowed = 0;
for (let i = 0; i < 40; i += 1) {
  if (takeListingTrafficRateLimit(limited, "hashed-ip", 1_000)) allowed += 1;
}
assert(allowed === 30, "rate limit stops a burst without storing the raw ip");

let opened = false;
const preview = await handleListingTrafficPost({
  sameOrigin: true,
  rateAllowed: true,
  bodyText: JSON.stringify(SHORTS),
  vercelEnv: "preview",
  supabaseUrl: productionUrl,
  openStore: () => {
    opened = true;
    return store;
  },
});
assert(preview.status === 204 && preview.outcome === "ignored", "preview handler does not store");
assert(!opened, "preview handler does not open the supabase client");

const broken: ListingTrafficStore = {
  async findRecent() {
    return { found: false, error: true };
  },
  async insert() {
    throw new Error("db down");
  },
};
const failed = await handleListingTrafficPost({
  sameOrigin: true,
  rateAllowed: true,
  bodyText: JSON.stringify({ ...SHORTS, session_id: "22222222-2222-4222-8222-222222222222" }),
  vercelEnv: "production",
  supabaseUrl: productionUrl,
  openStore: () => broken,
});
assert(failed.status === 204 && failed.outcome === "failed", "insert failure stays a 204 outcome");

const sessionStorage = memoryStorage();
const fetches: { url: string; body: Record<string, unknown> }[] = [];
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    sessionStorage,
    location: {
      pathname: "/ro/anunt/voyah-dreamer",
      search: "?utm_source=youtube&utm_medium=social&utm_campaign=shorts&utm_content=voyah_dreamer_price&email=person@example.com",
    },
  },
});
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { referrer: "https://www.youtube.com/shorts/abc?email=person@example.com" },
});
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  fetches.push({
    url: String(input),
    body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
  });
  return new Response(null, { status: 204 });
}) as typeof fetch;

reportListingPageview();
reportListingPageview();
assert(fetches.length === 1, "client sends one pageview per session and path");
assert(fetches[0]?.url === "/api/traffic/listing-visit", "client posts to the traffic route");
assert(!("email" in (fetches[0]?.body ?? {})), "client body has no email field");
assert(fetches[0]?.body.utm_content === "voyah_dreamer_price", "client sends utm_content");
assert(
  fetches[0]?.body.referrer === "https://www.youtube.com/shorts/abc?email=person@example.com",
  "client forwards the raw referrer for the server to strip",
);
const serverView = parseListingTrafficBody(fetches[0]?.body);
assert(
  serverView.ok && serverView.event.referrer === "https://www.youtube.com/shorts/abc",
  "server strips the referrer query before storage",
);
const storedUtm = readVisitUtmFromStore(sessionStorage);
assert(storedUtm.utm_source === "youtube", "session stores utm_source");
assert(storedUtm.utm_content === "voyah_dreamer_price", "session stores utm_content");
assert(sessionStorage.getItem(VISIT_SESSION_STORAGE_KEY), "session id is stored");
rememberVisitUtm(sessionStorage, { utm_source: "instagram", utm_medium: "social" });
assert(readVisitUtmFromStore(sessionStorage).utm_source === "youtube", "first-touch utm_source stays");

(globalThis.window as { location: { pathname: string; search: string } }).location = {
  pathname: "/ro/anunt/voyah-dreamer",
  search: "",
};
reportListingTrafficLead("offer");
assert(fetches.length === 2, "later offer lead is sent");
assert(fetches[1]?.body.event_type === "lead", "lead event type");
assert(fetches[1]?.body.conversion === "offer", "offer conversion");
assert(fetches[1]?.body.utm_source === "youtube", "lead carries the session utm");
assert(fetches[1]?.body.session_id === fetches[0]?.body.session_id, "lead reuses the session id");
assert(!JSON.stringify(fetches[1]?.body).includes("@"), "lead payload has no email");

const merged = mergeOfferUtm(
  mergeOfferUtm({}, storedUtm),
  { utm_source: "google", utm_term: "old" },
);
assert(merged.utm_source === "youtube", "session utm wins over older consent storage");
assert(merged.utm_term === "old", "consent storage fills only missing keys");
assert(hasListingUtm(storedUtm), "stored visit utm is usable");

(globalThis.window as { location: { search: string } }).location.search = "";
fetches.length = 0;
sessionStorage.clear();
reportListingPageview();
reportListingPageview();
assert(fetches.length === 1, "listing without utm still sends one pageview");
assert(fetches[0]?.body.utm_source === null, "client leaves utm_source empty when the url has none");
assert(fetches[0]?.body.utm_medium === null, "client leaves utm_medium empty when the url has none");
assert(
  fetches[0]?.body.referrer === "https://www.youtube.com/shorts/abc?email=person@example.com",
  "client still forwards the raw referrer",
);
const directView = parseListingTrafficBody(fetches[0]?.body);
assert(directView.ok, "server accepts a pageview without utm");
if (!directView.ok) fail("unreachable");
const directInsert = toListingTrafficInsert(directView.event);
assert(directInsert.utm_source === "youtube.com", "www.youtube.com referrer becomes the host");
assert(!directInsert.utm_source?.includes("shorts"), "derived source has no path");
assert(!JSON.stringify(directInsert).includes("person@example.com"), "derived row has no email");

globalThis.fetch = (async () => {
  throw new Error("offline");
}) as typeof fetch;
(globalThis.window as { location: { pathname: string; search: string } }).location = {
  pathname: "/ro/anunt/other-listing",
  search: "?utm_source=instagram",
};
let threw = false;
try {
  reportListingPageview();
} catch {
  threw = true;
}
assert(!threw, "fetch failure does not throw");

const clickFetches: { url: string; init: RequestInit | undefined; body: Record<string, unknown> }[] = [];
const clickStorage = memoryStorage();
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    sessionStorage: clickStorage,
    location: {
      pathname: "/ro/anunt/voyah-dreamer",
      search: "?phone=%2B40722111222&href=https%3A%2F%2Fwa.me%2F40722111222",
    },
  },
});
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { referrer: "https://wa.me/40722111222" },
});
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  clickFetches.push({
    url: String(input),
    init,
    body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
  });
  return new Response(null, { status: 204 });
}) as typeof fetch;

reportListingTrafficClick("whatsapp_click", "https://wa.me/40722111222");
reportListingTrafficClick("whatsapp_click", "tel:+40722111222");
assert(clickFetches.length === 1, "click dedupes the same session, path and event type");
assert(clickFetches[0]?.url === "/api/traffic/listing-visit", "click posts to the traffic route");
assert(clickFetches[0]?.init?.method === "POST", "click uses POST");
assert(clickFetches[0]?.init?.keepalive === true, "click uses keepalive");
const clickBody = clickFetches[0]?.body ?? {};
const clickKeys = Object.keys(clickBody).sort();
assert(
  clickKeys.join(",") ===
    "conversion,event_type,path,referrer,session_id,utm_campaign,utm_content,utm_medium,utm_source,utm_term",
  "click payload has only traffic fields",
);
assert(clickBody.event_type === "whatsapp_click", "click event type is whatsapp_click");
assert(clickBody.conversion === null, "click conversion is null");
assert(clickBody.utm_source === null, "click without utm sends null utm_source");
assert(clickBody.referrer === null, "click does not send the document referrer");
assert(clickBody.path === "/ro/anunt/voyah-dreamer", "wa.me argument is not used as the path");
const clickJson = JSON.stringify(clickBody);
assert(!clickJson.includes("wa.me"), "click payload has no wa.me href");
assert(!clickJson.includes("tel:"), "click payload has no tel href");
assert(!clickJson.includes("40722111222"), "click payload has no phone number");
assert(!clickJson.includes("href"), "click payload has no href");
const parsedClick = parseListingTrafficBody(clickBody);
assert(
  parsedClick.ok && parsedClick.event.eventType === "whatsapp_click" && parsedClick.event.conversion === null,
  "server accepts the click payload without utm",
);

reportListingTrafficClick("phone_click");
reportListingTrafficClick("offer_click");
assert(clickFetches.length === 3, "other click types on the same path are separate events");
assert(clickFetches[1]?.body.event_type === "phone_click", "phone click event type");
assert(clickFetches[2]?.body.event_type === "offer_click", "offer click event type");
assert(
  clickFetches[1]?.body.session_id === clickBody.session_id &&
    clickFetches[2]?.body.session_id === clickBody.session_id,
  "clicks reuse the session id",
);

(globalThis.window as { location: { pathname: string; search: string } }).location = {
  pathname: "/en/anunt/other-listing",
  search: "?utm_source=youtube&utm_content=esc_details",
};
reportListingTrafficClick("whatsapp_click");
assert(clickFetches.length === 4, "a different listing path is not deduped");
assert(clickFetches[3]?.body.path === "/en/anunt/other-listing", "click path follows the listing url");
assert(clickFetches[3]?.body.utm_source === "youtube", "click sends url utm when present");
assert(clickFetches[3]?.body.utm_content === "esc_details", "click sends utm_content when present");
assert(clickFetches[3]?.body.session_id === clickBody.session_id, "utm click keeps the session id");

globalThis.fetch = (() => {
  throw new Error("offline");
}) as typeof fetch;
(globalThis.window as { location: { pathname: string; search: string } }).location = {
  pathname: "/ro/anunt/click-offline",
  search: "",
};
let clickThrew = false;
try {
  reportListingTrafficClick("phone_click", "tel:+40722111222");
} catch {
  clickThrew = true;
}
assert(!clickThrew, "click fetch failure does not throw");

const beaconBlobs: Blob[] = [];
const phoneFetches: Record<string, unknown>[] = [];
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    sendBeacon(url: string, data: Blob) {
      assert(url === "/api/traffic/listing-visit", "phone beacon posts to the traffic route");
      beaconBlobs.push(data);
      return true;
    },
  },
});
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    sessionStorage: memoryStorage(),
    location: {
      pathname: "/ro/anunt/phone-listing",
      search: "?href=tel%3A%2B40722111222",
    },
  },
});
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { referrer: "https://www.quickexit.ro/ro" },
});
globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
  phoneFetches.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
  return new Response(null, { status: 204 });
}) as typeof fetch;

reportListingTrafficClick("phone_click", "tel:+40722111222");
reportListingTrafficClick("phone_click", "tel:+40722111222");
assert(phoneFetches.length === 0, "a queued phone beacon does not also fetch");
assert(beaconBlobs.length === 1, "phone click queues one beacon");
const beaconBody = JSON.parse(await beaconBlobs[0]!.text()) as Record<string, unknown>;
assert(beaconBody.event_type === "phone_click", "beacon event type is phone_click");
assert(beaconBody.conversion === null, "beacon conversion is null");
assert(beaconBody.path === "/ro/anunt/phone-listing", "tel argument is not the path");
assert(beaconBody.referrer === null, "phone click does not send the referrer");
const beaconJson = JSON.stringify(beaconBody);
assert(!beaconJson.includes("tel:"), "phone beacon has no tel href");
assert(!beaconJson.includes("40722111222"), "phone beacon has no phone number");
assert(!beaconJson.includes("href"), "phone beacon has no href");
const beaconParsed = parseListingTrafficBody(beaconBody);
assert(
  beaconParsed.ok && beaconParsed.event.eventType === "phone_click",
  "server accepts the phone beacon",
);
assert(
  beaconParsed.ok && toListingTrafficInsert(beaconParsed.event).utm_source === null,
  "phone beacon without utm stays null at write",
);

reportListingTrafficClick("whatsapp_click");
assert(phoneFetches.length === 1, "whatsapp click still uses fetch while a beacon is available");
assert(phoneFetches[0]?.event_type === "whatsapp_click", "fetch click is whatsapp_click");

(globalThis.navigator as { sendBeacon: () => boolean }).sendBeacon = () => false;
(globalThis.window as { location: { pathname: string; search: string } }).location = {
  pathname: "/ro/anunt/phone-fallback",
  search: "",
};
reportListingTrafficClick("phone_click", "tel:+40700000000");
assert(phoneFetches.length === 2, "phone click falls back to fetch when the beacon is not queued");
assert(phoneFetches[1]?.event_type === "phone_click", "fallback event type is phone_click");
assert(!JSON.stringify(phoneFetches[1]).includes("40700000000"), "fallback payload has no phone number");
delete (globalThis as { navigator?: unknown }).navigator;

const page = readFileSync(resolve("app/[locale]/anunt/[id]/page.tsx"), "utf8");
const beacon = readFileSync(resolve("app/components/ListingTrafficBeacon.tsx"), "utf8");
const route = readFileSync(resolve("app/api/traffic/listing-visit/route.ts"), "utf8");
const offer = readFileSync(resolve("lib/offerAttribution.ts"), "utf8");
const layout = readFileSync(resolve("app/[locale]/layout.tsx"), "utf8");
const migration = readFileSync(
  resolve("supabase/migrations/20261111170000_listing_traffic_events.sql"),
  "utf8",
);
assert(page.includes("<ListingTrafficBeacon />"), "listing page mounts the beacon");
assert(beacon.includes("reportListingPageview()"), "beacon reports a pageview");
assert(beacon.includes("return null"), "beacon renders nothing");
assert(route.includes("handleListingTrafficPost"), "route uses the guarded handler");
assert(route.includes("status: 204"), "route answers 204");
assert(!route.includes("lead_events"), "route does not write lead_events");
assert(offer.includes("readVisitSessionUtm()"), "offer attribution reads session utm");
assert(layout.includes("<VercelWebAnalytics />"), "vercel web analytics stays mounted");
assert(/ENABLE ROW LEVEL SECURITY/i.test(migration), "migration enables rls");
assert(/FORCE ROW LEVEL SECURITY/i.test(migration), "migration forces rls");
assert(/REVOKE ALL ON TABLE public\.listing_traffic_events FROM anon/i.test(migration), "anon revoked");
assert(/REVOKE ALL ON TABLE public\.listing_traffic_events FROM authenticated/i.test(migration), "authenticated revoked");
assert(/GRANT SELECT, INSERT ON TABLE public\.listing_traffic_events TO service_role/i.test(migration), "service role insert");
assert(!/CREATE POLICY/i.test(migration), "no public policy");
assert(!/GRANT [^;]* TO anon/i.test(migration), "no anon grant");
assert(!/lead_events/i.test(migration), "migration does not alter lead_events");
assert(migration.includes(VISIT_UTM_STORAGE_KEY) === false, "migration has no client storage key");

const clickMigration = readFileSync(
  resolve("supabase/migrations/20261129120000_listing_click_events.sql"),
  "utf8",
);
const dailyReport = readFileSync(resolve("docs/qe-click-tracking-daily-report.sql"), "utf8");
assert(/BEGIN;/.test(clickMigration) && /COMMIT;/.test(clickMigration), "click migration is transactional");
assert(
  clickMigration.includes("DROP CONSTRAINT IF EXISTS listing_traffic_events_event_type_check"),
  "click migration replaces the event type check",
);
assert(
  clickMigration.includes("DROP CONSTRAINT IF EXISTS listing_traffic_events_conversion_check"),
  "click migration replaces the conversion check",
);
assert(
  clickMigration.includes("'pageview', 'lead', 'offer_click', 'whatsapp_click', 'phone_click'"),
  "click migration allows the three click types",
);
assert(
  clickMigration.includes("event_type IN ('offer_click', 'whatsapp_click', 'phone_click')"),
  "click types require a null conversion",
);
assert(
  clickMigration.includes("Append-only anonymous listing visits, CTA clicks and conversions. No IP and no PII."),
  "table comment covers clicks",
);
assert(/security_invoker\s*=\s*true/i.test(clickMigration), "daily view is security invoker");
assert(clickMigration.includes("CREATE OR REPLACE VIEW public.listing_click_daily"), "daily view is replaceable");
assert(/REVOKE ALL ON TABLE public\.listing_click_daily FROM PUBLIC/i.test(clickMigration), "view revoked from public");
assert(/REVOKE ALL ON TABLE public\.listing_click_daily FROM anon/i.test(clickMigration), "view revoked from anon");
assert(
  /REVOKE ALL ON TABLE public\.listing_click_daily FROM authenticated/i.test(clickMigration),
  "view revoked from authenticated",
);
assert(/GRANT SELECT ON TABLE public\.listing_click_daily TO service_role/i.test(clickMigration), "view select for service role");
assert(!/CREATE POLICY/i.test(clickMigration), "click migration adds no policy");
assert(!/GRANT [^;]* TO anon/i.test(clickMigration), "click migration does not grant anon");
assert(!/\b(UPDATE|DELETE|INSERT)\b/i.test(clickMigration), "click migration does not change rows");
assert(clickMigration.includes("Europe/Bucharest"), "daily view uses Bucharest days");
assert(clickMigration.includes("'(none)'"), "daily view buckets missing utm as (none)");
assert(clickMigration.includes("ctr_vs_pageview"), "daily view has ctr");
assert(/^\s*SELECT\b/m.test(dailyReport), "daily report is a select");
assert(!/^\s*(ALTER|INSERT|UPDATE|DELETE|DROP|CREATE|GRANT|REVOKE)\b/im.test(dailyReport), "daily report has no ddl");
assert(dailyReport.includes("Europe/Bucharest") && dailyReport.includes("'(none)'"), "daily report matches the view grain");
assert(dailyReport.includes("ctr_vs_pageview"), "daily report includes ctr");

const listing = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
const sticky = readFileSync(resolve("app/[locale]/anunt/[id]/StickyContactBar.tsx"), "utf8");
const premium = readFileSync(resolve("app/[locale]/anunt/[id]/PremiumSellerCard.tsx"), "utf8");
const openOffer = listing.slice(listing.indexOf("const openOfferModal"), listing.indexOf("const offerDeepLinkOnceRef"));
assert(openOffer.includes('if (interactionSource !== "deep_link")'), "deep link is not an offer click");
assert(openOffer.includes('reportListingTrafficClick("offer_click")'), "opening the offer modal records offer_click");
assert(
  (listing.match(/reportListingTrafficClick\("offer_click"\)/g) ?? []).length === 1,
  "offer_click is recorded once, at the modal open",
);
const deepLinkEffect = listing.slice(listing.indexOf("const offerDeepLinkOnceRef"), listing.indexOf("const insertOfferRow"));
assert(deepLinkEffect.includes('openOfferModal("deep_link")'), "deep link still opens the modal");
assert(!deepLinkEffect.includes("reportListingTrafficClick"), "deep link effect does not record a click");
const stickyHandler = listing.slice(listing.indexOf("const onMobileMakeOffer"), listing.indexOf("const renderTitle"));
assert(stickyHandler.includes("openOfferModal();"), "sticky classic offer still opens the modal");
assert(!stickyHandler.includes("reportListingTrafficClick"), "inquiry sticky path does not record offer_click directly");
assert(sticky.includes('reportListingTrafficClick("whatsapp_click")'), "sticky WhatsApp records whatsapp_click");
assert(sticky.includes("href={whatsappHref}"), "sticky WhatsApp href is unchanged");
assert(sticky.includes('target="_blank"'), "sticky WhatsApp target is unchanged");
assert(!sticky.includes("phone_click"), "sticky bar has no phone click");
assert(!sticky.includes("tel:"), "sticky bar has no tel link");
assert(premium.includes('reportListingTrafficClick("whatsapp_click")'), "premium WhatsApp records whatsapp_click");
assert(premium.includes('reportListingTrafficClick("phone_click")'), "premium phone records phone_click");
assert(premium.includes("href={config.whatsappUrl}"), "premium WhatsApp href is unchanged");
assert(premium.includes("href={config.phoneHref}"), "premium phone href is unchanged");
const premiumPhone = premium.slice(premium.indexOf("const trackPhone"), premium.indexOf("const trackWhatsApp"));
const premiumWhatsApp = premium.slice(premium.indexOf("const trackWhatsApp"), premium.indexOf("const trackTikTok"));
assert(!premiumPhone.includes("phoneHref") && !premiumPhone.includes("href"), "phone handler does not read the href");
assert(!premiumWhatsApp.includes("whatsappUrl") && !premiumWhatsApp.includes("href"), "whatsapp handler does not read the href");
assert((sticky.match(/reportListingTrafficClick\("whatsapp_click"\)/g) ?? []).length === 1, "sticky has one whatsapp click");
assert((premium.match(/reportListingTrafficClick\("whatsapp_click"\)/g) ?? []).length === 1, "premium has one whatsapp click");
assert((premium.match(/reportListingTrafficClick\("phone_click"\)/g) ?? []).length === 1, "premium has one phone click");
assert(!listing.includes("tel:"), "AnuntClient has no tel link of its own");
assert(!listing.includes("phone_click"), "AnuntClient does not record phone_click; the premium card does");
assert(listing.includes("<PremiumSellerCard"), "AnuntClient mounts the card that records phone_click");
const clientSource = readFileSync(resolve("lib/listingTrafficClient.ts"), "utf8");
assert(clientSource.includes('type === "phone_click" ? "unload"'), "only phone_click uses the unload transport");
assert(!clientSource.includes(".from("), "client does not query or update stored rows");

console.log("OK listing-traffic");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
