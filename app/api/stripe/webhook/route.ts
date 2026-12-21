import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  activateRow,
  extractCheckoutIds,
  loadNormalizedCheckoutLineItems,
  resolveActivationPlan,
} from "@/lib/stripeWebhookActivation";
import {
  CANONICAL_STRIPE_WEBHOOK_URL,
  assertListingSaleIntentForFulfillment,
  classifyAlreadyActiveFulfillment,
  classifyCheckoutSessionContract,
  classifyLostActivationRace,
  classifyPaidSessionAmount,
  expectedMinorAmountForPriceId,
  listingFulfillmentHttpStatus,
  listingPriceMatchesPaidPrice,
  mergeStripeFulfillmentIntoDetails,
  parseCheckoutObjectType,
  storedCheckoutSessionId,
  type ListingFulfillmentFailureCode,
  type StripeFulfillmentRecord,
} from "@/lib/stripeListingFulfillment";
import { resolveListingPackageIdFromRow } from "@/lib/listingSaleStrategy";
import { getPriceIdForPackageId } from "@/lib/stripePackages";
import { listingImagesReadyForCheckout } from "@/lib/listingPublishImages";
import {
  classifyCombinedPaidSessionAmount,
  classifyListingLineItems,
  classifyMediaOrderForAsyncFailure,
  classifyMediaOrderForPaidFulfillment,
  classifyUnexpectedMediaStructure,
  extractMediaOrderIdFromMetadata,
  extractMediaPackageFromMetadata,
  isAsyncPaymentFailedEvent,
  isCombinedCheckoutFulfillmentEvent,
  loadMediaOrderForFulfillment,
  markMediaOrderFailedFromAsync,
  markMediaOrderPaid,
  normalizeStripeLineItems,
  shouldRejectTestModeEvent,
} from "@/lib/mediaWebhookFulfillment";
import { notifyMediaHqPaidQueued } from "@/lib/notifyMediaHq";
import { notifyListingPromoPayment } from "@/lib/notifyPromoPayment";
import {
  buildPaymentLedgerRow,
  paidAtIsoFromStripeEvent,
  recordStripeCheckoutPayment,
} from "@/lib/stripePaymentLedger";
import {
  captureException,
  captureMessage,
  correlationFromStripeMetadata,
  logError,
  logInfo,
  logWarn,
} from "@/lib/observability";
import {
  DEALER_CHECKOUT_TYPE,
  classifyDealerWebhookSession,
} from "@/lib/dealerSubscription";
import {
  handleMediaServiceStripeEvent,
  isMediaServiceCheckoutSession,
} from "@/lib/mediaServiceWebhook";
import {
  createSupabaseMediaServiceStore,
  resolveMediaServiceStore,
  type MediaServiceStore,
} from "@/lib/mediaServiceStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type StripeWebhookDeps = {
  supabase?: SupabaseClient;
  fetchImpl?: typeof fetch;
  mediaServiceStore?: MediaServiceStore;
};

export async function POST(req: Request) {
  return handleStripeWebhookRequest(req);
}

function fail(
  code: ListingFulfillmentFailureCode,
  log: Record<string, unknown>,
) {
  const status = listingFulfillmentHttpStatus(code);
  const correlationId =
    typeof log.correlationId === "string" ? log.correlationId : null;

  logError({
    component: "stripe_webhook",
    operation: "fulfillment_reject",
    result: status === 200 ? "skip" : "error",
    error_code: code,
    correlation_id: correlationId,
    entity_id:
      typeof log.listingId === "string"
        ? log.listingId
        : typeof log.demandId === "string"
          ? log.demandId
          : typeof log.mediaOrderId === "string"
            ? log.mediaOrderId
            : null,
    httpStatus: status,
    eventId: log.eventId ?? null,
    sessionId: log.sessionId ?? null,
    eventType: log.eventType ?? log.type ?? null,
  });

  // Soft skips (idempotent / test_mode) stay in logs only — no Sentry flood.
  if (status !== 200) {
    captureMessage(`stripe.webhook.fulfillment_rejected:${code}`, {
      component: "stripe_webhook",
      operation: "fulfillment_reject",
      error_code: code,
      correlation_id: correlationId,
      tags: {
        http_status: status,
        event_type: String(log.eventType ?? log.type ?? "unknown"),
        livemode:
          typeof log.livemode === "boolean" ? String(log.livemode) : "unknown",
      },
      extra: {
        eventId: log.eventId ?? null,
        sessionId: log.sessionId ?? null,
        stage: "fulfillment_reject",
      },
      level: status >= 500 ? "error" : "warning",
    });
  }

  if (status === 200) {
    return NextResponse.json({ received: true, skipped: code });
  }
  return NextResponse.json({ received: false, error: code }, { status });
}

