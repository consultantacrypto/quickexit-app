/**
 * Schedule-viewing CTA for imported real-estate partner listings,
 * plus public payload redaction. CI-safe: no network, no database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isImportedRealEstatePartnerListing,
  isRealEstateListingCategory,
  listingImageLooksLikePartnerSource,
  publicListingMediaPath,
  shouldRewritePublicListingImages,
  toPublicListingPayload,
} from "../lib/publicListingPayload";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const partnerRealEstate = {
  id: "53d4f2a4-cb4f-46a1-b714-df63a6d541d2",
  category: "Imobiliare",
  title: "Apartament 2 camere",
  description: "Vizionarea se face prin QuickExit.",
  images: [
    "https://geywuzwbzecknokvnins.supabase.co/storage/v1/object/public/listings/83da9725-68f3-4ded-9605-714b9094bf0e/ang-barbu2-3556247-01.jpg",
  ],
  details: {
    propType: "Apartament",
    surface: "72",
    partner: "Ang Luxury",
    partner_url: "https://www.angluxury.ro/apartament-2-camere.html",
    partner_listing_id: "2013743",
    price_set_by: "Dani chat — prețul de pe angluxury.ro: 745.000 €",
    location: "Barbu Văcărescu",
  },
};

const carListing = {
  id: "fb3dd2e1-18f9-4b76-9e1f-728952c73f27",
  category: "Auto & Moto",
  title: "BMW X6",
  images: [
    "https://geywuzwbzecknokvnins.supabase.co/storage/v1/object/public/listings/abc/bmw-x6-01.jpg",
  ],
  details: { make: "BMW", model: "X6", year: "2023" },
};

assert(isRealEstateListingCategory("Imobiliare"), "Imobiliare is real estate");
assert(isRealEstateListingCategory("real estate"), "EN real estate is real estate");
assert(!isRealEstateListingCategory("Auto & Moto"), "cars are not real estate");
assert(isImportedRealEstatePartnerListing(partnerRealEstate), "partner real-estate is detected from details");
assert(
  isImportedRealEstatePartnerListing({
    category: "Imobiliare",
    details: {},
    images: partnerRealEstate.images,
  }),
  "partner real-estate is detected from image filename when details are empty",
);
assert(!isImportedRealEstatePartnerListing(carListing), "cars are not partner real-estate");
assert(
  !isImportedRealEstatePartnerListing({
    category: "Auto & Moto",
    details: { partner: "Ang Luxury" },
  }),
  "partner source on a car does not switch the viewing CTA",
);

const publicPartner = toPublicListingPayload(partnerRealEstate);
assert(publicPartner.scheduleViewingCta === true, "public flag is set for partner real-estate");
assert(publicPartner.images?.[0] === publicListingMediaPath(partnerRealEstate.id, 0), "image URL is rewritten");
const details = publicPartner.details as Record<string, unknown>;
assert(!("partner" in details), "partner name is stripped");
assert(!("partner_url" in details), "partner url is stripped");
assert(!("partner_listing_id" in details), "partner listing id is stripped");
assert(!("price_set_by" in details), "internal price note is stripped");
assert(details.location === "Barbu Văcărescu", "public location is kept");
assert(details.propType === "Apartament", "public property type is kept");
const serialized = JSON.stringify(publicPartner);
assert(!/ang/i.test(serialized), "sanitized partner payload has no ang token");
assert(publicPartner.title === "Apartament 2 camere", "title is unchanged when clean");
assert(shouldRewritePublicListingImages(partnerRealEstate), "partner images are rewritten");
assert(
  listingImageLooksLikePartnerSource(String(partnerRealEstate.images[0])),
  "partner filename is recognized",
);

const publicCar = toPublicListingPayload(carListing);
assert(publicCar.scheduleViewingCta === false, "car CTA flag stays off");
assert(publicCar.images?.[0] === carListing.images[0], "car image URLs stay original");
assert(JSON.stringify(publicCar.details).includes("BMW"), "car details stay intact");

const listing = readFileSync(resolve("app/[locale]/anunt/[id]/AnuntClient.tsx"), "utf8");
assert(listing.includes("scheduleViewingCta"), "detail client reads the public CTA flag");
assert(listing.includes('t("detailV2.cta.primaryScheduleViewingWhatsApp")'), "WhatsApp viewing label is used");
assert(listing.includes("scheduleViewingCta"), "detail client still gates the viewing CTA");
assert(listing.includes('t("detailV2.cta.primaryMakeOffer")'), "offer label remains for other listings");
assert(!listing.includes("@/lib/publicListingPayload"), "detail client does not import source markers");

const categoryClient = readFileSync(resolve("app/[locale]/categorii/[slug]/CategorieClient.tsx"), "utf8");
assert(!categoryClient.includes('.from("listings")'), "category client no longer selects listings in the browser");
assert(!categoryClient.includes("@/lib/publicListingPayload"), "category client does not import source markers");

const categoryPage = readFileSync(resolve("app/[locale]/categorii/[slug]/page.tsx"), "utf8");
assert(categoryPage.includes("toPublicListingPayloads"), "category page sanitizes listings on the server");

const middleware = readFileSync(resolve("middleware.ts"), "utf8");
assert(middleware.includes("isPublicListingMediaPath"), "media proxy bypasses locale routing");

const mediaRoute = readFileSync(resolve("app/media/listings/[listingId]/[index]/route.ts"), "utf8");
assert(mediaRoute.includes("redirect: \"manual\""), "media proxy does not follow redirects");
assert(mediaRoute.includes("isAllowedPublicListingImageSource"), "media proxy allowlists storage hosts");

const ro = JSON.parse(readFileSync(resolve("messages/ro.json"), "utf8")) as {
  ListingDetail: { detailV2: { cta: Record<string, string> }; mobileCta: Record<string, string> };
};
const en = JSON.parse(readFileSync(resolve("messages/en.json"), "utf8")) as {
  ListingDetail: { detailV2: { cta: Record<string, string> }; mobileCta: Record<string, string> };
};
assert(ro.ListingDetail.detailV2.cta.primaryScheduleViewing === "Programează o vizionare", "RO viewing copy");
assert(en.ListingDetail.detailV2.cta.primaryScheduleViewing === "Schedule a viewing", "EN viewing copy");
assert(ro.ListingDetail.detailV2.cta.primaryMakeOffer === "Fă o ofertă", "RO offer copy unchanged");
assert(en.ListingDetail.detailV2.cta.primaryMakeOffer === "Make an offer", "EN offer copy unchanged");
assert(ro.ListingDetail.mobileCta.scheduleViewingAria.includes("Programează o vizionare"), "RO viewing aria");
assert(en.ListingDetail.mobileCta.scheduleViewingAria.includes("Schedule a viewing"), "EN viewing aria");

console.log("assert-schedule-viewing-cta: PASS");
