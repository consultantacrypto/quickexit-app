import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { MediaServiceStore } from "@/lib/mediaServiceStore";

export const MEDIA_SERVICE_CONVERSION_STORAGE_KEY = "qe_media_service_conversion";

export type MediaServiceConversionClaim = {
  requestId: string;
  conversionToken: string;
};

export function createMediaServiceConversionToken(): string {
  return randomBytes(24).toString("hex");
}

export function hashMediaServiceConversionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function conversionTokensMatch(token: string, hash: string | null | undefined): boolean {
  if (!token || !hash) return false;
  const incoming = Buffer.from(hashMediaServiceConversionToken(token), "hex");
  const stored = Buffer.from(hash, "hex");
  if (incoming.length !== stored.length) return false;
  return timingSafeEqual(incoming, stored);
}

export function urlCannotConfirmPayment(search: string | URLSearchParams): boolean {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  // URL flags are never sufficient proof of payment.
  void params.get("checkout");
  void params.get("session_id");
  void params.get("order");
  void params.get("requestId");
  return true;
}

export async function readServerVerifiedConversionState(params: {
  store: MediaServiceStore;
  requestId: string;
  conversionToken: string;
}): Promise<
  | {
      ok: true;
      paid: boolean;
      delivered: boolean;
      packageId: string;
      paymentMethod: string;
      orderRef: string;
    }
  | { ok: false; status: number; error: string }
> {
  const requestId = params.requestId.trim();
  const token = params.conversionToken.trim();
  if (!requestId || !token) {
    return { ok: false, status: 400, error: "conversion_credentials_required" };
  }
  const row = await params.store.findById(requestId);
  if (!row || !conversionTokensMatch(token, row.conversion_token_hash)) {
    return { ok: false, status: 404, error: "not_found" };
  }
  return {
    ok: true,
    paid: row.payment_status === "paid",
    delivered: row.fulfillment_status === "delivered",
    packageId: row.package,
    paymentMethod: row.payment_method,
    orderRef: row.id,
  };
}

export async function recordServerConversionEvent(params: {
  store: MediaServiceStore;
  requestId: string;
  eventName: "payment_confirmed" | "order_delivered";
}): Promise<{ recorded: boolean; duplicate: boolean }> {
  return params.store.recordConversionEvent(params.requestId, params.eventName);
}
