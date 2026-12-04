/**
 * Viewing request form, inquiry kind, and public redaction.
 * CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildInquiryEmailPayload } from "../lib/notifySeller";
import {
  LISTING_INQUIRY_CONSENT_VERSION,
  buildInquiryInsertRow,
  publicInquiryErrorMessage,
  resolveInquiryActor,
  validateListingInquiryBody,
} from "../lib/listingInquiry";
import { redactPublicText, toPublicListingPayload } from "../lib/publicListingPayload";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const listingId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const viewing = validateListingInquiryBody(listingId, {
  kind: "viewing",
  name: "  Ion Popescu  ",
  phone: "0722123456",
  preferred_slot: "tomorrow",
  message: "  Dimineața, te rog.  ",
  consent: true,
  locale: "ro",
  utm: { utm_source: "newsletter", utm_medium: "email", email: "hidden@example.test" },
  attribution_first: { utm_source: "first" },
  attribution_last: { utm_campaign: "spring" },
  heard_from: "newsletter",
  seller_id: "00000000-0000-4000-8000-000000000099",
});
assert(viewing.ok, "viewing body is accepted");
if (viewing.ok) {
  assert(viewing.data.kind === "viewing", "kind is viewing");
  assert(viewing.data.buyerName === "Ion Popescu", "name is trimmed");
  assert(viewing.data.phone === "+40722123456", "phone uses the inquiry normalizer");
  assert(viewing.data.preferredSlot === "tomorrow", "slot is kept");
  assert(viewing.data.message === "Dimineața, te rog.", "message is trimmed");
  assert(viewing.data.consent === true, "consent is required true");
  assert(viewing.data.utm?.utm_source === "newsletter", "utm_source kept");
  assert(viewing.data.utm?.utm_medium === "email", "utm_medium kept");
  assert(!("email" in (viewing.data.utm ?? {})), "non-utm keys are dropped");
  assert(viewing.data.attributionFirst?.utm_source === "first", "attribution_first kept");
  assert(viewing.data.attributionLast?.utm_campaign === "spring", "attribution_last kept");
  assert(viewing.data.heardFrom === "newsletter", "heard_from kept");
  assert(!("seller_id" in viewing.data), "seller id is not taken from the body");
}

const contact = validateListingInquiryBody(listingId, {
  phone: "0722123456",
  consent: true,
});
assert(contact.ok && contact.data.kind === "contact", "omitted kind stays contact");

const anonViewing = resolveInquiryActor({ kind: "viewing", bearer: null, userId: null });
assert(anonViewing.ok && anonViewing.actor.mode === "anon", "anonymous viewing is accepted");
const anonContact = resolveInquiryActor({ kind: "contact", bearer: null, userId: null });
assert(!anonContact.ok && anonContact.error_code === "auth_required", "anonymous contact is rejected");
const signedInViewing = resolveInquiryActor({
  kind: "viewing",
  bearer: "token",
  userId: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
});
assert(signedInViewing.ok && signedInViewing.actor.mode === "user", "signed-in viewing keeps the user id");

if (viewing.ok) {
  const anonRow = buildInquiryInsertRow(viewing.data);
  assert(anonRow.inquiry_kind === "viewing", "anon insert shape is a viewing");
  assert(anonRow.buyer_name === "Ion Popescu", "anon insert keeps the name");
  assert(anonRow.preferred_slot === "tomorrow", "anon insert keeps the slot");
  assert(anonRow.buyer_phone === "+40722123456", "anon insert keeps the normalized phone");
  assert(!("buyer_id" in anonRow), "client insert does not set buyer_id");
  assert(anonRow.consent_version === LISTING_INQUIRY_CONSENT_VERSION, "anon insert keeps the consent version");
}

assert(
  publicInquiryErrorMessage("auth_required", "ro") === "Autentifică-te pentru a solicita detalii.",
  "contact auth copy stays the details request",
);
assert(contact.ok && contact.data.buyerName === null, "contact does not require a name");
assert(contact.ok && contact.data.preferredSlot === null, "contact does not require a slot");

const missingName = validateListingInquiryBody(listingId, {
  kind: "viewing",
  phone: "0722123456",
  preferred_slot: "today",
  consent: true,
});
assert(!missingName.ok && missingName.error_code === "name_required", "viewing name is required");

const badPhone = validateListingInquiryBody(listingId, {
  kind: "viewing",
  name: "Ion Popescu",
  phone: "abc",
  preferred_slot: "today",
  consent: true,
});
assert(!badPhone.ok && badPhone.error_code === "invalid_phone", "viewing phone uses inquiry validation");

const badSlot = validateListingInquiryBody(listingId, {
  kind: "viewing",
  name: "Ion Popescu",
  phone: "0722123456",
  preferred_slot: "next_month",
  consent: true,
});
assert(!badSlot.ok && badSlot.error_code === "invalid_slot", "unknown slot is rejected");

const missingSlot = validateListingInquiryBody(listingId, {
  kind: "viewing",
  name: "Ion Popescu",
  phone: "0722123456",
  consent: true,
});
assert(!missingSlot.ok && missingSlot.error_code === "invalid_slot", "missing slot is rejected");

const badKind = validateListingInquiryBody(listingId, {
  kind: "offer",
  phone: "0722123456",
  consent: true,
});
assert(!badKind.ok && badKind.error_code === "invalid_kind", "unknown kind is rejected");

const noConsent = validateListingInquiryBody(listingId, {
  kind: "viewing",
  name: "Ion Popescu",
  phone: "0722123456",
  preferred_slot: "this_week",
  consent: false,
});
assert(!noConsent.ok && noConsent.error_code === "consent_required", "viewing consent matches inquiries");

const listing = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
const form = readFileSync(resolve("app/[locale]/anunt/[id]/ViewingRequestModal.tsx"), "utf8");
assert(
  listing.includes("if (scheduleViewingCta) {\n      void scheduleViewingOnWhatsApp(\"mobile_sticky_bar\");"),
  "mobile primary on a partner listing starts the WhatsApp viewing",
);
assert(
  listing.includes("if (scheduleViewingCta) {\n              void scheduleViewingOnWhatsApp(\"listing_detail\");"),
  "detail primary on a partner listing starts the WhatsApp viewing",
);
assert(listing.includes('t("detailV2.cta.secondaryLeaveNumber")'), "the classic form stays a secondary option");
assert((listing.match(/openViewingModal\(\)/g) ?? []).length === 1, "viewing modal has one opener");
assert(listing.includes("kind: \"viewing\""), "client submits kind viewing");
assert(!listing.slice(listing.indexOf("const openViewingModal"), listing.indexOf("const viewingErrorCopy")).includes("setShowAuthModal"), "opening the viewing form does not require login");
assert(!listing.slice(listing.indexOf("const viewingErrorCopy"), listing.indexOf("const submitViewingRequest")).includes("viewingAuthRequired"), "viewing form does not render the sign-in string");
assert(!listing.slice(listing.indexOf("const submitViewingRequest"), listing.indexOf("const inquiryErrorCopy")).includes("setShowAuthModal"), "anonymous viewing submit does not open the auth modal");
assert(listing.slice(listing.indexOf("const submitListingInquiry"), listing.indexOf("const renderConversionPanel")).includes("setShowAuthModal(true)"), "contact flow still requires login");
assert(listing.includes("!viewingPhone.trim()"), "client requires a phone the same way the offer form does");
assert(form.includes('id="viewing-phone"') && form.includes("required"), "phone field is required");
assert(listing.includes("resolveViewingAttribution()"), "client sends offer-style attribution");
assert(listing.includes('t("detailV2.cta.secondaryMakeOffer")'), "secondary offer link is present");
assert(listing.includes('t("detailV2.cta.primaryMakeOffer")'), "cars still use the offer label");
assert(listing.includes('openOfferModal();'), "offer modal remains for other listings");
assert(form.includes('t("modals.inquiry.consent")'), "viewing form reuses the inquiry consent checkbox");
assert(form.includes("bg-[#FFD100]") && form.includes("text-black"), "highlight is black text on the yellow band");
assert(!form.includes('text-[#FFD100]">{t("modals.viewing.titleHighlight")}'), "highlight is not yellow text");
assert(form.includes('type="radio"'), "slot is a radio group");
assert(!form.includes("activeModal === \"offer\""), "viewing form is not the offer modal");

const route = readFileSync(resolve("app/api/listings/[id]/inquiry/route.ts"), "utf8");
const inquiryLib = readFileSync(resolve("lib/listingInquiry.ts"), "utf8");
assert(inquiryLib.includes('row.inquiry_kind = "viewing"'), "server persists kind viewing");
assert(inquiryLib.includes("row.buyer_name = data.buyerName"), "server persists the name");
assert(inquiryLib.includes("row.preferred_slot = data.preferredSlot"), "server persists the slot");
assert(inquiryLib.includes("row.utm = data.utm"), "server persists utm");
assert(inquiryLib.includes("row.attribution_first = data.attributionFirst"), "server persists attribution_first");
assert(inquiryLib.includes("row.attribution_last = data.attributionLast"), "server persists attribution_last");
assert(inquiryLib.includes("row.heard_from = data.heardFrom"), "server persists heard_from");
assert(route.includes("buildInquiryInsertRow"), "route builds the insert row");
assert(route.includes("createAnonClient()"), "anonymous viewing uses the anon client");
assert(route.includes(".insert(insertRow)\n      .select(\"id\")"), "authenticated insert still returns the id");
assert(!route.includes(".insert(insertRow)") || !/admin[\s\S]{0,80}\.insert\(insertRow\)/.test(route), "service role does not insert the inquiry");
assert(route.includes("redactPublicText"), "seller email title is redacted");
assert(route.includes("LISTING_INQUIRY_CONSENT_VERSION"), "consent version stays server-owned");
assert(route.includes("kind,"), "notification receives the inquiry kind");
assert(route.indexOf("await notifySellerOfInquiry") > route.indexOf(".insert(insertRow)"), "notification runs after insert");
const notifyCall = route.slice(route.indexOf("await notifySellerOfInquiry"), route.indexOf("await notifySellerOfInquiry") + 500);
assert(notifyCall.includes("publicListingTitle(listing.title)"), "title is redacted before notify");
assert(LISTING_INQUIRY_CONSENT_VERSION === "2026-08", "consent version is unchanged");

const roEmail = buildInquiryEmailPayload({
  from: "QuickExit <alerts@example.test>",
  recipient: "seller@example.test",
  listingTitle: "Apartament de test",
  locale: "ro",
  kind: "viewing",
  preferredSlot: "today",
});
const enEmail = buildInquiryEmailPayload({
  from: "QuickExit <alerts@example.test>",
  recipient: "seller@example.test",
  listingTitle: "Test apartment",
  locale: "en",
  kind: "viewing",
  preferredSlot: "tomorrow",
});
const contactEmail = buildInquiryEmailPayload({
  from: "QuickExit <alerts@example.test>",
  recipient: "seller@example.test",
  listingTitle: "Masina de test",
});
assert(roEmail.subject.startsWith("Solicitare de vizionare (AZI):"), "RO subject names today's slot");
assert(enEmail.subject.startsWith("Viewing request (TOMORROW):"), "EN subject names tomorrow's slot");
assert(roEmail.text.includes("Interval: AZI."), "RO body states the interval");
assert(enEmail.text.includes("Preferred time: TOMORROW."), "EN body states the interval");
assert(!roEmail.text.includes("Ion") && !roEmail.text.includes("+407"), "viewing email has no name or phone");
assert(!("name" in roEmail) && !("phone" in roEmail), "email payload has no name or phone fields");
assert(contactEmail.subject.startsWith("Solicitare detalii:"), "contact subject is unchanged");
const redactedTitle = redactPublicText("Apartament Ang Luxury pe angluxury.ro");
assert(typeof redactedTitle === "string" && !/ang luxury/i.test(redactedTitle), "title redaction removes the partner name");
assert(typeof redactedTitle === "string" && !/angluxury/i.test(redactedTitle), "title redaction removes the partner host");
const redactedEmail = buildInquiryEmailPayload({
  from: "QuickExit <alerts@example.test>",
  recipient: "seller@example.test",
  listingTitle: typeof redactedTitle === "string" ? redactedTitle : "",
  locale: "ro",
  kind: "viewing",
});
assert(!/ang luxury/i.test(redactedEmail.subject), "email subject has no partner name");
assert(!/angluxury/i.test(redactedEmail.subject + redactedEmail.text), "email body has no partner host");
assert(!roEmail.text.includes("+407"), "notification does not include a phone");
assert(!enEmail.text.toLowerCase().includes("buyer"), "viewing copy does not say buyer");

const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
  ListingDetail: {
    detailV2: { cta: Record<string, string> };
    modals: { viewing: { successTitle: string; successBody: string }; inquiry: { consent: string } };
    errors: Record<string, string>;
  };
};
const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as {
  ListingDetail: {
    detailV2: { cta: Record<string, string> };
    modals: { viewing: { successBody: string } };
    errors: Record<string, string>;
  };
};
assert(ro.ListingDetail.detailV2.cta.primaryScheduleViewing === "Programează o vizionare", "RO primary viewing copy");
assert(en.ListingDetail.detailV2.cta.primaryScheduleViewing === "Schedule a viewing", "EN primary viewing copy");
assert(ro.ListingDetail.detailV2.cta.secondaryMakeOffer === "sau fă o ofertă", "RO secondary offer link uses tu");
assert(en.ListingDetail.detailV2.cta.secondaryMakeOffer === "or make an offer", "EN secondary offer link");
assert(ro.ListingDetail.modals.viewing.successTitle === "Cerere înregistrată.", "RO success title");
assert(ro.ListingDetail.modals.viewing.successBody === "Te sunăm pentru ora exactă.", "RO success body has no minute SLA");
assert(en.ListingDetail.modals.viewing.successBody === "We'll call you to set the exact time.", "EN success body");
assert(!("viewingAuthRequired" in ro.ListingDetail.errors), "RO sign-in string for viewing is removed");
assert(!("viewingAuthRequired" in en.ListingDetail.errors), "EN sign-in string for viewing is removed");
assert(ro.ListingDetail.detailV2.cta.primaryMakeOffer === "Fă o ofertă", "RO offer primary unchanged");
assert(ro.ListingDetail.modals.inquiry.consent.includes("QuickExit"), "consent copy still exists");

const publicCopy = JSON.stringify({
  roViewing: ro.ListingDetail.modals.viewing,
  enViewing: en.ListingDetail.modals.viewing,
  roLink: ro.ListingDetail.detailV2.cta.secondaryMakeOffer,
  enLink: en.ListingDetail.detailV2.cta.secondaryMakeOffer,
  form,
  roEmail,
  enEmail,
});
assert(!/angluxury/i.test(publicCopy), "public viewing copy has no host token");
assert(!/ang luxury/i.test(publicCopy), "public viewing copy has no name token");
assert(!/\/ang-/i.test(publicCopy), "public viewing copy has no image token");
assert(!/\bang\b/i.test(publicCopy), "public viewing copy has no ang word");

const partnerRealEstate = {
  id: listingId,
  category: "Imobiliare",
  title: "Apartament de test",
  description: "Descriere de fixture.",
  images: ["https://cdn.example.test/objects/ang-fixture-photo.jpg"],
  details: {
    partner: "Ang Luxury",
    partner_url: "https://angluxury.ro/fixture-not-a-real-listing",
    location: "Oras fictiv",
  },
};
const serialized = JSON.stringify(toPublicListingPayload(partnerRealEstate));
assert(!/angluxury/i.test(serialized), "public payload has no host token");
assert(!/ang luxury/i.test(serialized), "public payload has no name token");
assert(!/\/ang-/i.test(serialized), "public payload has no image token");
assert(!/\bang\b/i.test(serialized), "public payload has no ang word");

const migration = readFileSync(
  resolve("supabase/migrations/20261130180000_listing_inquiries_viewing_kind.sql"),
  "utf8",
);
assert(migration.includes("ADD COLUMN IF NOT EXISTS inquiry_kind text NOT NULL DEFAULT 'contact'"), "kind defaults to contact");
assert(migration.includes("ADD COLUMN IF NOT EXISTS buyer_name text"), "buyer_name is nullable");
assert(migration.includes("ADD COLUMN IF NOT EXISTS preferred_slot text"), "preferred_slot is nullable");
assert(migration.includes("ADD COLUMN IF NOT EXISTS utm jsonb"), "utm is nullable jsonb");
assert(migration.includes("inquiry_kind IN ('contact', 'viewing')"), "kind check");
assert(migration.includes("'today', 'tomorrow', 'this_week'"), "slot check");
assert(
  migration.includes("listing_inquiries_inquiry_kind_created_idx"),
  "index on inquiry_kind, created_at",
);
assert(migration.includes("(inquiry_kind, created_at)"), "index column order");
assert(!/CREATE POLICY/i.test(migration), "migration does not add an RLS policy");
assert(!/DROP POLICY/i.test(migration), "migration does not replace RLS");
assert(migration.includes("does not need a change") || migration.includes("No policy change"), "migration notes the existing insert policy");

const anonMigration = readFileSync(
  resolve("supabase/migrations/20261130193000_listing_inquiries_anon_viewing.sql"),
  "utf8",
);
assert(anonMigration.includes("ADD COLUMN IF NOT EXISTS attribution_first jsonb"), "attribution_first column");
assert(anonMigration.includes("ADD COLUMN IF NOT EXISTS attribution_last jsonb"), "attribution_last column");
assert(anonMigration.includes("ADD COLUMN IF NOT EXISTS heard_from text"), "heard_from column");
assert(anonMigration.includes("ADD COLUMN IF NOT EXISTS heard_from_detail text"), "heard_from_detail column");
assert(anonMigration.includes("ALTER COLUMN buyer_id DROP NOT NULL"), "buyer_id may be null");
assert(
  anonMigration.includes("CHECK (buyer_id IS NOT NULL OR inquiry_kind = 'viewing')"),
  "null buyer_id is rejected unless the kind is viewing",
);
assert(
  anonMigration.includes("CHECK (buyer_id IS NULL OR buyer_id <> seller_id)"),
  "not_self still blocks a buyer on their own listing and allows a null guest",
);
assert(
  anonMigration.includes("WITH CHECK (buyer_id IS NULL AND inquiry_kind = 'viewing')"),
  "anon insert policy is viewing guests only",
);
assert(anonMigration.includes("TO anon"), "policy is for the anon role");
assert(anonMigration.includes("GRANT INSERT ON public.listing_inquiries TO anon"), "anon can insert");
assert(/IF auth\.uid\(\) IS NULL THEN[\s\S]*inquiry_kind IS DISTINCT FROM 'viewing'/.test(anonMigration), "null auth only allows viewing");
assert(anonMigration.includes("NEW.buyer_phone"), "anon dedup uses the phone");
assert(anonMigration.includes("interval '15 minutes'"), "anon dedup window is 15 minutes");
assert(anonMigration.includes("DROP POLICY IF EXISTS listing_inquiries_insert_anon_viewing"), "rollback drops the anon policy");
assert(anonMigration.includes("RAISE EXCEPTION 'QEX:auth_required'"), "rollback restores the auth rejection");
assert(anonMigration.includes("listing_availability IN ('sold', 'archived')"), "function keeps sold and archived checks");
assert(anonMigration.includes("IS DISTINCT FROM 'catalog_offer'"), "function keeps the catalog offer exception");
assert(anonMigration.includes("IS DISTINCT FROM 'needs_confirmation'"), "function keeps the needs_confirmation exception");
assert(anonMigration.includes("871003"), "anon dedup lock is 871003");
assert(anonMigration.includes("871004"), "anon hourly lock is 871004");
assert(anonMigration.includes("hourly_count >= 3"), "anon phone cap is 3 per hour");
assert(anonMigration.includes("hourly_count >= 20"), "anon listing cap is 20 per hour");
const rollbackAt = anonMigration.indexOf("ROLLBACK");
assert(rollbackAt > 0, "rollback comment exists");
const liveFn = anonMigration.slice(0, rollbackAt);
const rollbackFn = anonMigration.slice(rollbackAt);
for (const needle of [
  "listing_availability IN ('sold', 'archived')",
  "IS DISTINCT FROM 'catalog_offer'",
  "IS DISTINCT FROM 'needs_confirmation'",
]) {
  assert(liveFn.includes(needle), `live function keeps ${needle}`);
  assert(rollbackFn.includes(needle), `rollback restores ${needle}`);
}
const deleteAt = rollbackFn.indexOf("DELETE FROM public.listing_inquiries WHERE buyer_id IS NULL");
const setNotNullAt = rollbackFn.indexOf("ALTER COLUMN buyer_id SET NOT NULL");
assert(deleteAt > 0 && setNotNullAt > deleteAt, "rollback deletes null buyers before SET NOT NULL");
assert(rollbackFn.includes("Destructive rollback step"), "rollback marks the delete as destructive");
assert(!/CREATE OR REPLACE FUNCTION public\.listing_inquiries_assign_ownership/.test(migration), "kind migration does not replace the ownership function");

const anonRoute = route.slice(route.indexOf("if (!userId)"), route.indexOf("const authedInsert"));
assert(anonRoute.includes("randomUUID()"), "anon insert id is generated server-side");
assert(!anonRoute.includes(".select("), "anon insert does not select the new row");
assert(route.includes(".insert(insertRow)\n      .select(\"id\")"), "authenticated insert still returns the id");

const scorecard = readFileSync(resolve("docs/viewing-requests-scorecard.sql"), "utf8");
assert(/inquiry_kind = 'viewing'/.test(scorecard), "scorecard counts viewing rows");
assert(/Europe\/Bucharest/.test(scorecard), "scorecard uses Bucharest days");
assert(!/^\s*(ALTER|INSERT|UPDATE|DELETE|DROP|CREATE|GRANT|REVOKE)\b/im.test(scorecard), "scorecard is read-only");

console.log("assert-viewing-request: PASS");
