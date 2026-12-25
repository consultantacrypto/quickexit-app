import { NextRequest, NextResponse } from "next/server";
import { isSameOriginMutationRequest } from "@/lib/listingInquiry";
import {
  readServerVerifiedConversionState,
  recordServerConversionEvent,
} from "@/lib/mediaServiceConversion";
import { resolveMediaServiceStore, type MediaServiceStore } from "@/lib/mediaServiceStore";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleMediaServiceConversionStatus(req);
}

export async function handleMediaServiceConversionStatus(
  req: NextRequest,
  deps?: { store?: MediaServiceStore | null; skipOriginCheck?: boolean },
) {
  if (!deps?.skipOriginCheck && !isSameOriginMutationRequest(req.headers)) {
    return NextResponse.json({ success: false, error: "origin_rejected" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, error: "invalid_json" }, { status: 400 });
  }

  const store = resolveMediaServiceStore(deps?.store);
  if (!store) {
    return NextResponse.json({ success: false, error: "store_unavailable" }, { status: 500 });
  }

  const state = await readServerVerifiedConversionState({
    store,
    requestId: String(body.requestId ?? body.request_id ?? ""),
    conversionToken: String(body.conversionToken ?? body.conversion_token ?? ""),
  });
  if (!state.ok) {
    return NextResponse.json({ success: false, error: state.error }, { status: state.status });
  }

  let paymentConfirmed = false;
  let orderDelivered = false;
  if (state.paid) {
    const recorded = await recordServerConversionEvent({
      store,
      requestId: state.orderRef,
      eventName: "payment_confirmed",
    });
    paymentConfirmed = recorded.recorded || recorded.duplicate;
  }
  if (state.delivered) {
    const recorded = await recordServerConversionEvent({
      store,
      requestId: state.orderRef,
      eventName: "order_delivered",
    });
    orderDelivered = recorded.recorded || recorded.duplicate;
  }

  return NextResponse.json({
    success: true,
    paid: state.paid,
    delivered: state.delivered,
    payment_confirmed: state.paid && paymentConfirmed,
    order_delivered: state.delivered && orderDelivered,
    package_id: state.packageId,
    payment_method: state.paymentMethod,
    order_ref: state.orderRef,
  });
}
