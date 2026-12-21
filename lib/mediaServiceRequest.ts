import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getClientIp } from "@/lib/evaluateSafety";
import { normalizePhone } from "@/lib/financingLead";
import {
  isMediaServiceAssetType,
  isMediaServicePackageId,
  parseEstimatedValueEur,
  type MediaServiceAssetType,
  type MediaServicePackageId,
} from "@/lib/media-packages";
import {
  MEDIA_SERVICE_MANUAL_FALLBACK_URL,
  expectedAmountRon,
  isMediaServicePaymentMethod,
  type MediaServiceAssetIntake,
  type MediaServicePaymentMethod,
} from "@/lib/mediaServiceCommercial";

export const MAX_MEDIA_SERVICE_BODY_BYTES = 8_192;
export const MEDIA_SERVICE_LEAD_SUCCESS_MESSAGE = "Te contactăm în cel mult 24h";

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const LISTING_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const QE_HOSTS = new Set(["quickexit.ro", "www.quickexit.ro"]);

type RateBucket = { count: number; resetAt: number };
const rateLimitStore = new Map<string, RateBucket>();

export type MediaServiceSource = "qe_user" | "cold_lead" | "utm";
export type MediaServiceIntent = "order" | "quote";

export type MediaServiceRequestInput = {
  name: string;
  phone: string;
  whatsapp: string;
  email: string | null;
  package: MediaServicePackageId;
  assetType: MediaServiceAssetType;
  estimatedValueEur: number | null;
  listingUrl: string;
  listingId: string | null;
  source: MediaServiceSource;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  message: string | null;
  gdprConsent: true;
  intent: MediaServiceIntent;
  paymentMethod: MediaServicePaymentMethod;
  assetIntake: MediaServiceAssetIntake;
  assetNotes: string | null;
};

export type ValidateMediaServiceResult =
  | { ok: true; data: MediaServiceRequestInput; honeypotTriggered: false }
  | { ok: true; honeypotTriggered: true }
  | { ok: false; status: number; error_code: string; message: string };

export { getClientIp };

export function resetMediaServiceRateLimitForTests(): void {
  rateLimitStore.clear();
}

export function checkMediaServiceRateLimit(ip: string): { allowed: true } | { allowed: false } {
  const now = Date.now();
  const bucket = rateLimitStore.get(ip);

  if (!bucket || now >= bucket.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false };
  }

  bucket.count += 1;
  return { allowed: true };
}

export function createMediaServiceClient(): SupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function normalizeRoPhone(raw: unknown): string | null {
  const normalized = normalizePhone(raw);
  if (!normalized) return null;
  if (!/^\+40\d{9}$/.test(normalized)) return null;
  return normalized;
}

export function isListingUuid(value: unknown): value is string {
  return typeof value === "string" && LISTING_ID_RE.test(value.trim());
}

function trimText(value: unknown, maxLen: number): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  return text.slice(0, maxLen);
}

function hostMatches(hostname: string, allowed: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === allowed || host.endsWith(`.${allowed}`);
}

export function parseListingUrl(raw: unknown): {
  url: string;
  listingId: string | null;
  isQuickExit: boolean;
} | null {
  const text = trimText(raw, 500);
  if (!text) return null;

  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;

  const host = parsed.hostname.toLowerCase();
  const isQuickExit = [...QE_HOSTS].some((allowed) => hostMatches(host, allowed));

  let listingId: string | null = null;
  if (isQuickExit) {
    const match = parsed.pathname.match(/\/anunt\/([0-9a-f-]{36})/i);
    if (match?.[1] && isListingUuid(match[1])) listingId = match[1].toLowerCase();
  }

  return { url: parsed.toString(), listingId, isQuickExit };
}

function parseUtm(value: unknown): string | null {
  return trimText(value, 120);
}

function resolveSource(input: {
  listingId: string | null;
  isQuickExitListing: boolean;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
}): MediaServiceSource {
  if (input.utmSource || input.utmMedium || input.utmCampaign) return "utm";
  if (input.listingId || input.isQuickExitListing) return "qe_user";
  return "cold_lead";
}

