/**
 * Unit fixture for the public listing payload.
 * Fake ids and URLs only. CI-safe: no network, no database.
 */
import { toPublicListingPayload } from "../lib/publicListingPayload";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const partnerRealEstate = {
  id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  category: "Imobiliare",
  title: "Apartament de test",
  description: "Descriere de fixture, fara sursa.",
  images: ["https://cdn.example.test/objects/ang-fixture-photo.jpg"],
  details: {
    propType: "Apartament",
    surface: "50",
    partner: "Ang Luxury",
    partner_url: "https://angluxury.ro/fixture-not-a-real-listing",
    partner_listing_id: "fixture-1",
    price_set_by: "fixture note",
    location: "Oras fictiv",
  },
};

const carListing = {
  id: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
  category: "Auto & Moto",
  title: "Masina de test",
  images: ["https://cdn.example.test/objects/car-fixture.jpg"],
  details: { make: "Test", model: "Car" },
};

const publicPartner = toPublicListingPayload(partnerRealEstate);
assert(publicPartner.scheduleViewingCta === true, "partner real-estate uses the viewing CTA");

const serialized = JSON.stringify(publicPartner);
assert(!/ang luxury/i.test(serialized), "public payload has no 'ang luxury'");
assert(!/angluxury/i.test(serialized), "public payload has no 'angluxury'");
assert(!/\/ang-/i.test(serialized), "public payload has no '/ang-' image name");
assert(!/\bang\b/i.test(serialized), "public payload has no word 'ang'");
assert(publicPartner.images?.[0] === `/media/listings/${partnerRealEstate.id}/0`, "image is a first-party path");

const publicCar = toPublicListingPayload(carListing);
assert(publicCar.scheduleViewingCta === false, "car listing does not use the viewing CTA");
assert(publicCar.images?.[0] === carListing.images[0], "car image URL stays on the fixture host");

console.log("assert-public-listing-payload: PASS");