export async function handleStripeWebhookRequest(req: Request, deps?: StripeWebhookDeps) {
  try {
    const stripeApiKey = process.env.STRIPE_SECRET_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!stripeApiKey) {
      captureMessage("stripe.webhook.config_missing:STRIPE_SECRET_KEY", {
        component: "stripe_webhook",
        operation: "config_check",
        error_code: "missing_stripe_secret",
        level: "error",
      });
      return new NextResponse("Config server incompletă (STRIPE_SECRET_KEY).", { status: 500 });
    }
    if (!webhookSecret) {
      captureMessage("stripe.webhook.config_missing:STRIPE_WEBHOOK_SECRET", {
        component: "stripe_webhook",
        operation: "config_check",
        error_code: "missing_webhook_secret",
        level: "error",
      });
      return new NextResponse("Config server incompletă (STRIPE_WEBHOOK_SECRET).", { status: 500 });
    }
    if (!supabaseUrl || !serviceRoleKey) {
      captureMessage("stripe.webhook.config_missing:SUPABASE_SERVICE_ROLE", {
        component: "stripe_webhook",
        operation: "config_check",
        error_code: "missing_supabase_service_role",
        level: "error",
      });
      return new NextResponse("Config server incompletă (Supabase service role).", { status: 500 });
    }

    const stripe = new Stripe(stripeApiKey, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- pinned legacy Stripe API version
      apiVersion: "2023-10-16" as any,
    });

    const rawBody = await req.text();
    const signature = req.headers.get("stripe-signature");
    if (!signature) {
      logWarn({
        component: "stripe_webhook",
        operation: "signature_check",
        result: "error",
        error_code: "missing_signature",
      });
      captureMessage("stripe.webhook.missing_signature", {
        component: "stripe_webhook",
        operation: "signature_check",
        error_code: "missing_signature",
        level: "warning",
      });
      return new NextResponse("Lipsește semnătura.", { status: 400 });
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logWarn({
        component: "stripe_webhook",
        operation: "signature_check",
        result: "error",
        error_code: "invalid_signature",
        // Never log raw signature or body.
        messageClass: message.slice(0, 120),
      });
      captureMessage("stripe.webhook.invalid_signature", {
        component: "stripe_webhook",
        operation: "signature_check",
        error_code: "invalid_signature",
        level: "warning",
        extra: { messageClass: message.slice(0, 120) },
      });
      return new NextResponse(`Eroare semnătură: ${message}`, { status: 400 });
    }

    if (shouldRejectTestModeEvent(event.livemode)) {
      return fail("test_mode", { eventId: event.id, type: event.type });
    }

    const supabase = (deps?.supabase ??
      createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })) as SupabaseClient;

    const maybeSession = event.data?.object as Stripe.Checkout.Session | undefined;
    if (maybeSession && isMediaServiceCheckoutSession(maybeSession)) {
      const store =
        deps?.mediaServiceStore ??
        resolveMediaServiceStore() ??
        createSupabaseMediaServiceStore(supabase);
      const result = await handleMediaServiceStripeEvent({ event, store });
      return NextResponse.json(result.body, { status: result.httpStatus });
    }

    // --- async payment failed: never activate; maybe mark Media failed ---
    if (isAsyncPaymentFailedEvent(event.type)) {
      const session = event.data.object as Stripe.Checkout.Session;
      const { listingId, metadata } = extractCheckoutIds(session);
      const mediaOrderId = extractMediaOrderIdFromMetadata(metadata);
      console.log("[stripe/webhook] checkout.session.async_payment_failed", {
        eventId: event.id,
        sessionId: session.id,
        listingId: listingId || null,
        mediaOrderId,
      });

      if (mediaOrderId && listingId) {
        const order = await loadMediaOrderForFulfillment(supabase, mediaOrderId);
        const plan = classifyMediaOrderForAsyncFailure({
          order,
          listingId,
          sessionId: session.id,
        });
        if (plan.action === "mark_failed") {
          const marked = await markMediaOrderFailedFromAsync({
            admin: supabase,
            mediaOrderId,
          });
          if (!marked.ok) {
            return fail("media_mark_failed_error", {
              eventId: event.id,
              sessionId: session.id,
              listingId,
              mediaOrderId,
              message: marked.message,
            });
          }
        }
      }

      return NextResponse.json({ received: true, async_failed: true });
    }

    if (!isCombinedCheckoutFulfillmentEvent(event.type)) {
      console.log("[stripe/webhook] event ignored", { eventId: event.id, type: event.type });
      return NextResponse.json({ received: true, ignored: event.type });
    }

    const session = event.data.object as Stripe.Checkout.Session;
    const earlyCorrelationId = correlationFromStripeMetadata(
      (session.metadata as Record<string, string> | null) ?? null,
    );

    if (session.metadata?.type === DEALER_CHECKOUT_TYPE) {
      const decision = classifyDealerWebhookSession(session);
      logInfo({
        component: "stripe_webhook",
        operation: "dealer_subscription",
        result: decision.action === "rejected" ? "skip" : "ok",
        correlation_id: earlyCorrelationId,
        eventId: event.id,
        sessionId: session.id,
        dealer_action: decision.action,
        error_code: decision.action === "rejected" ? decision.code : null,
        amount_total: session.amount_total,
        currency: session.currency,
      });
      return NextResponse.json({
        received: true,
        dealer: decision.action,
        ...(decision.action === "rejected" ? { code: decision.code } : {}),
      });
    }

    const checkoutType = parseCheckoutObjectType(session.metadata?.type);
    if (!checkoutType) {
      logInfo({
        component: "stripe_webhook",
        operation: "checkout_type_ignored",
        result: "skip",
        correlation_id: earlyCorrelationId,
        eventId: event.id,
        sessionId: session.id,
        checkoutType: session.metadata?.type ?? "empty",
      });
      return NextResponse.json({ received: true, ignored: "unknown_checkout_type" });
    }

    const sessionContract = classifyCheckoutSessionContract(session);
    if (sessionContract !== "ok") {
      return fail(sessionContract, {
        eventId: event.id,
        sessionId: session.id,
        eventType: event.type,
        status: session.status ?? null,
        paymentStatus: session.payment_status ?? null,
        correlationId: earlyCorrelationId,
        livemode: event.livemode,
      });
    }

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    const { listingId, demandId, userId, metadata } = extractCheckoutIds(session);
    const mediaOrderId = extractMediaOrderIdFromMetadata(metadata);
    const metadataMediaPackage = extractMediaPackageFromMetadata(metadata);
    const correlationId = correlationFromStripeMetadata(metadata);
    const type = checkoutType;
    const objectId = type === "demand" ? demandId : listingId;
    const table = type === "demand" ? "demands" : "listings";

    logInfo({
      component: "stripe_webhook",
      operation: "fulfillment_event",
      result: "info",
      correlation_id: correlationId,
      entity_id: objectId || mediaOrderId || null,
      eventId: event.id,
      eventType: event.type,
      sessionId: session.id,
      listingId: listingId || null,
      demandId: demandId || null,
      mediaOrderId,
      checkoutType,
      livemode: event.livemode,
      canonicalEndpoint: CANONICAL_STRIPE_WEBHOOK_URL,
    });

    if (!objectId) {
      return fail("missing_listing_id", {
        eventId: event.id,
        sessionId: session.id,
        type,
        listingId,
        demandId,
        correlationId,
        eventType: event.type,
        livemode: event.livemode,
      });
    }

    // Demand never carries Media.
    if (type === "demand" && mediaOrderId) {
      console.error("[stripe/webhook] mediaOrderId on demand session — ignored for demand path", {
        eventId: event.id,
        sessionId: session.id,
        demandId,
        mediaOrderId,
      });
    }

    const activation = await resolveActivationPlan(stripe, session, type);
    if (activation.source === "none") {
      return fail("unknown_price_id", {
        eventId: event.id,
        sessionId: session.id,
        type,
        objectId,
        priceId: metadata.priceId ?? metadata.price_id ?? null,
      });
    }

    // --- Amount validation ---
    if (type === "listing") {
      const listingPriceId = activation.priceId ?? "";
      const expectedListingMinor = expectedMinorAmountForPriceId(listingPriceId);
      if (expectedListingMinor == null) {
        return fail("unknown_price_id", {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
          priceId: activation.priceId,
        });
      }

      // Structural line-item checks (listing Price match; no first-item assumption).
      const rawLineItems = await loadNormalizedCheckoutLineItems(stripe, session);
      const normalized = normalizeStripeLineItems(rawLineItems);
      if (mediaOrderId && normalized.length === 0) {
        return fail("missing_listing_line_item", {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
          reason: "line_items_unavailable_for_combined",
        });
      }
      if (normalized.length > 0) {
        const lineClass = classifyListingLineItems({
          lineItems: normalized,
          expectedListingPriceId: listingPriceId,
        });
        if (!lineClass.ok) {
          return fail(lineClass.code, {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
            expectedListingPriceId: listingPriceId,
            lineItemCount: normalized.length,
          });
        }

        const unexpected = classifyUnexpectedMediaStructure({
          mediaOrderId,
          lineItems: normalized,
          expectedListingPriceId: listingPriceId,
        });
        if (unexpected !== "ok") {
          return fail(unexpected, {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
            lineItemCount: normalized.length,
          });
        }
      }

      if (mediaOrderId) {
        const mediaOrder = await loadMediaOrderForFulfillment(supabase, mediaOrderId);
        const mediaCheck = classifyMediaOrderForPaidFulfillment({
          order: mediaOrder,
          listingId: objectId,
          userId: userId || null,
          sessionId: session.id,
          metadataPackage: metadataMediaPackage,
        });
        if (!mediaCheck.ok) {
          return fail(mediaCheck.code, {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
            mediaOrderId,
          });
        }

        const amountCheck = classifyCombinedPaidSessionAmount({
          amountTotal: Number(session.amount_total ?? 0),
          currency: String(session.currency ?? ""),
          listingPriceId,
          mediaAmountRon: Number(mediaCheck.order.amount_ron),
          mediaCurrency: String(mediaCheck.order.currency ?? ""),
        });
        if (amountCheck !== "ok") {
          const code: ListingFulfillmentFailureCode =
            amountCheck === "media_currency_mismatch"
              ? "media_currency_mismatch"
              : amountCheck === "media_amount_invalid"
                ? "media_amount_invalid"
                : amountCheck;
          return fail(code, {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
            mediaOrderId,
            amountTotal: session.amount_total ?? null,
            currency: session.currency ?? null,
            mediaAmountRon: mediaCheck.order.amount_ron,
          });
        }
      } else {
        // Listing-only: preserve exact existing amount validation.
        const amountCheck = classifyPaidSessionAmount({
          amountTotal: Number(session.amount_total ?? 0),
          currency: String(session.currency ?? ""),
          expectedAmount: expectedListingMinor,
        });
        if (amountCheck !== "ok") {
          return fail(amountCheck, {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
            amountTotal: session.amount_total ?? null,
            currency: session.currency ?? null,
            expectedAmount: expectedListingMinor,
          });
        }
      }
    } else if (type === "demand") {
      const demandPriceId = activation.priceId ?? "";
      const expectedDemandMinor = expectedMinorAmountForPriceId(demandPriceId);
      if (expectedDemandMinor == null) {
        return fail("unknown_price_id", {
          eventId: event.id,
          sessionId: session.id,
          demandId: objectId,
          priceId: activation.priceId,
        });
      }
      const amountCheck = classifyPaidSessionAmount({
        amountTotal: Number(session.amount_total ?? 0),
        currency: String(session.currency ?? ""),
        expectedAmount: expectedDemandMinor,
      });
      if (amountCheck !== "ok") {
        return fail(amountCheck, {
          eventId: event.id,
          sessionId: session.id,
          demandId: objectId,
          amountTotal: session.amount_total ?? null,
          currency: session.currency ?? null,
          expectedAmount: expectedDemandMinor,
        });
      }
    }

    type FulfillmentRow = {
      id: string;
      status?: string;
      sale_strategy?: string | null;
      details?: unknown;
      listing_kind?: string | null;
      images?: unknown;
    };

    let existing: FulfillmentRow | null = null;
    let fetchError: { message?: string; code?: string } | null = null;
    if (type === "listing") {
      const result = await supabase
        .from("listings")
        .select("id, status, sale_strategy, details, listing_kind, images, title")
        .eq("id", objectId)
        .maybeSingle();
      fetchError = result.error;
      existing = (result.data as FulfillmentRow | null) ?? null;
    } else {
      const result = await supabase
        .from("demands")
        .select("id, status")
        .eq("id", objectId)
        .maybeSingle();
      fetchError = result.error;
      existing = (result.data as FulfillmentRow | null) ?? null;
    }

    if (fetchError) {
      console.error("[stripe/webhook] Eroare citire din Supabase:", {
        eventId: event.id,
        sessionId: session.id,
        table,
        objectId,
        message: fetchError.message,
        code: fetchError.code,
      });
      return new NextResponse(`Eroare citire ${table}.`, { status: 500 });
    }
    if (!existing) {
      return fail("object_not_found", {
        eventId: event.id,
        sessionId: session.id,
        table,
        objectId,
        listingId,
        demandId,
      });
    }

    const row = existing;

    if (type === "listing") {
      const imagesGate = listingImagesReadyForCheckout(row.listing_kind, row.images);
      if (!imagesGate.ok) {
        // Do not strand a paid customer — activate as usual, but surface for ops/edit remediation.
        logWarn({
          component: "listing_publish",
          operation: "image_validation",
          result: "warn",
          entity_id: objectId,
          error_code: "activate_zero_images",
          event_id: event.id,
          session_id: session.id,
          listing_kind: imagesGate.kind,
        });
        captureMessage("listing.activate.zero_images", {
          component: "stripe_webhook",
          operation: "activate_listing",
          correlation_id: correlationId,
          entity_id: objectId,
          error_code: "activate_zero_images",
          level: "warning",
        });
      }

      const intent = assertListingSaleIntentForFulfillment(row);
      if (!intent.ok) {
        return fail("incompatible_sale_intent", {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
        });
      }
      const listingPkg = resolveListingPackageIdFromRow(row);
      const listingPriceId = listingPkg ? getPriceIdForPackageId(listingPkg) : null;
      if (
        !listingPriceMatchesPaidPrice({
          listingPriceId,
          paidPriceId: activation.priceId,
        })
      ) {
        return fail("package_mismatch", {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
          listingPriceId,
          paidPriceId: activation.priceId ?? null,
        });
      }
    }

    // Ledger + promo alert run only after the session is accepted for fulfillment.
    // A rejected package/session must not write payments or email the team.
    // Notification failures are logged and never change the HTTP status.
    const persistPaidLedger = async (): Promise<Response | null> => {
      const paidAtIso = paidAtIsoFromStripeEvent(event.created);
      const ledgerRow = buildPaymentLedgerRow({
        session,
        paidAtIso,
        product: type,
        packageId: activation.packageId,
        userId: userId || null,
        listingId: type === "listing" ? objectId : null,
        demandId: type === "demand" ? objectId : null,
        mediaOrderId,
        mediaPackage: metadataMediaPackage,
      });
      if (!ledgerRow) {
        logError({
          component: "stripe_webhook",
          operation: "payment_ledger",
          result: "error",
          error_code: "payment_ledger_invalid",
          correlation_id: correlationId,
          entity_id: objectId,
          sessionId: session.id,
          eventId: event.id,
        });
        return new NextResponse("Eroare înregistrare plată.", { status: 500 });
      }
      const ledger = await recordStripeCheckoutPayment(supabase, ledgerRow, {
        eventId: event.id,
        correlationId,
      });
      if (!ledger.ok) {
        return new NextResponse("Eroare înregistrare plată.", { status: 500 });
      }

      if (type === "listing" && ledgerRow.listing_id) {
        try {
          const promo = await notifyListingPromoPayment(
            {
              admin: supabase,
              paymentInserted: ledger.inserted,
              sessionId: session.id,
              paymentIntentId: ledgerRow.stripe_payment_intent_id,
              listingId: ledgerRow.listing_id,
              title: String((row as { title?: string | null }).title ?? ""),
              packageId: ledgerRow.package_id,
              amountMinor: ledgerRow.amount_minor,
              currency: ledgerRow.currency,
              paidAtIso,
              locale: typeof metadata.locale === "string" ? metadata.locale : null,
              eventId: event.id,
            },
            { fetchImpl: deps?.fetchImpl },
          );
          logInfo({
            component: "stripe_webhook",
            operation: "promo_notify",
            result: promo.email === "failed" ? "warn" : "info",
            correlation_id: correlationId,
            entity_id: ledgerRow.listing_id,
            sessionId: session.id,
            eventId: event.id,
            queue: promo.queue,
            email: promo.email,
            email_reason: promo.emailReason,
          });
        } catch (notifyError: unknown) {
          const message = notifyError instanceof Error ? notifyError.message : String(notifyError);
          logWarn({
            component: "stripe_webhook",
            operation: "promo_notify",
            result: "warn",
            error_code: "promo_notify_threw",
            correlation_id: correlationId,
            entity_id: ledgerRow.listing_id,
            sessionId: session.id,
            eventId: event.id,
            message: message.slice(0, 200),
          });
        }
      }
      return null;
    };

    // --- Listing activation (idempotent). Order: listing first, then Media. ---
    let listingActivatedNow = false;
    let listingIdempotent = false;

    if (row.status === "active") {
      if (type === "listing") {
        const already = classifyAlreadyActiveFulfillment(
          storedCheckoutSessionId(row.details),
          session.id,
        );
        if (already === "conflicting_session") {
          return fail("conflicting_session", {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
          });
        }
      }
      const ledgerResponse = await persistPaidLedger();
      if (ledgerResponse) return ledgerResponse;
      listingIdempotent = true;
      console.log("[stripe/webhook] Obiect deja activ (idempotent).", {
        eventId: event.id,
        sessionId: session.id,
        table,
        objectId,
        mediaOrderId,
      });

      // Listing-only: done. Combined: continue to Media fulfillment.
      if (!(type === "listing" && mediaOrderId)) {
        return NextResponse.json({ received: true, idempotent: true });
      }
    } else {
      const ledgerResponse = await persistPaidLedger();
      if (ledgerResponse) return ledgerResponse;
      const fulfillment: StripeFulfillmentRecord = {
        event_id: event.id,
        checkout_session_id: session.id,
        payment_intent_id: paymentIntentId,
        amount: Number(session.amount_total ?? 0),
        currency: String(session.currency ?? "").toLowerCase(),
        price_id: activation.priceId,
        fulfilled_at: new Date().toISOString(),
        result: "activated",
      };

      let demandBuyerVerified = false;
      if (type === "demand") {
        const { data: demandOwner } = await supabase
          .from("demands")
          .select("buyer_id")
          .eq("id", objectId)
          .maybeSingle();
        const buyerId =
          demandOwner && typeof (demandOwner as { buyer_id?: string }).buyer_id === "string"
            ? (demandOwner as { buyer_id: string }).buyer_id
            : userId || null;
        if (buyerId) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("kyc_status")
            .eq("id", buyerId)
            .maybeSingle();
          demandBuyerVerified =
            String((profile as { kyc_status?: string } | null)?.kyc_status ?? "")
              .trim()
              .toLowerCase() === "verified";
        }
        logInfo({
          component: "demand_fulfillment",
          operation: "activate",
          result: "info",
          correlation_id: correlationId,
          entity_id: objectId,
          packageId: activation.packageId,
          expires_at: activation.expiresAt,
          buyer_verified: demandBuyerVerified,
        });
      }

      const extraPayload =
        type === "listing"
          ? { details: mergeStripeFulfillmentIntoDetails(row.details, fulfillment) }
          : {
              package_id: activation.packageId,
              buyer_verified: demandBuyerVerified,
            };

      const updateError = await activateRow(
        supabase,
        table,
        objectId,
        activation.expiresAt,
        "[stripe/webhook]",
        extraPayload,
      );
      if (updateError) {
        if (updateError.code === "zero_row_update" && type === "listing") {
          const raced = await supabase
            .from("listings")
            .select("id, status, details")
            .eq("id", objectId)
            .maybeSingle();
          const race = classifyLostActivationRace({
            currentStatus: (raced.data as FulfillmentRow | null)?.status,
            storedSessionId: storedCheckoutSessionId((raced.data as FulfillmentRow | null)?.details),
            incomingSessionId: session.id,
          });
          if (race === "idempotent") {
            listingIdempotent = true;
            console.log("[stripe/webhook] concurrent activation lost race — idempotent", {
              eventId: event.id,
              sessionId: session.id,
              listingId: objectId,
            });
            // Combined: still attempt Media.
            if (!(type === "listing" && mediaOrderId)) {
              return NextResponse.json({ received: true, idempotent: true });
            }
          } else if (race === "conflicting_session") {
            return fail("conflicting_session", {
              eventId: event.id,
              sessionId: session.id,
              listingId: objectId,
            });
          } else {
            const code: ListingFulfillmentFailureCode =
              updateError.code === "zero_row_update" || updateError.code === "ambiguous_update"
                ? updateError.code
                : "activation_failed";
            return fail(code, {
              eventId: event.id,
              sessionId: session.id,
              type,
              table,
              objectId,
              listingId,
              demandId,
              userId: userId || null,
              supabase: updateError.supabase,
              error: updateError.message,
            });
          }
        } else {
          const code: ListingFulfillmentFailureCode =
            updateError.code === "zero_row_update" || updateError.code === "ambiguous_update"
              ? updateError.code
              : "activation_failed";
          return fail(code, {
            eventId: event.id,
            sessionId: session.id,
            type,
            table,
            objectId,
            listingId,
            demandId,
            userId: userId || null,
            supabase: updateError.supabase,
            error: updateError.message,
          });
        }
      } else {
        listingActivatedNow = true;
        console.log("[stripe/webhook] Obiect activat după plată.", {
          eventId: event.id,
          sessionId: session.id,
          type,
          table,
          objectId,
          userId: userId || null,
          result: "activated",
          expiresAt: activation.expiresAt,
          mediaOrderId,
        });
      }
    }

    // --- Media fulfillment (listing already active / just activated). Not gated by UI flag. ---
    if (type === "listing" && mediaOrderId) {
      const mediaOrder = await loadMediaOrderForFulfillment(supabase, mediaOrderId);
      const mediaCheck = classifyMediaOrderForPaidFulfillment({
        order: mediaOrder,
        listingId: objectId,
        userId: userId || null,
        sessionId: session.id,
        metadataPackage: metadataMediaPackage,
      });
      if (!mediaCheck.ok) {
        // Listing may already be active — return retryable/hard failure per code.
        return fail(mediaCheck.code, {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
          mediaOrderId,
          listingActivated: listingActivatedNow || listingIdempotent,
        });
      }

      if (!mediaCheck.alreadyPaid) {
        const paid = await markMediaOrderPaid({
          admin: supabase,
          mediaOrderId,
          paymentIntentId,
        });
        if (!paid.ok) {
          // Critical partial failure: listing active, Media still pending → 5xx for Stripe retry.
          return fail("media_fulfillment_failed", {
            eventId: event.id,
            sessionId: session.id,
            listingId: objectId,
            listingActivated: true,
            mediaOrderId,
            message: paid.message,
          });
        }
        console.log("[stripe/webhook] Media order fulfilled", {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
          mediaOrderId,
          outcome: paid.outcome,
        });

        // Best-effort HQ email — only on proven pending→paid. Never fails the webhook.
        if (paid.outcome === "updated") {
          try {
            const orderSnap = mediaOrder;
            let listingTitle = "Anunț QuickExit";
            const { data: listingRow } = await supabase
              .from("listings")
              .select("title")
              .eq("id", objectId)
              .maybeSingle();
            if (listingRow?.title) {
              listingTitle = String(listingRow.title);
            }

            const notify = await notifyMediaHqPaidQueued({
              newlyPaid: true,
              editorialStatus: "queued",
              payload: {
                mediaOrderId,
                listingId: objectId,
                listingTitle,
                package: String(orderSnap?.package ?? metadataMediaPackage ?? ""),
                amountRon: Number(orderSnap?.amount_ron ?? 0),
                listingValueEur: Number(orderSnap?.listing_value_eur_snapshot ?? 0),
                valueTier: String(orderSnap?.value_tier ?? ""),
                paidAt: new Date().toISOString(),
                locale:
                  orderSnap?.locale ??
                  (typeof metadata?.locale === "string" ? metadata.locale : null),
                source: orderSnap?.source ?? "publish_checkout",
                editorialStatus: "queued",
              },
            });
            console.log("[stripe/webhook] Media HQ notify", {
              eventId: event.id,
              mediaOrderId,
              listingId: objectId,
              attempted: notify.attempted,
              sent: notify.sent,
              skipped: notify.skipped,
              reason: notify.reason,
            });
          } catch {
            console.warn("[stripe/webhook] Media HQ notify threw (ignored)", {
              eventId: event.id,
              mediaOrderId,
              listingId: objectId,
            });
          }
        }
      } else {
        console.log("[stripe/webhook] Media order already paid (idempotent)", {
          eventId: event.id,
          sessionId: session.id,
          listingId: objectId,
          mediaOrderId,
        });
      }
    }

    return NextResponse.json({
      received: true,
      activated: listingActivatedNow ? objectId : undefined,
      idempotent: listingIdempotent || undefined,
      type,
      expiresAt: activation.expiresAt,
      mediaOrderId: mediaOrderId || undefined,
    });
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    logError({
      component: "stripe_webhook",
      operation: "unhandled",
      result: "error",
      error_code: "unhandled_exception",
      error_name: err.name,
      error_message: err.message.slice(0, 200),
    });
    captureException(err, {
      component: "stripe_webhook",
      operation: "unhandled",
      error_code: "unhandled_exception",
      tags: { stage: "top_level_catch" },
      level: "error",
    });
    return new NextResponse("Eroare internă.", { status: 500 });
  }
}