export function validateMediaServiceRequestBody(raw: unknown): ValidateMediaServiceResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, status: 400, error_code: "validation_error", message: "Date invalide." };
  }

  const body = raw as Record<string, unknown>;
  const honeypot = trimText(body.website ?? body.company_website, 200);
  if (honeypot) {
    return { ok: true, honeypotTriggered: true };
  }

  const name = trimText(body.name, 120);
  if (!name || name.length < 2) {
    return { ok: false, status: 400, error_code: "validation_error", message: "Introdu numele." };
  }

  const phone = normalizeRoPhone(body.phone);
  if (!phone) {
    return {
      ok: false,
      status: 400,
      error_code: "invalid_phone",
      message: "Introdu un număr de telefon din România, în format +40.",
    };
  }

  const sameWhatsapp = body.whatsappSameAsPhone === true || body.whatsapp_same_as_phone === true;
  const whatsapp = sameWhatsapp ? phone : normalizeRoPhone(body.whatsapp);
  if (!whatsapp) {
    return {
      ok: false,
      status: 400,
      error_code: "invalid_whatsapp",
      message: "Introdu un număr WhatsApp din România, în format +40.",
    };
  }

  const emailRaw = trimText(body.email, 160);
  let email: string | null = null;
  if (emailRaw) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      return { ok: false, status: 400, error_code: "validation_error", message: "Email invalid." };
    }
    email = emailRaw.toLowerCase();
  }

  if (!isMediaServicePackageId(body.package)) {
    return { ok: false, status: 400, error_code: "validation_error", message: "Alege un pachet." };
  }

  if (!isMediaServiceAssetType(body.assetType ?? body.asset_type)) {
    return { ok: false, status: 400, error_code: "validation_error", message: "Alege tipul de activ." };
  }

  const estimatedValueEur = parseEstimatedValueEur(
    body.estimatedValueEur ?? body.estimated_value_eur,
  );
  if (
    (body.estimatedValueEur ?? body.estimated_value_eur) !== undefined &&
    (body.estimatedValueEur ?? body.estimated_value_eur) !== null &&
    String(body.estimatedValueEur ?? body.estimated_value_eur).trim() !== "" &&
    estimatedValueEur === null
  ) {
    return {
      ok: false,
      status: 400,
      error_code: "validation_error",
      message: "Valoarea estimată trebuie să fie un număr în euro.",
    };
  }

  const assetNotes = trimText(body.assetNotes ?? body.asset_notes, 2000);
  const wantsManualFallback =
    body.manualFallback === true ||
    body.manual_fallback === true ||
    body.assetIntake === "manual_fallback" ||
    body.asset_intake === "manual_fallback";

  const listing = parseListingUrl(body.listingUrl ?? body.listing_url);
  if (!listing && !wantsManualFallback) {
    return {
      ok: false,
      status: 400,
      error_code: "validation_error",
      message: "Introdu un link valid către anunț sau folosește fallback-ul manual.",
    };
  }
  if (wantsManualFallback && (!assetNotes || assetNotes.length < 20)) {
    return {
      ok: false,
      status: 400,
      error_code: "validation_error",
      message: "Descrie activul în cel puțin 20 de caractere pentru fallback-ul manual.",
    };
  }

  const listingIdRaw = trimText(body.listingId ?? body.listing_id, 36);
  const listingId =
    (listingIdRaw && isListingUuid(listingIdRaw) ? listingIdRaw.toLowerCase() : null) ??
    listing?.listingId ??
    null;
  const assetIntake: MediaServiceAssetIntake = listing ? "listing_url" : "manual_fallback";
  const listingUrl = listing?.url ?? MEDIA_SERVICE_MANUAL_FALLBACK_URL;

  if (body.gdprConsent !== true && body.gdpr_consent !== true) {
    return {
      ok: false,
      status: 400,
      error_code: "gdpr_required",
      message: "Trebuie să accepți prelucrarea datelor.",
    };
  }

  const intent: MediaServiceIntent =
    body.intent === "quote" || body.package === "custom" ? "quote" : "order";

  const paymentMethodRaw = body.paymentMethod ?? body.payment_method ?? "lead";
  const paymentMethod: MediaServicePaymentMethod = isMediaServicePaymentMethod(paymentMethodRaw)
    ? paymentMethodRaw
    : "lead";

  const utmSource = parseUtm(body.utmSource ?? body.utm_source);
  const utmMedium = parseUtm(body.utmMedium ?? body.utm_medium);
  const utmCampaign = parseUtm(body.utmCampaign ?? body.utm_campaign);
  const utmContent = parseUtm(body.utmContent ?? body.utm_content);
  const utmTerm = parseUtm(body.utmTerm ?? body.utm_term);

  return {
    ok: true,
    honeypotTriggered: false,
    data: {
      name,
      phone,
      whatsapp,
      email,
      package: body.package,
      assetType: (body.assetType ?? body.asset_type) as MediaServiceAssetType,
      estimatedValueEur,
      listingUrl,
      listingId,
      source: resolveSource({
        listingId,
        isQuickExitListing: Boolean(listing?.isQuickExit),
        utmSource,
        utmMedium,
        utmCampaign,
      }),
      utmSource,
      utmMedium,
      utmCampaign,
      utmContent,
      utmTerm,
      message: trimText(body.message, 2000),
      gdprConsent: true,
      intent,
      paymentMethod,
      assetIntake,
      assetNotes,
    },
  };
}

export function buildMediaServiceInsertRow(data: MediaServiceRequestInput) {
  return {
    name: data.name,
    phone: data.phone,
    whatsapp: data.whatsapp,
    email: data.email,
    package: data.package,
    asset_type: data.assetType,
    estimated_value_eur: data.estimatedValueEur,
    listing_url: data.listingUrl,
    listing_id: data.listingId,
    source: data.source,
    utm_source: data.utmSource,
    utm_medium: data.utmMedium,
    utm_campaign: data.utmCampaign,
    utm_content: data.utmContent,
    utm_term: data.utmTerm,
    message: data.message,
    gdpr_consent: data.gdprConsent,
    status: "nou",
    intent: data.intent,
    payment_method: data.paymentMethod,
    payment_status:
      data.paymentMethod === "bank_transfer"
        ? ("awaiting_bank_transfer" as const)
        : ("unpaid" as const),
    fulfillment_status: "blocked" as const,
    amount_ron: expectedAmountRon(data.package),
    currency: "ron" as const,
    owner_notify_status: "pending" as const,
    customer_notify_status: data.email ? ("pending" as const) : ("skipped_no_email" as const),
    asset_intake: data.assetIntake,
    asset_notes: data.assetNotes,
    conversion_token_hash: null as string | null,
  };
}
