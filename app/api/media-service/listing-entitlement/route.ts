import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutationRequest } from "@/lib/listingInquiry";
import { conversionTokensMatch } from "@/lib/mediaServiceConversion";
import {
  associateListingToEntitlement,
  authorizePublication,
  declinePublication,
  detectDuplicateAsset,
  publishIncludedListing,
  retryFailedActivation,
  revokeEntitlementOnRefund,
  type MediaListingSnapshot,
} from "@/lib/mediaServiceListingEntitlement";
import {
  findEntitlementByRequestId,
  grantListingEntitlementIfPaid,
  saveEntitlement,
} from "@/lib/mediaServiceListingEntitlementStore";
import { resolveMediaServiceStore, type MediaServiceStore } from "@/lib/mediaServiceStore";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleMediaServiceListingEntitlement(req);
}

export async function handleMediaServiceListingEntitlement(
  req: NextRequest,
  deps?: {
    store?: MediaServiceStore | null;
    skipOriginCheck?: boolean;
    listings?: MediaListingSnapshot[];
  },
) {
  if (!deps?.skipOriginCheck && !isSameOriginMutationRequest(req.headers)) {
    return NextResponse.json({ success: false, error: "origin_rejected" }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ success: false, error: "invalid_json" }, { status: 400 });

  const store = resolveMediaServiceStore(deps?.store);
  if (!store) return NextResponse.json({ success: false, error: "store_unavailable" }, { status: 500 });

  const requestId = String(body.requestId ?? "");
  const token = String(body.conversionToken ?? "");
  const row = await store.findById(requestId);
  if (!row || !conversionTokensMatch(token, row.conversion_token_hash)) {
    return NextResponse.json({ success: false, error: "not_found" }, { status: 404 });
  }

  if (row.payment_status !== "paid") {
    return NextResponse.json({ success: false, error: "payment_unconfirmed" }, { status: 409 });
  }

  await grantListingEntitlementIfPaid({
    requestId: row.id,
    mediaPackage: row.package,
    paymentStatus: row.payment_status,
  });
  let entitlement = await findEntitlementByRequestId(row.id);
  if (!entitlement) {
    return NextResponse.json({ success: false, error: "entitlement_missing" }, { status: 500 });
  }

  const action = String(body.action ?? "status");
  if (action === "status") {
    return NextResponse.json({ success: true, entitlement });
  }
  if (action === "authorize") {
    entitlement = await saveEntitlement(authorizePublication(entitlement));
    return NextResponse.json({ success: true, entitlement });
  }
  if (action === "decline") {
    entitlement = await saveEntitlement(declinePublication(entitlement));
    return NextResponse.json({ success: true, entitlement });
  }
  if (action === "associate") {
    const listing = (deps?.listings ?? []).find((item) => item.id === String(body.listingId ?? ""));
    if (!listing) return NextResponse.json({ success: false, error: "listing_not_found" }, { status: 404 });
    const associated = associateListingToEntitlement({
      entitlement,
      listing,
      actorUserId: String(body.actorUserId ?? ""),
      nowIso: new Date().toISOString(),
    });
    if (!associated.ok) {
      return NextResponse.json({ success: false, error: associated.code }, { status: 403 });
    }
    entitlement = await saveEntitlement(associated.entitlement);
    return NextResponse.json({ success: true, entitlement, listingPatch: associated.listingPatch ?? null });
  }
  if (action === "publish") {
    const published = publishIncludedListing({
      entitlement,
      listingUrl: String(body.listingUrl ?? entitlement.listing_url ?? ""),
      nowIso: new Date().toISOString(),
      moderationRejected: body.moderationRejected === true,
      activationFailed: body.activationFailed === true,
    });
    if (!published.ok) {
      return NextResponse.json({ success: false, error: published.code }, { status: 409 });
    }
    entitlement = await saveEntitlement(published.entitlement);
    return NextResponse.json({ success: true, entitlement });
  }
  if (action === "retry_activation") {
    entitlement = await saveEntitlement(retryFailedActivation(entitlement));
    return NextResponse.json({ success: true, entitlement });
  }
  if (action === "refund") {
    entitlement = await saveEntitlement(revokeEntitlementOnRefund(entitlement));
    return NextResponse.json({ success: true, entitlement });
  }
  if (action === "check_duplicate_asset") {
    const duplicate = detectDuplicateAsset({
      existing: deps?.listings ?? [],
      ownerId: String(body.actorUserId ?? ""),
      assetKey: String(body.assetKey ?? ""),
    });
    return NextResponse.json({ success: true, duplicate: Boolean(duplicate), listingId: duplicate?.id ?? null });
  }

  return NextResponse.json({ success: false, error: "unknown_action" }, { status: 400 });
}
