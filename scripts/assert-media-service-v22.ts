/**
 * V2.2 listing entitlement acceptance — 20 scenarios.
 * Memory + domain logic. Staging Postgres coverage lives in e2e-media-service-staging.ts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getListingPackageById } from "../lib/pricing";
import {
  associateListingToEntitlement,
  authorizePublication,
  buildGrantedEntitlement,
  canGrantListingEntitlement,
  declinePublication,
  detectDuplicateAsset,
  listingPackageForMediaPackage,
  publishIncludedListing,
  retryFailedActivation,
  revokeEntitlementOnRefund,
  type MediaServiceListingEntitlement,
} from "../lib/mediaServiceListingEntitlement";
import {
  grantListingEntitlementIfPaid,
  resetMediaServiceEntitlementMemory,
} from "../lib/mediaServiceListingEntitlementStore";
import { MEDIA_SERVICE_PACKAGES } from "../lib/media-packages";

const results: Array<{ id: number; name: string; ok: boolean; detail?: string }> = [];
function record(id: number, name: string, ok: boolean, detail?: string) {
  results.push({ id, name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${id}. ${name}${detail ? ` — ${detail}` : ""}`);
}
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function entitlement(requestId: string, media: "esential" | "accelerare" | "custom" = "esential"): MediaServiceListingEntitlement {
  return { id: requestId, ...buildGrantedEntitlement({ requestId, mediaPackage: media, customerUserId: "owner-1" }) };
}

async function run() {
  assert(getListingPackageById("economy")?.priceRon === 99, "economy 99");
  assert(getListingPackageById("economy")?.activeDuration.value === 30, "economy 30d");
  assert(getListingPackageById("urgent")?.priceRon === 179, "urgent 179");
  assert(getListingPackageById("urgent")?.activeDuration.value === 60, "urgent 60d");
  assert(getListingPackageById("urgent")?.title === "Pachet Validare & Listare Standard", "urgent public name");
  assert(MEDIA_SERVICE_PACKAGES.esential.priceRon === 1000, "media price frozen");
  assert(listingPackageForMediaPackage("esential").listingPackage === "economy", "esential maps economy");
  assert(listingPackageForMediaPackage("accelerare").listingPackage === "urgent", "accelerare maps urgent");

  try {
    resetMediaServiceEntitlementMemory();
    const unpaid = await grantListingEntitlementIfPaid({
      requestId: "req-new",
      mediaPackage: "esential",
      paymentStatus: "unpaid",
    });
    assert(!unpaid.granted && unpaid.entitlement == null, "no grant before pay");
    const paid = await grantListingEntitlementIfPaid({
      requestId: "req-new",
      mediaPackage: "esential",
      paymentStatus: "paid",
    });
    assert(paid.granted && paid.entitlement?.listing_package === "economy", "granted after pay");
    record(1, "New customer without listing", true);
  } catch (error) {
    record(1, "New customer without listing", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const granted = entitlement("req-existing-customer");
    assert(granted.status === "awaiting_authorization", "awaits authorization");
    record(2, "Existing customer without listing", true);
  } catch (error) {
    record(2, "Existing customer without listing", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const now = "2026-12-21T00:00:00.000Z";
    const associated = associateListingToEntitlement({
      entitlement: authorizePublication(entitlement("req-active")),
      listing: {
        id: "lst-active",
        user_id: "owner-1",
        status: "active",
        sale_strategy: "economy",
        expires_at: "2026-12-31T00:00:00.000Z",
      },
      actorUserId: "owner-1",
      nowIso: now,
    });
    assert(associated.ok && associated.entitlement.status === "extended", "extended");
    assert(associated.ok && associated.listingPatch?.expires_at === "2027-01-30T00:00:00.000Z", "plus 30 days");
    record(3, "Existing active eligible listing", true);
  } catch (error) {
    record(3, "Existing active eligible listing", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const associated = associateListingToEntitlement({
      entitlement: entitlement("req-expired"),
      listing: {
        id: "lst-expired",
        user_id: "owner-1",
        status: "expired",
        sale_strategy: "economy",
        expires_at: "2026-01-01T00:00:00.000Z",
      },
      actorUserId: "owner-1",
      nowIso: "2026-12-21T00:00:00.000Z",
    });
    assert(associated.ok && associated.entitlement.status === "revalidation_required", "revalidation");
    record(4, "Existing expired listing", true);
  } catch (error) {
    record(4, "Existing expired listing", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const associated = associateListingToEntitlement({
      entitlement: entitlement("req-higher", "esential"),
      listing: {
        id: "lst-urgent",
        user_id: "owner-1",
        status: "active",
        sale_strategy: "urgent",
        expires_at: "2026-12-31T00:00:00.000Z",
      },
      actorUserId: "owner-1",
      nowIso: "2026-12-21T00:00:00.000Z",
    });
    assert(associated.ok && associated.entitlement.last_error === "preserved_higher_tier", "no downgrade");
    record(5, "Existing higher-tier listing", true);
  } catch (error) {
    record(5, "Existing higher-tier listing", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const associated = associateListingToEntitlement({
      entitlement: entitlement("req-auction"),
      listing: {
        id: "lst-auction",
        user_id: "owner-1",
        status: "active",
        sale_strategy: "auction",
        expires_at: "2026-12-31T00:00:00.000Z",
      },
      actorUserId: "owner-1",
      nowIso: "2026-12-21T00:00:00.000Z",
    });
    assert(associated.ok && associated.entitlement.status === "manual_review", "auction review");
    assert(associated.ok && !associated.listingPatch, "auction not altered");
    record(6, "Active auction requiring manual review", true);
  } catch (error) {
    record(6, "Active auction requiring manual review", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const declined = declinePublication(entitlement("req-decline"));
    assert(declined.status === "declined" && !declined.publication_authorized, "declined");
    record(7, "Customer declining publication", true);
  } catch (error) {
    record(7, "Customer declining publication", false, error instanceof Error ? error.message : String(error));
  }

  try {
    assert(!canGrantListingEntitlement("unpaid"), "unpaid blocked");
    assert(!canGrantListingEntitlement("awaiting_bank_transfer"), "op pending blocked");
    const client = readFileSync(resolve("app/[locale]/servicii-media/ServiciiMediaClient.tsx"), "utf8");
    assert(!client.includes("grantListingEntitlementIfPaid"), "browser cannot grant");
    record(8, "Unpaid order", true);
  } catch (error) {
    record(8, "Unpaid order", false, error instanceof Error ? error.message : String(error));
  }

  try {
    resetMediaServiceEntitlementMemory();
    const granted = await grantListingEntitlementIfPaid({
      requestId: "req-op",
      mediaPackage: "accelerare",
      paymentStatus: "paid",
    });
    assert(granted.entitlement?.listing_package === "urgent" && granted.entitlement.duration_days === 60, "op grant");
    record(9, "Confirmed bank transfer", true);
  } catch (error) {
    record(9, "Confirmed bank transfer", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const webhook = readFileSync(resolve("lib/mediaServiceWebhook.ts"), "utf8");
    assert(webhook.includes("grantListingEntitlementIfPaid"), "stripe grant hook");
    record(10, "Confirmed Stripe test payment", true);
  } catch (error) {
    record(10, "Confirmed Stripe test payment", false, error instanceof Error ? error.message : String(error));
  }

  try {
    resetMediaServiceEntitlementMemory();
    const first = await grantListingEntitlementIfPaid({
      requestId: "req-dup",
      mediaPackage: "esential",
      paymentStatus: "paid",
    });
    const second = await grantListingEntitlementIfPaid({
      requestId: "req-dup",
      mediaPackage: "esential",
      paymentStatus: "paid",
    });
    assert(first.granted && second.duplicate && first.entitlement?.id === second.entitlement?.id, "idempotent");
    record(11, "Duplicate webhook", true);
  } catch (error) {
    record(11, "Duplicate webhook", false, error instanceof Error ? error.message : String(error));
  }

  try {
    resetMediaServiceEntitlementMemory();
    const raced = await Promise.all([
      grantListingEntitlementIfPaid({ requestId: "req-race", mediaPackage: "esential", paymentStatus: "paid" }),
      grantListingEntitlementIfPaid({ requestId: "req-race", mediaPackage: "esential", paymentStatus: "paid" }),
    ]);
    const ids = new Set(raced.map((item) => item.entitlement?.id));
    assert(ids.size === 1, "one entitlement");
    record(12, "Concurrent entitlement processing", true);
  } catch (error) {
    record(12, "Concurrent entitlement processing", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const associated = associateListingToEntitlement({
      entitlement: entitlement("req-idor"),
      listing: {
        id: "lst-other",
        user_id: "owner-2",
        status: "active",
        sale_strategy: "economy",
        expires_at: "2026-12-31T00:00:00.000Z",
      },
      actorUserId: "owner-1",
      nowIso: "2026-12-21T00:00:00.000Z",
    });
    assert(!associated.ok && associated.code === "unauthorized_listing", "idor rejected");
    record(13, "Unauthorized listing association", true);
  } catch (error) {
    record(13, "Unauthorized listing association", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const published = publishIncludedListing({
      entitlement: authorizePublication(entitlement("req-mod")),
      listingUrl: "https://www.quickexit.ro/ro/anunt/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      nowIso: "2026-12-21T00:00:00.000Z",
      moderationRejected: true,
    });
    assert(published.ok && published.entitlement.status === "blocked_moderation", "moderation blocks");
    record(14, "Moderation rejection", true);
  } catch (error) {
    record(14, "Moderation rejection", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const failed = publishIncludedListing({
      entitlement: authorizePublication(entitlement("req-retry")),
      listingUrl: "https://www.quickexit.ro/ro/anunt/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      nowIso: "2026-12-21T00:00:00.000Z",
      activationFailed: true,
    });
    assert(failed.ok && failed.entitlement.status === "activation_failed", "failed tracked");
    const retried = retryFailedActivation(failed.ok ? failed.entitlement : entitlement("x"));
    assert(retried.status === "associated" && retried.last_error == null, "retry recovers");
    record(15, "Failed listing activation and recovery", true);
  } catch (error) {
    record(15, "Failed listing activation and recovery", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const duplicate = detectDuplicateAsset({
      existing: [{ id: "lst-1", user_id: "owner-1", status: "active", sale_strategy: "economy", expires_at: null, asset_key: "asset-a" }],
      ownerId: "owner-1",
      assetKey: "asset-a",
    });
    assert(duplicate?.id === "lst-1", "duplicate asset found");
    record(16, "Duplicate asset prevention", true);
  } catch (error) {
    record(16, "Duplicate asset prevention", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const unused = revokeEntitlementOnRefund(entitlement("req-refund"));
    assert(unused.status === "revoked", "unused revoked");
    const published = publishIncludedListing({
      entitlement: authorizePublication(entitlement("req-refund-pub")),
      listingUrl: "https://www.quickexit.ro/ro/anunt/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      nowIso: "2026-12-21T00:00:00.000Z",
    });
    const suspended = revokeEntitlementOnRefund(published.ok ? published.entitlement : entitlement("x"));
    assert(suspended.status === "suspended", "published flagged");
    record(17, "Refund and cancellation handling", true);
  } catch (error) {
    record(17, "Refund and cancellation handling", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const associated = associateListingToEntitlement({
      entitlement: entitlement("req-preserve", "esential"),
      listing: {
        id: "lst-urgent-2",
        user_id: "owner-1",
        status: "draft",
        sale_strategy: "urgent",
        expires_at: null,
      },
      actorUserId: "owner-1",
      nowIso: "2026-12-21T00:00:00.000Z",
    });
    assert(associated.ok && associated.entitlement.last_error === "preserved_higher_tier", "benefits preserved");
    record(18, "Preservation of existing paid benefits", true);
  } catch (error) {
    record(18, "Preservation of existing paid benefits", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const granted = entitlement("req-finance");
    assert(granted.included_in_media_bundle && granted.additional_charge_ron === 0, "zero extra charge");
    const sql = readFileSync(resolve("supabase/migrations/20261221180000_media_service_listing_entitlements.sql"), "utf8");
    assert(sql.includes("additional_charge_ron numeric NOT NULL DEFAULT 0"), "db zero charge");
    assert(!sql.includes("INSERT INTO public.payments"), "no fabricated payment");
    record(19, "No double counting of financial revenue", true);
  } catch (error) {
    record(19, "No double counting of financial revenue", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const mediaPage = readFileSync(resolve("app/[locale]/media/page.tsx"), "utf8");
    const pricing = readFileSync(resolve("lib/pricing.ts"), "utf8");
    assert(mediaPage.includes('path: "/media"'), "legacy media");
    assert(pricing.includes('priceRon: 99') && pricing.includes('priceRon: 179'), "marketplace prices intact");
    record(20, "Legacy /ro/media and marketplace regressions", true);
  } catch (error) {
    record(20, "Legacy /ro/media and marketplace regressions", false, error instanceof Error ? error.message : String(error));
  }

  const failed = results.filter((item) => !item.ok);
  console.log(`\nV2.2 results: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
