/**
 * WhatsApp viewing CTA. CI-safe: no network, no database, no message sent.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isImportedRealEstatePartnerListing, redactPublicText } from "../lib/publicListingPayload";
import { configuredWhatsAppPhone } from "../lib/listingWhatsApp";
import {
  VIEWING_REF_ALPHABET,
  VIEWING_REF_RE,
  buildViewingWhatsAppHref,
  buildViewingWhatsAppMessage,
  generateViewingRefCode,
  isViewingRefCode,
  viewingMessageTitle,
} from "../lib/viewingWhatsApp";
import {
  prepareViewingWhatsApp,
  type ViewingClickInsert,
  type ViewingInquiryInsert,
} from "../lib/viewingWhatsAppHandle";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const LISTING_ID = "53d4f2a4-cb4f-46a1-b714-df63a6d541d2";
const SESSION = "11111111-1111-4111-8111-111111111111";
const PATH = `/ro/anunt/${LISTING_ID}`;
const TITLE = "Apartament 2 camere, Barbu Vacarescu";

const RO = `Bună! Aș vrea să programez o vizionare pe QuickExit.

Anunț: ${TITLE}
ID: ${LISTING_ID}
Ref: QE-7H3KMP

Interval preferat (azi / mâine / săptămâna asta):
`;

const EN = `Hi! I'd like to schedule a viewing on QuickExit.

Listing: ${TITLE}
ID: ${LISTING_ID}
Ref: QE-7H3KMP

Preferred time (today / tomorrow / this week):
`;

const roMessage = buildViewingWhatsAppMessage({
  locale: "ro",
  title: TITLE,
  listingId: LISTING_ID,
  ref: "QE-7H3KMP",
});
const enMessage = buildViewingWhatsAppMessage({
  locale: "en",
  title: TITLE,
  listingId: LISTING_ID,
  ref: "QE-7H3KMP",
});
assert(roMessage === RO, "RO prefilled text is exact");
assert(enMessage === EN, "EN prefilled text is exact");
assert(roMessage.endsWith(":\n"), "RO last line stays empty");
assert(enMessage.endsWith(":\n"), "EN last line stays empty");
assert(!roMessage.includes("utm"), "RO message has no utm");
assert(!enMessage.includes("utm"), "EN message has no utm");
assert(!/angluxury|ang luxury|\bang\b/i.test(roMessage + enMessage), "message has no partner name");

for (const sample of [roMessage, enMessage]) {
  assert(!sample.includes("utm_source"), "message has no utm_source");
  assert(!sample.includes("utm_source=whatsapp"), "message does not rewrite the sticky utm");
  assert(!sample.includes("?"), "message has no query string");
}

assert(isViewingRefCode("QE-012345"), "regex accepts a digit including 0");
assert(isViewingRefCode("QE-7H3KMP"), "regex accepts a generated-style code");
assert(VIEWING_REF_RE.test("Ref: QE-7H3KMP"), "word-boundary regex matches the public ref");
for (const bad of ["QE-I12345", "QE-O12345", "QE-L12345", "QE-U12345", "QE-01234", "qe-7H3KMP", "QE-7H3KM", ""]) {
  assert(!isViewingRefCode(bad), `rejected ref ${bad}`);
}

const seen = new Set<string>();
for (let i = 0; i < 400; i += 1) {
  const code = generateViewingRefCode();
  assert(isViewingRefCode(code), "generated ref matches the regex");
  assert(VIEWING_REF_RE.test(code), "generated ref matches the boundary regex");
  const body = code.slice(3);
  assert(body.length === 6, "generated ref has 6 characters");
  for (const char of body) {
    assert(!("0OILU".includes(char)), "generated ref omits 0, O, I, L and U");
    assert(VIEWING_REF_ALPHABET.includes(char), "generated character is from the alphabet");
  }
  seen.add(code);
}
assert(seen.size > 300, "generation is not a constant");

const phone = configuredWhatsAppPhone();
assert(phone, "configured wa.me number is present");
const href = buildViewingWhatsAppHref(roMessage);
assert(href, "href is built");
if (!href || !phone) fail("unreachable");
const parsedHref = new URL(href);
assert(parsedHref.hostname === "wa.me", "href host is wa.me");
assert(parsedHref.pathname === `/${phone}`, "href uses the configured number");
assert(parsedHref.searchParams.get("text") === roMessage, "href text is the exact message");
assert(!href.includes("utm_"), "href has no utm parameter");
assert(!parsedHref.searchParams.get("text")?.includes("utm"), "decoded text has no utm");

const redacted = redactPublicText("Apartament Ang Luxury pe https://angluxury.ro/x?utm_source=whatsapp");
const safeTitle = viewingMessageTitle(typeof redacted === "string" ? redacted : "", "ro");
const safeMessage = buildViewingWhatsAppMessage({
  locale: "ro",
  title: safeTitle,
  listingId: LISTING_ID,
  ref: "QE-7H3KMP",
});
assert(safeTitle === "Anunț QuickExit", "a title that names the partner falls back without it");
assert(!/angluxury|ang luxury|utm_/i.test(safeTitle), "partner name, host and utm are removed from the title");
assert(!/angluxury|ang luxury|utm_/i.test(safeMessage), "public message keeps the partner name out");
assert(!/\bang\b/i.test(safeMessage), "public message has no partner word");

const partner = {
  category: "Imobiliare",
  details: { partner: "Ang Luxury" },
  images: [] as string[],
};
const plainRealEstate = { category: "Imobiliare", details: { surface: "72" }, images: [] as string[] };
const car = { category: "Auto & Moto", details: { partner: "Ang Luxury" }, images: [] as string[] };
assert(isImportedRealEstatePartnerListing(partner), "partner real estate is detected");
assert(!isImportedRealEstatePartnerListing(plainRealEstate), "unmarked real estate is not a partner listing");
assert(!isImportedRealEstatePartnerListing(car), "a car is not a partner listing");

const base = {
  listingId: LISTING_ID,
  locale: "ro" as const,
  sessionId: SESSION,
  path: PATH,
  utm: { utm_source: "yt-clip-99", utm_medium: "social", email: "ada@example.com" },
  attributionFirst: { utm_source: "yt" },
  attributionLast: { utm_source: "yt-clip-99", utm_content: "https://evil.example/a" },
  heardFrom: "yt-clip-99",
  gate: { partner: true, inquirable: true, title: TITLE },
  writeAllowed: true,
};

async function main() {
  const inserts: ViewingInquiryInsert[] = [];
  let clicks: ViewingClickInsert[] = [];
  const created = await prepareViewingWhatsApp({
    ...base,
    findRecentRef: async () => ({ ref: null, unavailable: false }),
    insertInquiry: async (row) => {
      inserts.push(row);
      if (inserts.length === 1) return { ok: false, code: "23505" };
      return { ok: true, ref: row.ref_code };
    },
    hasRecentClick: async () => false,
    insertClick: async (row) => {
      clicks.push(row);
      return { ok: true };
    },
    randomIndex: (() => {
      let n = 0;
      return () => n++;
    })(),
  });
  assert(created.ok, "a collision retries and then succeeds");
  if (!created.ok) fail("unreachable");
  assert(inserts.length === 2, "unique collision inserts a second ref");
  assert(inserts[0]?.ref_code !== inserts[1]?.ref_code, "retry uses a new ref");
  assert(created.ref === inserts[1]?.ref_code, "response ref is the stored ref");
  assert(inserts[1]?.inquiry_kind === "viewing", "kind is viewing");
  assert(inserts[1]?.inquiry_channel === "whatsapp", "channel is whatsapp");
  assert(inserts[1]?.status === "new", "status starts at new");
  assert(inserts[1]?.buyer_phone === null, "whatsapp row has no phone");
  assert(inserts[1]?.buyer_name === null, "whatsapp row has no name");
  assert(inserts[1]?.preferred_slot === null, "whatsapp row has no slot");
  assert(inserts[1]?.buyer_id === null, "whatsapp row is anonymous");
  assert(inserts[1]?.utm?.session_id === SESSION, "session id is stored beside the utm");
  assert(inserts[1]?.utm?.utm_source === "yt-clip-99", "utm source is kept on the row");
  assert(!("email" in (inserts[1]?.utm ?? {})), "email is not stored in utm");
  assert(inserts[1]?.attribution_first?.utm_source === "yt", "attribution_first is stored");
  assert(inserts[1]?.attribution_last?.utm_source === "yt-clip-99", "attribution_last is stored");
  assert(!inserts[1]?.attribution_last?.utm_content, "url attribution is dropped");
  assert(inserts[1]?.heard_from === "yt-clip-99", "heard_from is stored");
  assert(clicks.length === 1, "one viewing click is written");
  assert(clicks[0]?.event_type === "viewing_whatsapp_click", "click event type");
  assert(clicks[0]?.conversion === null, "viewing click has no conversion");
  assert(clicks[0]?.utm_source === "yt-clip-99", "click keeps the session utm");
  assert(clicks[0]?.referrer === null, "click stores no referrer");
  const opened = new URL(created.href);
  const openedText = opened.searchParams.get("text") ?? "";
  assert(openedText.includes(`Ref: ${created.ref}`), "opened message carries the ref");
  assert(!openedText.includes("yt-clip-99"), "utm value is not in the message");
  assert(!openedText.includes("utm"), "opened message has no utm");
  assert(!opened.href.includes("utm_source=whatsapp"), "opened href does not rewrite utm_source");

  let insertCalls = 0;
  const reused = await prepareViewingWhatsApp({
    ...base,
    findRecentRef: async () => ({ ref: "QE-012345", unavailable: false }),
    insertInquiry: async () => {
      insertCalls += 1;
      return { ok: false, code: "23505" };
    },
    hasRecentClick: async () => true,
    insertClick: async () => {
      fail("a recent click is not written again");
    },
  });
  assert(reused.ok && reused.ref === "QE-012345" && reused.reused, "the same ref is reused");
  assert(insertCalls === 0, "reuse does not insert another inquiry");

  const failed = await prepareViewingWhatsApp({
    ...base,
    findRecentRef: async () => ({ ref: null, unavailable: false }),
    insertInquiry: async () => ({ ok: false, code: "23502" }),
    hasRecentClick: async () => false,
    insertClick: async () => {
      fail("a failed inquiry does not write a click");
    },
  });
  assert(!failed.ok && failed.error_code === "persist_failed", "missing column or phone rule fails closed");
  assert(!("href" in failed), "failure does not return a wa.me link");

  const missingColumn = await prepareViewingWhatsApp({
    ...base,
    findRecentRef: async () => ({ ref: null, unavailable: true }),
    insertInquiry: async () => {
      fail("schema lookup failure does not insert");
    },
    hasRecentClick: async () => false,
    insertClick: async () => ({ ok: true }),
  });
  assert(!missingColumn.ok, "unavailable schema does not open WhatsApp");

  let partnerInserts = 0;
  const notPartner = await prepareViewingWhatsApp({
    ...base,
    gate: { partner: false, inquirable: true, title: TITLE },
    findRecentRef: async () => ({ ref: null, unavailable: false }),
    insertInquiry: async () => {
      partnerInserts += 1;
      return { ok: true, ref: "QE-7H3KMP" };
    },
    hasRecentClick: async () => false,
    insertClick: async () => ({ ok: true }),
  });
  assert(!notPartner.ok && notPartner.error_code === "listing_unavailable", "non-partner listing is refused");
  assert(partnerInserts === 0, "non-partner listing does not insert");

  const carGate = await prepareViewingWhatsApp({
    ...base,
    gate: { partner: isImportedRealEstatePartnerListing(car), inquirable: true, title: "BMW X6" },
    findRecentRef: async () => ({ ref: null, unavailable: false }),
    insertInquiry: async () => {
      fail("car listing must not insert");
    },
    hasRecentClick: async () => false,
    insertClick: async () => ({ ok: true }),
  });
  assert(!carGate.ok, "car listing is refused");

  const blockedWrite = await prepareViewingWhatsApp({
    ...base,
    writeAllowed: false,
    findRecentRef: async () => {
      fail("a blocked write does not read inquiries");
    },
    insertInquiry: async () => {
      fail("a blocked write does not insert");
    },
    hasRecentClick: async () => false,
    insertClick: async () => ({ ok: true }),
  });
  assert(!blockedWrite.ok, "production guard refuses the write");

  clicks = [];
  const clickMiss = await prepareViewingWhatsApp({
    ...base,
    findRecentRef: async () => ({ ref: "QE-7H3KMP", unavailable: false }),
    insertInquiry: async () => {
      fail("reuse should not insert");
    },
    hasRecentClick: async () => false,
    insertClick: async () => {
      throw new Error("constraint");
    },
  });
  assert(clickMiss.ok && clickMiss.href.startsWith("https://wa.me/"), "a click miss still returns the ref link");

  const listing = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
  const sticky = readFileSync(resolve("app/[locale]/anunt/[id]/StickyContactBar.tsx"), "utf8");
  const route = readFileSync(resolve("app/api/listings/[id]/viewing-whatsapp/route.ts"), "utf8");
  const lib = readFileSync(resolve("lib/viewingWhatsApp.ts"), "utf8");
  const migration = readFileSync(
    resolve("supabase/migrations/20261204194500_listing_inquiries_whatsapp_viewing.sql"),
    "utf8",
  );
  const fnStart = listing.indexOf("const scheduleViewingOnWhatsApp");
  const fnEnd = listing.indexOf("const submitViewingRequest");
  const fn = listing.slice(fnStart, fnEnd);
  assert(fnStart >= 0 && fnEnd > fnStart, "viewing handler exists");
  assert(fn.includes("click_schedule_viewing_whatsapp"), "client analytics event");
  assert(fn.includes("openScheduleViewing()"), "failure opens the classic form");
  assert(fn.includes("!response.ok"), "failure is decided from the response");
  assert(fn.indexOf("await fetch") < fn.indexOf("window.open(payload.href"), "wa.me opens only after the request");
  assert(fn.indexOf("!response.ok") < fn.indexOf("window.open(payload.href"), "wa.me opens only after success");
  assert(!fn.includes('window.open("")'), "a failed request does not open a blank tab");
  assert(!fn.includes("reportListingTrafficClick"), "viewing click is not also a generic whatsapp click");
  assert(!fn.includes("utm_source"), "client does not put utm in the request path");
  assert(!fn.includes("407"), "client does not hardcode the operator number");
  assert((sticky.match(/reportListingTrafficClick\("whatsapp_click"\)/g) ?? []).length === 1, "sticky generic WhatsApp click remains one");
  assert(listing.includes('t("detailV2.cta.secondaryLeaveNumber")'), "secondary action is the phone form");
  assert(!listing.includes("quickexit-ang-crm"), "listing page does not write to the CRM");

  assert(lib.includes("configuredWhatsAppPhone"), "number comes from the existing wa.me config");
  assert(!lib.includes("407"), "library does not hardcode a phone number");
  assert(route.includes("takeListingTrafficRateLimit"), "endpoint is rate limited");
  assert(route.includes("isSameOriginMutationRequest"), "endpoint is same-origin");
  assert(route.includes("redactPublicText"), "title is redacted before the message");
  assert(route.includes('notification_status: "skipped_disabled"'), "no seller notification is sent");
  assert(route.includes('"viewing_whatsapp_click"'), "endpoint writes the viewing click");
  assert(!route.includes("notifySeller"), "endpoint does not send email");
  assert(!route.includes("getClientIp"), "endpoint does not read an IP");
  assert(!route.includes("graph.facebook"), "endpoint does not call the WhatsApp API");
  assert(!route.includes("quickexit-ang-crm"), "endpoint does not write to the CRM");
  assert(!route.includes("oviuzjptmuqlpcooxgky"), "endpoint does not target the CRM project");
  assert(!/console\.(log|warn|error)\([^)]*phone/i.test(route), "logs do not mention a phone");

  assert(migration.includes("ADD COLUMN IF NOT EXISTS ref_code text"), "migration adds nullable ref_code");
  assert(migration.includes("inquiry_channel text NOT NULL DEFAULT 'form'"), "channel defaults to form");
  assert(migration.includes("inquiry_channel IN ('form', 'whatsapp')"), "channel check");
  assert(migration.includes("listing_inquiries_ref_code_uidx"), "ref_code is unique");
  assert(migration.includes("viewing_whatsapp_click"), "traffic constraint allows the new event");
  assert(migration.includes("inquiry_channel = 'whatsapp'"), "whatsapp is the only relaxation");
  assert(/buyer_name IS NOT NULL[\s\S]*buyer_phone IS NOT NULL[\s\S]*preferred_slot IS NOT NULL/.test(migration), "form viewing still requires name, phone and slot");
  assert(!/^\s*UPDATE\b/im.test(migration), "migration does not rewrite rows");
  assert(!/^\s*DELETE\b/im.test(migration), "migration does not delete rows");
  assert(!/CREATE POLICY/i.test(migration), "migration does not add an RLS policy");
  assert(!/DROP POLICY/i.test(migration), "migration does not replace RLS");

  const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
    ListingDetail: { detailV2: { cta: Record<string, string> }; mobileCta: Record<string, string>; errors: Record<string, string> };
  };
  const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as {
    ListingDetail: { detailV2: { cta: Record<string, string> }; mobileCta: Record<string, string>; errors: Record<string, string> };
  };
  assert(ro.ListingDetail.detailV2.cta.primaryScheduleViewingWhatsApp === "Programează vizionarea pe WhatsApp", "RO button");
  assert(en.ListingDetail.detailV2.cta.primaryScheduleViewingWhatsApp === "Schedule a viewing on WhatsApp", "EN button");
  assert(ro.ListingDetail.detailV2.cta.secondaryLeaveNumber === "sau lasă-ne un număr", "RO secondary form");
  assert(en.ListingDetail.detailV2.cta.secondaryLeaveNumber === "or leave us a number", "EN secondary form");
  const publicText = JSON.stringify({
    ro: ro.ListingDetail.detailV2.cta,
    en: en.ListingDetail.detailV2.cta,
    roAria: ro.ListingDetail.mobileCta.scheduleViewingWhatsAppAria,
    enAria: en.ListingDetail.mobileCta.scheduleViewingWhatsAppAria,
    roErr: ro.ListingDetail.errors.viewingWhatsAppFailed,
    enErr: en.ListingDetail.errors.viewingWhatsAppFailed,
  });
  assert(!/angluxury|ang luxury|\bang\b/i.test(publicText), "public labels have no partner name");

  console.log("OK viewing-whatsapp");
}

void main();
