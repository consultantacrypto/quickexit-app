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
import { resolveMediaServiceStore } from "@/lib/mediaServiceStore";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(status: number, error: string, error_code = "server_error") {
  return NextResponse.json(
    { success: false, error, error_code },
    { status, headers: NO_STORE },
  );
}

export async function PATCH(req: NextRequest) {
  const auth = await assertHqAdminFromBearer(extractBearerToken(req));
  if (!auth.ok) {
    return jsonError(
      auth.status,
      auth.error,
      auth.status === 403 ? "forbidden" : "auth_required",
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError(400, "Body JSON invalid.", "validation_error");
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim() : "";
  if (!id || !action) {
    return jsonError(400, "id și action sunt obligatorii.", "validation_error");
  }

  const store = resolveMediaServiceStore();
  if (!store) return jsonError(500, "Store indisponibil.");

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
    return NextResponse.json({ success: true, request: updated }, { headers: NO_STORE });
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
    if (!delivered.ok) return jsonError(409, delivered.code, delivered.code);
    const updated = await store.update(id, {
      fulfillment_status: delivered.row.fulfillment_status,
      delivered_at: delivered.row.delivered_at,
      status: delivered.row.status,
    });
    return NextResponse.json({ success: true, request: updated }, { headers: NO_STORE });
  }

  return jsonError(400, "Acțiune necunoscută.", "validation_error");
}
