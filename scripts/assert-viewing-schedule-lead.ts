/**
 * Schedule-viewing button, approval gate, and owner alert.
 * CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildInquiryInsertRow, validateListingInquiryBody } from "../lib/listingInquiry";
import {
  buildOwnerLeadAlertPayload,
  isOwnerLeadAlertEnabled,
  notifyOwnerOfViewingLead,
  resolveOwnerLeadAlertRecipient,
} from "../lib/notifyOwnerLead";
import {
  bucharestISODate,
  listingCategoryIsAuto,
  parseViewingScheduleFields,
  slotForPreferredDate,
} from "../lib/viewingSchedule";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const now = new Date("2026-12-18T10:00:00.000Z");
assert(bucharestISODate(now, 0) === "2026-12-18", "Bucharest date is the calendar day");
assert(bucharestISODate(now, 1) === "2026-12-19", "tomorrow is the next calendar day");
assert(slotForPreferredDate("2026-12-18", now) === "today", "today maps to today");
assert(slotForPreferredDate("2026-12-19", now) === "tomorrow", "tomorrow maps to tomorrow");
assert(slotForPreferredDate("2026-12-22", now) === "this_week", "a later day keeps the coarse bucket");
assert(slotForPreferredDate("2026-12-17", now) === null, "a past day is not a slot");
assert(listingCategoryIsAuto("Auto & Moto"), "auto category is a test drive");
assert(!listingCategoryIsAuto("Imobiliare"), "real estate is not a test drive");

const okSchedule = parseViewingScheduleFields(
  { preferred_date: "2026-12-19", preferred_time: "10:30" },
  now,
);
assert(okSchedule.ok && okSchedule.preferredDate === "2026-12-19", "date is kept");
assert(okSchedule.ok && okSchedule.preferredTime === "10:30", "time is kept");
const emptySchedule = parseViewingScheduleFields({}, now);
assert(emptySchedule.ok && emptySchedule.preferredDate === null, "date stays optional");
const past = parseViewingScheduleFields({ preferred_date: "2026-12-01" }, now);
assert(!past.ok && past.error_code === "invalid_date", "past date is rejected");
const badTime = parseViewingScheduleFields({ preferred_time: "25:00" }, now);
assert(!badTime.ok && badTime.error_code === "invalid_time", "bad time is rejected");

const listingId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const viewing = validateListingInquiryBody(listingId, {
  kind: "viewing",
  name: "Ion Popescu",
  phone: "0722123456",
  preferred_slot: "tomorrow",
  consent: true,
});
assert(viewing.ok, "classic viewing validation still accepts a slot");
if (viewing.ok) {
  const classic = buildInquiryInsertRow(viewing.data);
  assert(!("approval_status" in classic), "classic insert does not set the approval gate");
  assert(!("preferred_date" in classic), "classic insert does not set an exact date");
  assert(!("ref_code" in classic), "classic insert does not set a ref");
}

assert(!isOwnerLeadAlertEnabled({ env: {} }), "owner alert is off by default");
assert(
  !isOwnerLeadAlertEnabled({ env: { QUICKEXIT_ENABLE_LEAD_ALERT: "true" } }),
  "only the exact flag value 1 enables the alert",
);
assert(
  resolveOwnerLeadAlertRecipient({
    env: { QUICKEXIT_LEAD_ALERT_EMAIL: "owner@example.test, other@example.test" },
  }) === null,
  "a recipient list is refused",
);
assert(
  resolveOwnerLeadAlertRecipient({ env: { QUICKEXIT_LEAD_ALERT_EMAIL: "owner@example.test" } }) ===
    "owner@example.test",
  "one owner address is accepted",
);

const payload = buildOwnerLeadAlertPayload({
  from: "QuickExit <alerts@example.test>",
  recipient: "owner@example.test",
  listingTitle: "Apartament",
  listingId,
  ref: "QE-7H3KMP",
  preferredDate: "2026-12-19",
  preferredTime: "10:30",
  preferredSlot: "tomorrow",
});
assert(payload.to.length === 1 && payload.to[0] === "owner@example.test", "alert has one recipient");
assert(!payload.text.toLowerCase().includes("phone"), "alert text does not include a phone");
assert(!payload.text.includes("+40"), "alert text does not include a number");
assert(payload.text.includes("QE-7H3KMP"), "alert includes the reference");

async function assertOwnerAlertStaysOff() {
  let fetches = 0;
  const skipped = await notifyOwnerOfViewingLead(
  { listingTitle: "Apartament", listingId, ref: "QE-7H3KMP" },
  {
    env: { QUICKEXIT_ENABLE_LEAD_ALERT: "0", RESEND_API_KEY: "k", RESEND_FROM: "a@b.c" },
    fetchImpl: async () => {
      fetches += 1;
      return new Response(null, { status: 200 });
    },
  },
);
assert(!skipped.ok && skipped.reason === "disabled", "disabled alert does not send");
  assert(fetches === 0, "disabled alert does not call the provider");
}

void assertOwnerAlertStaysOff().then(() => {
const listing = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
const sticky = readFileSync(resolve("app/[locale]/anunt/[id]/StickyContactBar.tsx"), "utf8");
const form = readFileSync(resolve("app/[locale]/anunt/[id]/ViewingRequestModal.tsx"), "utf8");
const route = readFileSync(resolve("app/api/listings/[id]/viewing-request/route.ts"), "utf8");
const inquiryRoute = readFileSync(resolve("app/api/listings/[id]/inquiry/route.ts"), "utf8");
const whatsappRoute = readFileSync(resolve("app/api/listings/[id]/viewing-whatsapp/route.ts"), "utf8");
const migration = readFileSync(
  resolve("supabase/migrations/20261218143000_listing_inquiries_viewing_approval.sql"),
  "utf8",
);

assert((listing.match(/openViewingModal\(\)/g) ?? []).length === 1, "classic viewing modal still has one opener");
assert(listing.includes("/viewing-request"), "new button posts to the new route");
assert(listing.includes("/inquiry"), "classic inquiry route remains");
assert(listing.includes("scheduleViewingOnWhatsApp"), "WhatsApp viewing flow remains");
assert(listing.includes('t("detailV2.cta.primaryMakeOffer")'), "offer label remains");
assert(listing.includes('t("detailV2.cta.primaryScheduleViewing")'), "yellow button uses the viewing label");
assert(listing.includes('t("detailV2.cta.scheduleViewingTestDrive")'), "cars get the test-drive subtitle");
assert(listing.includes("data-schedule-viewing-lead"), "card button is marked for the schedule lead");
assert(listing.includes('t("detailV2.cta.secondaryLeaveNumber")'), "partner leave-a-number link remains");
assert(!listing.includes("notifySeller"), "listing page does not notify");
assert(!listing.includes("notification_status"), "listing page does not render notification status");

assert(sticky.includes("onScheduleViewing"), "sticky bar can add a row");
assert(sticky.includes('reportListingTrafficClick("whatsapp_click")'), "sticky WhatsApp click remains");
assert((sticky.match(/reportListingTrafficClick\("whatsapp_click"\)/g) ?? []).length === 1, "sticky still has one WhatsApp click");
assert(sticky.includes("href={whatsappHref}"), "sticky WhatsApp href is unchanged");
assert(sticky.includes('target="_blank"'), "sticky WhatsApp target is unchanged");
assert(!sticky.includes("tel:"), "sticky bar still has no tel link");

assert(form.includes('type="radio"'), "classic slot radios remain");
assert(form.includes('id="viewing-date"'), "exact schedule adds a date field");
assert(form.includes('id="viewing-time"'), "exact schedule adds a time field");
assert(form.includes("showExactSchedule"), "exact fields are opt-in");

assert(route.includes('approval_status: VIEWING_APPROVAL_PENDING'), "route stores pending_dani");
assert(route.includes('inquiry_channel: "form"'), "route stores channel form");
assert(route.includes('notification_status: "skipped_disabled"'), "route does not email the seller");
assert(route.includes("notifyOwnerOfViewingLead"), "owner alert is the only new notification");
assert(!route.includes("notifySeller"), "route does not notify the seller");
assert(!route.includes("quickexit-ang-crm"), "route does not write to the CRM");
assert(!route.includes("oviuzjptmuqlpcooxgky"), "route does not target the CRM project");
assert(route.includes("checkInquiryRateLimit"), "route keeps the inquiry rate limit");
assert(route.includes("isSameOriginMutationRequest"), "route is same-origin");
assert(!inquiryRoute.includes("approval_status"), "classic inquiry route does not set the gate");
assert(!inquiryRoute.includes("viewing-request"), "classic inquiry route is not retargeted");
assert(whatsappRoute.includes("viewing-whatsapp"), "WhatsApp route file is still the WhatsApp flow");
assert(!whatsappRoute.includes("approval_status"), "WhatsApp route does not set the gate");

assert(migration.includes("ADD COLUMN IF NOT EXISTS preferred_date date"), "date column is nullable");
assert(migration.includes("ADD COLUMN IF NOT EXISTS preferred_time time"), "time column is nullable");
assert(migration.includes("ADD COLUMN IF NOT EXISTS approval_status text"), "approval column is nullable");
assert(migration.includes("pending_dani"), "pending_dani is an allowed status");
assert(migration.includes("AS RESTRICTIVE"), "unapproved rows are hidden from authenticated reads");
assert(migration.includes("approval_status IS NULL OR approval_status = 'approved'"), "legacy and approved rows stay readable");
assert(!/^\s*UPDATE\b/im.test(migration), "migration does not rewrite rows");
assert(!/^\s*DELETE\b/im.test(migration), "migration does not delete rows");
assert(!/DROP COLUMN/i.test(migration), "migration does not drop columns");
assert(!/ALTER COLUMN/i.test(migration), "migration does not change column types");

const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
  ListingDetail: { detailV2: { cta: Record<string, string> } };
};
const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as {
  ListingDetail: { detailV2: { cta: Record<string, string> } };
};
assert(ro.ListingDetail.detailV2.cta.primaryScheduleViewing === "Programează o vizionare", "RO label");
assert(ro.ListingDetail.detailV2.cta.scheduleViewingTestDrive === "sau test drive", "RO test drive");
assert(ro.ListingDetail.detailV2.cta.primaryMakeOffer === "Fă o ofertă", "RO offer label unchanged");
assert(en.ListingDetail.detailV2.cta.primaryMakeOffer === "Make an offer", "EN offer label unchanged");

console.log("assert-viewing-schedule-lead: PASS");
});
