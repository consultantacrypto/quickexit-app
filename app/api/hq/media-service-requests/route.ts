import { NextRequest, NextResponse } from "next/server";
import {
  assertHqAdminFromBearer,
  extractBearerToken,
} from "@/lib/hqAdminAuth";
import {
  confirmBankTransferPayment,
  markMediaServiceDelivered,
  startMediaServiceProduction,
} from "@/lib/mediaServiceCommercial";
import { recordServerConversionEvent } from "@/lib/mediaServiceConversion";
import {
  publicNotifyRecoveryView,
  retryFailedMediaServiceNotifications,
} from "@/lib/mediaServiceNotify";
import { resolveMediaServiceStore, type MediaServiceStore } from "@/lib/mediaServiceStore";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export type HqMediaServiceDeps = {
  store?: MediaServiceStore | null;
  auth?: { ok: true; userEmail: string } | { ok: false; status: number; error: string };
};

function jsonError(status: number, error: string, error_code = "server_error") {
  return NextResponse.json(
    { success: false, error, error_code },
    { status, headers: NO_STORE },
  );
}

async function resolveAuth(req: NextRequest, deps?: HqMediaServiceDeps) {
  if (deps?.auth) return deps.auth;
  return assertHqAdminFromBearer(extractBearerToken(req));
}

export async function GET(req: NextRequest) {
  return handleHqMediaServiceRequests(req);
}

export async function PATCH(req: NextRequest) {
  return handleHqMediaServiceRequests(req);
}

export async function handleHqMediaServiceRequests(
  req: NextRequest,
  deps?: HqMediaServiceDeps,
) {
  const auth = await resolveAuth(req, deps);
  if (!auth.ok) {
    return jsonError(
      auth.status,
      auth.error,
      auth.status === 403 ? "forbidden" : "auth_required",
    );
  }

  const store = resolveMediaServiceStore(deps?.store);
  if (!store) return jsonError(500, "Store indisponibil.");

  if (req.method === "GET") {
    const queue = await store.listNotifyRecoveryQueue();
    return NextResponse.json(
      {
        success: true,
        failed_notifications: queue.map(publicNotifyRecoveryView),
      },
      { headers: NO_STORE },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "Body JSON invalid.", "validation_error");
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  if (action === "retry_notifications") {
    const result = await retryFailedMediaServiceNotifications(store);
    return NextResponse.json({ success: true, ...result }, { headers: NO_STORE });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id || !action) {
    return jsonError(400, "id și action sunt obligatorii.", "validation_error");
  }

  const row = await store.findById(id);
  if (!row) return jsonError(404, "Cererea nu există.", "not_found");

  const nowIso = new Date().toISOString();
  const lifecycle = {
    id: row.id,
    package: row.package,
    status: row.status,
    payment_method: row.payment_method,
    payment_status: row.payment_status,
    fulfillment_status: row.fulfillment_status,
    amount_ron: row.amount_ron,
    currency: row.currency,
    stripe_checkout_session_id: row.stripe_checkout_session_id,
    stripe_payment_intent_id: row.stripe_payment_intent_id,
    paid_at: row.paid_at,
    cancelled_at: row.cancelled_at,
    delivered_at: row.delivered_at,
    op_confirmed_at: row.op_confirmed_at,
    op_confirmed_by: row.op_confirmed_by,
  };

  if (action === "confirm_bank_transfer") {
    const confirmed = confirmBankTransferPayment({
      row: lifecycle,
      confirmedBy: auth.userEmail,
      nowIso,
    });
    if (!confirmed.ok) {
      return jsonError(409, confirmed.code, confirmed.code);
    }
    const updated = await store.update(id, {
      payment_status: confirmed.row.payment_status,
      fulfillment_status: confirmed.row.fulfillment_status,
      paid_at: confirmed.row.paid_at,
      op_confirmed_at: confirmed.row.op_confirmed_at,
      op_confirmed_by: confirmed.row.op_confirmed_by,
      status: "platit",
    });
    const conversion = await recordServerConversionEvent({
      store,
      requestId: id,
      eventName: "payment_confirmed",
    });
    const { grantListingEntitlementIfPaid } = await import(
      "@/lib/mediaServiceListingEntitlementStore"
    );
    const entitlement = await grantListingEntitlementIfPaid({
      requestId: id,
      mediaPackage: row.package,
      paymentStatus: "paid",
    });
    return NextResponse.json(
      { success: true, request: updated, conversion, entitlement },
      { headers: NO_STORE },
    );
  }

  if (action === "start_production") {
    const started = startMediaServiceProduction(lifecycle);
    if (!started.ok) return jsonError(409, started.code, started.code);
    const updated = await store.update(id, {
      fulfillment_status: started.row.fulfillment_status,
      status: started.row.status,
    });
    return NextResponse.json({ success: true, request: updated }, { headers: NO_STORE });
  }

  if (action === "mark_delivered") {
    const delivered = markMediaServiceDelivered({ row: lifecycle, nowIso });
    if (!delivered.ok) {
      if (delivered.code === "already_delivered") {
        const conversion = await recordServerConversionEvent({
          store,
          requestId: id,
          eventName: "order_delivered",
        });
        return NextResponse.json(
          {
            success: true,
            idempotent: true,
            request: row,
            conversion,
            order_delivered: true,
          },
          { headers: NO_STORE },
        );
      }
      return jsonError(409, delivered.code, delivered.code);
    }
    const updated = await store.update(id, {
      fulfillment_status: delivered.row.fulfillment_status,
      delivered_at: delivered.row.delivered_at,
      status: delivered.row.status,
    });
    const conversion = await recordServerConversionEvent({
      store,
      requestId: id,
      eventName: "order_delivered",
    });
    return NextResponse.json(
      {
        success: true,
        request: updated,
        conversion,
        order_delivered: conversion.recorded,
      },
      { headers: NO_STORE },
    );
  }

  return jsonError(400, "Acțiune necunoscută.", "validation_error");
}
