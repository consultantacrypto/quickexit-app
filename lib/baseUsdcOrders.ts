/**
 * Base USDC order create + fulfill.
 * Reuses listing/package/image/media validations and existing activation helpers.
 * Does not touch Stripe routes or Stripe webhook fulfillment.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createPublicClient, http, type Hash } from "viem";
import { getSupabaseAnonKey, getSupabaseProjectUrl } from "@/lib/supabase/config";
import { resolveListingPackageIdFromRow, validatePersistedSaleIntent } from "@/lib/listingSaleStrategy";
import { publicationLocationFromDetails } from "@/lib/listingLocation";
import {
  getDemandCheckoutPackageId,
  getPackageByPackageId,
  type ListingPackageId,
} from "@/lib/stripePackages";
import {
  DEMAND_STANDARD_PACKAGE_ID,
} from "@/lib/demandLifecycle";
import {
  resolveMediaCheckoutEligibility,
  type MediaPackageId,
} from "@/lib/mediaPricing";
import {
  isMediaCheckoutEnabled,
  parseCheckoutMediaPackage,
  preparePendingMediaOrder,
} from "@/lib/mediaCheckout";
import {
  BLOCKED_ZERO_IMAGES_CODE,
  listingImagesReadyForCheckout,
} from "@/lib/listingPublishImages";
import { activateRow } from "@/lib/stripeWebhookActivation";
import { getExpiryIsoForPackage } from "@/lib/stripePackages";
import { buildDemandActivationPayload } from "@/lib/demandLifecycle";
import {
  loadMediaOrderForFulfillment,
  markMediaOrderPaid,
} from "@/lib/mediaWebhookFulfillment";
import { notifyMediaHqPaidQueued } from "@/lib/notifyMediaHq";
import { notifyListingPromoPayment } from "@/lib/notifyPromoPayment";
import {
  isPaymentLedgerDuplicate,
  optionalUuid,
} from "@/lib/stripePaymentLedger";
import {
  isQuoteExpired,
  quoteExpiresAtIso,
  readBaseUsdcChainConfig,
  resolveFxRateRonPerUsd,
  ronToUsdcUnits,
  type BaseUsdcChainConfig,
} from "@/lib/baseAttribution";
import {
  classifyTxHashReplay,
  findTreasuryUsdcTransfer,
  verifyUsdcPaymentCalldata,
} from "@/lib/baseUsdcVerify";
import { logError, logInfo } from "@/lib/observability";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

export type BaseUsdcOrderRow = {
  id: string;
  order_ref: string;
  email: string;
  user_id: string | null;
  listing_id: string | null;
  demand_id: string | null;
  package_id: string | null;
  media_package_id: string | null;
  media_order_id: string | null;
  amount_ron: number;
  amount_usdc_units: number | string;
  fx_rate_ron_per_usd: number;
  chain_id: number;
  token_address: string;
  treasury_address: string;
  builder_code: string;
  tx_hash: string | null;
  payer_address: string | null;
  status: string;
  quote_expires_at: string;
  verified_at: string | null;
};

export type CreateBaseUsdcOrderInput = {
  type: "listing" | "demand";
  listingId?: string;
  demandId?: string;
  email?: string;
  mediaPackage?: unknown;
  locale?: "ro" | "en";
};

function adminClient(): SupabaseClient {
  const url = getSupabaseProjectUrl();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    throw new Error("missing_service_role");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export async function authenticateCheckoutUser(bearer: string): Promise<
  | { ok: true; userId: string; email: string | null }
  | { ok: false; status: number; error: string }
> {
  let supabaseUrl: string;
  let anonKey: string;
  try {
    supabaseUrl = getSupabaseProjectUrl();
    anonKey = getSupabaseAnonKey();
  } catch {
    return { ok: false, status: 500, error: "Config server incompletă: Supabase." };
  }

  const authSupabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${bearer}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error,
  } = await authSupabase.auth.getUser();
  if (error || !user) {
    return { ok: false, status: 401, error: "Sesiune invalidă. Te rugăm să te autentifici din nou." };
  }
  const email = typeof user.email === "string" && user.email.trim() ? user.email.trim() : null;
  return { ok: true, userId: user.id, email };
}

export function normalizeCheckoutEmail(raw: unknown): string | null {
  const email = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!email || !EMAIL_RE.test(email) || email.length > 254) return null;
  return email;
}

function publicOrderPayload(order: BaseUsdcOrderRow, config: BaseUsdcChainConfig) {
  return {
    orderId: order.id,
    orderRef: order.order_ref,
    email: order.email,
    amountRon: Number(order.amount_ron),
    amountUsdcUnits: String(order.amount_usdc_units),
    fxRateRonPerUsd: Number(order.fx_rate_ron_per_usd),
    quoteExpiresAt: order.quote_expires_at,
    chainId: order.chain_id,
    tokenAddress: order.token_address,
    treasuryAddress: order.treasury_address,
    builderCode: order.builder_code,
    dataSuffix: config.dataSuffix,
    packageId: order.package_id,
    mediaPackageId: order.media_package_id,
    listingId: order.listing_id,
    demandId: order.demand_id,
    status: order.status,
  };
}

export async function createBaseUsdcOrder(params: {
  userId: string;
  sessionEmail: string | null;
  body: CreateBaseUsdcOrderInput;
}): Promise<
  | { ok: true; status: number; payload: ReturnType<typeof publicOrderPayload> }
  | { ok: false; status: number; error: string; code?: string }
> {
  const config = readBaseUsdcChainConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error: "Plata USDC pe Base nu este configurată.",
      code: "base_usdc_disabled",
    };
  }

  const email = normalizeCheckoutEmail(params.body.email) ?? normalizeCheckoutEmail(params.sessionEmail);
  if (!email) {
    return {
      ok: false,
      status: 400,
      error: "Adresa de e-mail este obligatorie înainte de plată.",
      code: "email_required",
    };
  }

  const admin = adminClient();
  const type = params.body.type === "demand" ? "demand" : "listing";
  const locale = params.body.locale === "en" ? "en" : "ro";

  let listingId: string | null = null;
  let demandId: string | null = null;
  let packageId: ListingPackageId | null = null;
  let amountRon = 0;
  let mediaPackageId: MediaPackageId | null = null;
  let mediaOrderId: string | null = null;

  if (type === "listing") {
    listingId = String(params.body.listingId ?? "").trim();
    if (!listingId) {
      return { ok: false, status: 400, error: "Date invalide: listingId este obligatoriu." };
    }

    const mediaPackageParsed = parseCheckoutMediaPackage(params.body.mediaPackage);
    if (mediaPackageParsed === "invalid") {
      return { ok: false, status: 400, error: "Pachet Media invalid.", code: "invalid_media_package" };
    }
    if (mediaPackageParsed && !isMediaCheckoutEnabled()) {
      return {
        ok: false,
        status: 503,
        error: "Checkout-ul Media nu este activ momentan.",
        code: "MEDIA_CHECKOUT_DISABLED",
      };
    }

    const { data: listingRow, error: listingError } = await admin
      .from("listings")
      .select("id, user_id, status, is_seed, sale_strategy, details, exit_price, listing_kind, images")
      .eq("id", listingId)
      .maybeSingle();

    if (listingError || !listingRow) {
      return { ok: false, status: 404, error: "Anunțul nu a fost găsit." };
    }
    if (listingRow.user_id !== params.userId) {
      return { ok: false, status: 403, error: "Nu poți plăti pentru un anunț care nu îți aparține." };
    }
    if (listingRow.is_seed === true) {
      return { ok: false, status: 400, error: "Anunț invalid pentru plată." };
    }
    if (listingRow.status === "active") {
      return { ok: false, status: 409, error: "Anunțul este deja activ. Nu este necesară o nouă plată." };
    }
    if (listingRow.status !== "pending_payment") {
      return { ok: false, status: 409, error: "Anunțul nu este în așteptarea plății." };
    }

    const imagesGate = listingImagesReadyForCheckout(listingRow.listing_kind, listingRow.images);
    if (!imagesGate.ok) {
      return {
        ok: false,
        status: 400,
        error:
          locale === "en"
            ? "Add at least one photo before payment. Checkout cannot start without images."
            : "Adaugă cel puțin o fotografie înainte de plată. Checkout-ul nu poate porni fără imagini.",
        code: BLOCKED_ZERO_IMAGES_CODE,
      };
    }

    packageId = resolveListingPackageIdFromRow(listingRow);
    const saleIntent = validatePersistedSaleIntent(listingRow);
    if (!saleIntent.ok) {
      return { ok: false, status: 400, error: saleIntent.error.message, code: saleIntent.error.code };
    }
    if (!packageId || saleIntent.state.packageId !== packageId) {
      return { ok: false, status: 400, error: "Pachet invalid pentru plată. Te rugăm să reîncerci." };
    }

    const locationCheck = publicationLocationFromDetails(listingRow.details);
    if (!locationCheck.ok) {
      return { ok: false, status: 400, error: locationCheck.error, code: "missing_listing_location" };
    }

    const pkg = getPackageByPackageId(packageId);
    if (!pkg) {
      return { ok: false, status: 400, error: "Pachet invalid pentru plată. Te rugăm să reîncerci." };
    }
    amountRon = pkg.amountRon;

    if (mediaPackageParsed) {
      const eligibility = resolveMediaCheckoutEligibility({
        userId: params.userId,
        mediaPackage: mediaPackageParsed,
        listing: listingRow,
      });
      if (!eligibility.eligible || !eligibility.quote) {
        return {
          ok: false,
          status: 400,
          error: "Anunțul nu este eligibil pentru QuickExit Media.",
          code: eligibility.reason ?? "media_ineligible",
        };
      }
      const prepared = await preparePendingMediaOrder({
        admin,
        listingId,
        userId: params.userId,
        quote: eligibility.quote,
        locale,
      });
      if (!prepared.ok) {
        return {
          ok: false,
          status: prepared.code === "media_already_paid" ? 409 : 500,
          error: prepared.message,
          code: prepared.code,
        };
      }
      mediaPackageId = eligibility.quote.package;
      mediaOrderId = prepared.order.id;
      amountRon += eligibility.quote.amountRon;
    }
  } else {
    demandId = String(params.body.demandId ?? "").trim();
    if (!demandId) {
      return { ok: false, status: 400, error: "Date invalide: demandId este obligatoriu." };
    }
    const { data: demandRow, error: demandError } = await admin
      .from("demands")
      .select("id, buyer_id, status")
      .eq("id", demandId)
      .maybeSingle();
    if (demandError || !demandRow) {
      return { ok: false, status: 404, error: "Cererea nu a fost găsită." };
    }
    if (demandRow.buyer_id !== params.userId) {
      return { ok: false, status: 403, error: "Nu poți plăti pentru o cerere care nu îți aparține." };
    }
    if (demandRow.status === "active") {
      return { ok: false, status: 409, error: "Cererea este deja activă. Nu este necesară o nouă plată." };
    }
    if (demandRow.status !== "pending_payment") {
      return { ok: false, status: 409, error: "Cererea nu este în așteptarea plății." };
    }
    packageId = getDemandCheckoutPackageId();
    const demandPkg = getPackageByPackageId(packageId);
    if (!demandPkg) {
      return { ok: false, status: 400, error: "Pachet invalid pentru plată. Te rugăm să reîncerci." };
    }
    amountRon = demandPkg.amountRon;
  }

  const { data: existingPending } = await admin
    .from("base_usdc_orders")
    .select("*")
    .eq("user_id", params.userId)
    .eq("status", "pending")
    .eq(type === "listing" ? "listing_id" : "demand_id", type === "listing" ? listingId : demandId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (
    existingPending &&
    !isQuoteExpired(String(existingPending.quote_expires_at)) &&
    Number(existingPending.amount_ron) === amountRon &&
    String(existingPending.package_id ?? "") === String(packageId ?? "") &&
    String(existingPending.media_package_id ?? "") === String(mediaPackageId ?? "")
  ) {
    return {
      ok: true,
      status: 200,
      payload: publicOrderPayload(existingPending as BaseUsdcOrderRow, config),
    };
  }

  let fxRate: number;
  try {
    fxRate = await resolveFxRateRonPerUsd();
  } catch {
    return {
      ok: false,
      status: 503,
      error: "Nu am putut bloca cursul RON/USDC. Te rugăm să încerci din nou.",
      code: "fx_rate_unavailable",
    };
  }

  const amountUsdcUnits = ronToUsdcUnits(amountRon, fxRate);
  const orderRef = `qe_base_${crypto.randomUUID()}`;
  const insertRow = {
    order_ref: orderRef,
    email,
    user_id: params.userId,
    listing_id: listingId,
    demand_id: demandId,
    package_id: packageId,
    media_package_id: mediaPackageId,
    media_order_id: mediaOrderId,
    amount_ron: amountRon,
    amount_usdc_units: amountUsdcUnits.toString(),
    fx_rate_ron_per_usd: fxRate,
    chain_id: config.chainId,
    token_address: config.usdcAddress,
    treasury_address: config.treasuryAddress,
    builder_code: config.builderCode,
    status: "pending",
    quote_expires_at: quoteExpiresAtIso(),
  };

  const { data: inserted, error: insertError } = await admin
    .from("base_usdc_orders")
    .insert(insertRow)
    .select("*")
    .single();

  if (insertError || !inserted) {
    logError({
      component: "base_usdc_checkout",
      operation: "order_insert",
      result: "error",
      error_code: "order_insert_failed",
      message: String(insertError?.message ?? "insert failed").slice(0, 200),
    });
    return {
      ok: false,
      status: 500,
      error: "Nu am putut crea comanda USDC. Te rugăm să încerci din nou.",
      code: "order_insert_failed",
    };
  }

  logInfo({
    component: "base_usdc_checkout",
    operation: "order_create",
    result: "ok",
    entity_id: listingId || demandId,
    orderId: inserted.id,
    packageId,
    amount_ron: amountRon,
  });

  return {
    ok: true,
    status: 200,
    payload: publicOrderPayload(inserted as BaseUsdcOrderRow, config),
  };
}

async function recordBaseUsdcPayment(
  admin: SupabaseClient,
  order: BaseUsdcOrderRow,
  paidAtIso: string,
): Promise<{ ok: true; inserted: boolean } | { ok: false }> {
  const sessionKey = `base_usdc:${order.id}`;
  const amountMinor = Math.round(Number(order.amount_ron) * 100);
  const product = order.demand_id ? "demand" : order.media_order_id ? "listing_media" : "listing";
  const row = {
    stripe_checkout_session_id: sessionKey,
    stripe_payment_intent_id: order.tx_hash,
    amount_minor: amountMinor,
    currency: "ron",
    package_id: order.package_id,
    product,
    user_id: optionalUuid(order.user_id),
    listing_id: optionalUuid(order.listing_id),
    demand_id: optionalUuid(order.demand_id),
    media_order_id: optionalUuid(order.media_order_id),
    media_package: order.media_package_id,
    media_amount_minor: null,
    listing_amount_minor: order.listing_id ? amountMinor : null,
    attribution_first: null,
    attribution_last: null,
    heard_from: null,
    heard_from_detail: null,
    paid_at: paidAtIso,
  };

  const { error } = await admin.from("payments").insert(row).select("id").maybeSingle();
  if (error && isPaymentLedgerDuplicate(error)) {
    return { ok: true, inserted: false };
  }
  if (error) {
    logError({
      component: "base_usdc_checkout",
      operation: "payment_ledger",
      result: "error",
      error_code: "payment_ledger_failed",
      entity_id: order.listing_id ?? order.demand_id,
      message: String(error.message ?? "").slice(0, 200),
    });
    return { ok: false };
  }
  return { ok: true, inserted: true };
}

async function fulfillPaidOrder(
  admin: SupabaseClient,
  order: BaseUsdcOrderRow,
): Promise<{ ok: true } | { ok: false; status: number; error: string; code: string }> {
  if (order.listing_id) {
    const { data: listing } = await admin
      .from("listings")
      .select("id, status, title, details")
      .eq("id", order.listing_id)
      .maybeSingle();
    if (!listing) {
      return { ok: false, status: 404, error: "Anunțul nu a fost găsit.", code: "object_not_found" };
    }
    if (listing.status !== "active") {
      const pkg = order.package_id ? getPackageByPackageId(order.package_id) : null;
      const expiresAt = pkg ? getExpiryIsoForPackage(pkg) : null;
      const updateError = await activateRow(
        admin,
        "listings",
        order.listing_id,
        expiresAt,
        "[base-usdc/verify]",
      );
      if (updateError && updateError.code !== "zero_row_update") {
        return { ok: false, status: 500, error: "Nu am putut activa anunțul.", code: "activation_failed" };
      }
    }

    if (order.media_order_id) {
      const mediaOrder = await loadMediaOrderForFulfillment(admin, order.media_order_id);
      if (mediaOrder && mediaOrder.payment_status !== "paid") {
        const paid = await markMediaOrderPaid({
          admin,
          mediaOrderId: order.media_order_id,
          paymentIntentId: order.tx_hash,
        });
        if (!paid.ok) {
          return {
            ok: false,
            status: 500,
            error: "Anunțul a fost activat, dar comanda Media nu a putut fi confirmată.",
            code: "media_fulfillment_failed",
          };
        }
        if (paid.outcome === "updated") {
          try {
            await notifyMediaHqPaidQueued({
              newlyPaid: true,
              editorialStatus: "queued",
              payload: {
                mediaOrderId: order.media_order_id,
                listingId: order.listing_id,
                listingTitle: String(listing.title ?? "Anunț QuickExit"),
                package: String(mediaOrder.package ?? order.media_package_id ?? ""),
                amountRon: Number(mediaOrder.amount_ron ?? 0),
                listingValueEur: Number(mediaOrder.listing_value_eur_snapshot ?? 0),
                valueTier: String(mediaOrder.value_tier ?? ""),
                paidAt: new Date().toISOString(),
                locale: mediaOrder.locale ?? null,
                source: mediaOrder.source ?? "publish_checkout",
                editorialStatus: "queued",
              },
            });
          } catch {
            // Best-effort HQ notify.
          }
        }
      }
    }
  }

  if (order.demand_id) {
    const { data: demand } = await admin
      .from("demands")
      .select("id, status, buyer_id")
      .eq("id", order.demand_id)
      .maybeSingle();
    if (!demand) {
      return { ok: false, status: 404, error: "Cererea nu a fost găsită.", code: "object_not_found" };
    }
    if (demand.status !== "active") {
      const pkg = getPackageByPackageId(order.package_id || DEMAND_STANDARD_PACKAGE_ID);
      const expiresAt = pkg ? getExpiryIsoForPackage(pkg) : null;
      let buyerVerified = false;
      if (demand.buyer_id) {
        const { data: profile } = await admin
          .from("profiles")
          .select("kyc_status")
          .eq("id", demand.buyer_id)
          .maybeSingle();
        buyerVerified =
          String((profile as { kyc_status?: string } | null)?.kyc_status ?? "")
            .trim()
            .toLowerCase() === "verified";
      }
      const extraPayload = {
        ...buildDemandActivationPayload({
          expiresAt,
          packageId: order.package_id,
          buyerVerified,
        }),
        package_id: order.package_id,
        buyer_verified: buyerVerified,
      };
      const updateError = await activateRow(
        admin,
        "demands",
        order.demand_id,
        expiresAt,
        "[base-usdc/verify]",
        extraPayload,
      );
      if (updateError && updateError.code !== "zero_row_update") {
        return { ok: false, status: 500, error: "Nu am putut activa cererea.", code: "activation_failed" };
      }
    }
  }

  return { ok: true };
}

export async function verifyBaseUsdcOrder(params: {
  userId: string;
  orderId: string;
  txHash: string;
}): Promise<
  | { ok: true; status: number; payload: Record<string, unknown> }
  | { ok: false; status: number; error: string; code?: string }
> {
  const config = readBaseUsdcChainConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error: "Plata USDC pe Base nu este configurată.",
      code: "base_usdc_disabled",
    };
  }

  const orderId = String(params.orderId ?? "").trim();
  const txHash = String(params.txHash ?? "").trim();
  if (!orderId) {
    return { ok: false, status: 400, error: "order_id este obligatoriu.", code: "missing_order_id" };
  }
  if (!TX_HASH_RE.test(txHash)) {
    return { ok: false, status: 400, error: "txHash invalid.", code: "invalid_tx_hash" };
  }

  const admin = adminClient();
  const { data: order, error: orderError } = await admin
    .from("base_usdc_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (orderError || !order) {
    return { ok: false, status: 404, error: "Comanda nu a fost găsită.", code: "order_not_found" };
  }
  if (order.user_id !== params.userId) {
    return { ok: false, status: 403, error: "Nu poți confirma o comandă care nu îți aparține." };
  }

  const { data: existingTx } = await admin
    .from("base_usdc_orders")
    .select("id")
    .eq("tx_hash", txHash.toLowerCase())
    .maybeSingle();

  const replay = classifyTxHashReplay({
    orderId: order.id,
    orderStatus: order.status,
    orderTxHash: order.tx_hash,
    incomingTxHash: txHash,
    existingOrderIdForTx: existingTx?.id ?? null,
  });

  if (replay.action === "reject") {
    return {
      ok: false,
      status: 409,
      error: "Această tranzacție nu poate fi folosită pentru comanda curentă.",
      code: replay.code,
    };
  }

  if (replay.action === "idempotent") {
    const fulfilled = await fulfillPaidOrder(admin, order as BaseUsdcOrderRow);
    if (!fulfilled.ok) return fulfilled;
    return {
      ok: true,
      status: 200,
      payload: { ok: true, idempotent: true, orderId: order.id, status: "paid" },
    };
  }

  if (isQuoteExpired(String(order.quote_expires_at)) && order.status === "pending") {
    // Payment may still land after the lock; fulfillment continues if the chain tx is valid.
    logInfo({
      component: "base_usdc_checkout",
      operation: "quote_expired_verify",
      result: "info",
      entity_id: order.listing_id ?? order.demand_id,
      orderId: order.id,
    });
  }

  const client = createPublicClient({
    chain: config.chain,
    transport: http(config.rpcUrl),
  });

  let receipt;
  let tx;
  try {
    [receipt, tx] = await Promise.all([
      client.getTransactionReceipt({ hash: txHash as Hash }),
      client.getTransaction({ hash: txHash as Hash }),
    ]);
  } catch {
    return {
      ok: false,
      status: 409,
      error: "Tranzacția nu a fost găsită încă pe Base. Așteaptă confirmarea și reîncearcă.",
      code: "tx_not_found",
    };
  }

  if (receipt.status !== "success") {
    return { ok: false, status: 400, error: "Tranzacția a eșuat onchain.", code: "tx_failed" };
  }
  const txChainId = "chainId" in tx ? tx.chainId : undefined;
  if (typeof txChainId === "number" && txChainId !== config.chainId) {
    return { ok: false, status: 400, error: "Tranzacția nu este pe rețeaua Base configurată.", code: "wrong_chain" };
  }

  const calldata = verifyUsdcPaymentCalldata({
    txTo: tx.to,
    txInput: tx.input,
    tokenAddress: order.token_address,
    dataSuffix: config.dataSuffix,
    builderCode: order.builder_code,
  });
  if (!calldata.ok) {
    return {
      ok: false,
      status: 400,
      error: "Tranzacția nu corespunde plății USDC atribuite QuickExit.",
      code: calldata.code,
    };
  }

  const expectedAmount = BigInt(String(order.amount_usdc_units));
  const transfer = findTreasuryUsdcTransfer({
    receipt,
    tokenAddress: order.token_address,
    treasuryAddress: order.treasury_address,
    expectedAmount,
  });
  if (!transfer.ok) {
    return {
      ok: false,
      status: 400,
      error: "Transferul USDC către trezorerie nu a putut fi confirmat.",
      code: transfer.code,
    };
  }

  const paidAtIso = new Date().toISOString();
  const { data: updated, error: updateError } = await admin
    .from("base_usdc_orders")
    .update({
      status: "paid",
      tx_hash: txHash.toLowerCase(),
      payer_address: transfer.from,
      verified_at: paidAtIso,
      updated_at: paidAtIso,
    })
    .eq("id", order.id)
    .eq("status", "pending")
    .select("*")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "23505" || /duplicate key/i.test(String(updateError.message ?? ""))) {
      return {
        ok: false,
        status: 409,
        error: "Această tranzacție a fost deja folosită.",
        code: "tx_hash_replay",
      };
    }
    return { ok: false, status: 500, error: "Nu am putut marca plata.", code: "order_update_failed" };
  }

  const paidOrder = (updated ?? {
    ...order,
    status: "paid",
    tx_hash: txHash.toLowerCase(),
    payer_address: transfer.from,
  }) as BaseUsdcOrderRow;

  if (!updated) {
    const { data: raced } = await admin
      .from("base_usdc_orders")
      .select("*")
      .eq("id", order.id)
      .maybeSingle();
    if (raced?.status === "paid" && String(raced.tx_hash ?? "").toLowerCase() === txHash.toLowerCase()) {
      const fulfilled = await fulfillPaidOrder(admin, raced as BaseUsdcOrderRow);
      if (!fulfilled.ok) return fulfilled;
      return {
        ok: true,
        status: 200,
        payload: { ok: true, idempotent: true, orderId: order.id, status: "paid" },
      };
    }
    return { ok: false, status: 409, error: "Comanda nu mai este în așteptare.", code: "order_not_pending" };
  }

  const ledger = await recordBaseUsdcPayment(admin, paidOrder, paidAtIso);
  if (!ledger.ok) {
    return { ok: false, status: 500, error: "Eroare înregistrare plată.", code: "payment_ledger_failed" };
  }

  const fulfilled = await fulfillPaidOrder(admin, paidOrder);
  if (!fulfilled.ok) return fulfilled;

  if (paidOrder.listing_id && ledger.inserted) {
    try {
      const { data: listing } = await admin
        .from("listings")
        .select("title")
        .eq("id", paidOrder.listing_id)
        .maybeSingle();
      await notifyListingPromoPayment({
        admin,
        paymentInserted: true,
        sessionId: `base_usdc:${paidOrder.id}`,
        paymentIntentId: paidOrder.tx_hash,
        listingId: paidOrder.listing_id,
        title: String(listing?.title ?? ""),
        packageId: paidOrder.package_id,
        amountMinor: Math.round(Number(paidOrder.amount_ron) * 100),
        currency: "ron",
        paidAtIso,
        locale: null,
        eventId: paidOrder.order_ref,
      });
    } catch {
      // Promo notify must never fail fulfillment.
    }
  }

  logInfo({
    component: "base_usdc_checkout",
    operation: "verify",
    result: "ok",
    entity_id: paidOrder.listing_id ?? paidOrder.demand_id,
    orderId: paidOrder.id,
  });

  return {
    ok: true,
    status: 200,
    payload: {
      ok: true,
      orderId: paidOrder.id,
      status: "paid",
      listingId: paidOrder.listing_id,
      demandId: paidOrder.demand_id,
      txHash: paidOrder.tx_hash,
    },
  };
}
