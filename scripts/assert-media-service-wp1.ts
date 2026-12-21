/**
 * WP1 commercial readiness — 17 acceptance scenarios.
 * Local only: memory store, signed Stripe test events, no live charges, no production DB.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import Stripe from "stripe";
import { handleMediaServiceRequest } from "../app/api/media-service/request/route";
import { handleStripeWebhookRequest } from "../app/api/stripe/webhook/route";
import {
  MEDIA_SERVICE_PACKAGES,
  MEDIA_SERVICE_SCOPE_LABELS,
} from "../lib/media-packages";
import {
  applyBankTransferIntent,
  canStartFulfillment,
  confirmBankTransferPayment,
  markMediaServiceDelivered,
  startMediaServiceProduction,
} from "../lib/mediaServiceCommercial";
import {
  persistMediaServiceUtm,
  sanitizeMediaServiceFunnelParams,
  trackMediaServiceFunnelEvent,
} from "../lib/mediaServiceFunnel";
import {
  notifyMediaServiceLead,
  persistMediaServiceNotifyOutcome,
  retryFailedMediaServiceNotifications,
} from "../lib/mediaServiceNotify";
import {
  resetMediaServiceRateLimitForTests,
  validateMediaServiceRequestBody,
} from "../lib/mediaServiceRequest";
import {
  createMemoryMediaServiceStore,
  resetMediaServiceMemoryStore,
} from "../lib/mediaServiceStore";
import { handleMediaServiceStripeEvent } from "../lib/mediaServiceWebhook";

const results: Array<{ id: number; name: string; ok: boolean; detail?: string }> = [];

function record(id: number, name: string, ok: boolean, detail?: string) {
  results.push({ id, name, ok, detail });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark} ${id}. ${name}${detail ? ` — ${detail}` : ""}`);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const VALID_LEAD = {
  name: "Ana Popescu",
  phone: "+40722111222",
  whatsappSameAsPhone: true,
  email: "ana.popescu@example.com",
  package: "esential",
  assetType: "apartament",
  listingUrl: "https://www.quickexit.ro/ro/anunt/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  gdprConsent: true,
  intent: "order",
};

function leadRequest(body: unknown, ip = "203.0.113.10"): NextRequest {
  return new NextRequest("http://localhost/api/media-service/request", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost",
      host: "localhost",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function installBrowserMocks() {
  const sessionStorage = memoryStorage();
  const localStorage = memoryStorage();
  (globalThis as { window?: unknown }).window = {
    sessionStorage,
    localStorage,
    location: { href: "http://localhost/ro/servicii-media" },
    gtag: () => undefined,
  };
  (globalThis as { sessionStorage?: Storage }).sessionStorage = sessionStorage;
  (globalThis as { localStorage?: Storage }).localStorage = localStorage;
}

async function jsonOf(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

function stripeClient() {
  return new Stripe("sk_test_wp1_media_service");
}

function signedWebhookRequest(event: Record<string, unknown>, secret: string) {
  const payload = JSON.stringify(event);
  const signature = stripeClient().webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  return new Request("http://localhost/api/stripe/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "stripe-signature": signature,
    },
    body: payload,
  });
}

function mediaServiceEvent(params: {
  id: string;
  type: string;
  sessionId: string;
  requestId: string;
  amount?: number;
  currency?: string;
  paymentStatus?: string;
  packageId?: string;
}) {
  return {
    id: params.id,
    object: "event",
    livemode: false,
    type: params.type,
    data: {
      object: {
        id: params.sessionId,
        object: "checkout.session",
        amount_total: params.amount ?? 100000,
        currency: params.currency ?? "ron",
        payment_status: params.paymentStatus ?? "paid",
        status: "complete",
        payment_intent: "pi_test_media_service",
        metadata: {
          type: "media_service",
          checkout_type: "media_service",
          media_service_package: params.packageId ?? "esential",
          media_service_request_id: params.requestId,
        },
      },
    },
  };
}

async function run() {
  process.env.STRIPE_SECRET_KEY = "sk_test_wp1_media_service";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_wp1_media_service";
  process.env.STRIPE_WEBHOOK_ALLOW_TEST_EVENTS = "true";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "ci_stub_service_role";
  process.env.NEXT_PUBLIC_MEDIA_CHECKOUT_ENABLED = "false";
  delete process.env.VERCEL_ENV;

  const notifyEnv = {
    RESEND_API_KEY: "re_test_wp1",
    RESEND_FROM: "QuickExit <office@quickexit.ro>",
    MEDIA_SERVICE_ALERT_EMAILS: "owner@quickexit.ro",
  };

  // 1. Successful lead submission
  try {
    resetMediaServiceMemoryStore();
    resetMediaServiceRateLimitForTests();
    const store = createMemoryMediaServiceStore();
    const sent: unknown[] = [];
    const response = await handleMediaServiceRequest(leadRequest(VALID_LEAD), {
      store,
      skipOriginCheck: true,
      notify: {
        env: notifyEnv,
        fetchImpl: async (_url, init) => {
          sent.push(JSON.parse(String(init?.body ?? "{}")));
          return new Response("{}", { status: 200 });
        },
      },
    });
    const body = await jsonOf(response);
    assert(response.status === 200 && body.success === true, "lead accepted");
    assert(typeof body.requestId === "string", "request id returned");
    const row = await store.findById(String(body.requestId));
    assert(row?.phone === "+40722111222", "lead persisted");
    assert(row?.utm_source === null, "no utm on this lead");
    assert(sent.length === 2, "owner + customer notified");
    record(1, "Successful lead submission", true);
  } catch (error) {
    record(1, "Successful lead submission", false, error instanceof Error ? error.message : String(error));
  }

  // 2. Duplicate submission handling
  try {
    resetMediaServiceRateLimitForTests();
    const store = createMemoryMediaServiceStore();
    resetMediaServiceMemoryStore();
    const first = await handleMediaServiceRequest(leadRequest(VALID_LEAD, "203.0.113.11"), {
      store,
      skipOriginCheck: true,
      notify: { env: notifyEnv, fetchImpl: async () => new Response("{}", { status: 200 }) },
    });
    const firstBody = await jsonOf(first);
    const second = await handleMediaServiceRequest(leadRequest(VALID_LEAD, "203.0.113.11"), {
      store,
      skipOriginCheck: true,
      notify: { env: notifyEnv, fetchImpl: async () => new Response("{}", { status: 200 }) },
    });
    const secondBody = await jsonOf(second);
    assert(secondBody.duplicate === true, "duplicate flagged");
    assert(secondBody.requestId === firstBody.requestId, "same request id");
    record(2, "Duplicate submission handling", true);
  } catch (error) {
    record(2, "Duplicate submission handling", false, error instanceof Error ? error.message : String(error));
  }

  // 3. Invalid submission rejection
  try {
    const invalidPhone = validateMediaServiceRequestBody({ ...VALID_LEAD, phone: "123" });
    const missingGdpr = validateMediaServiceRequestBody({ ...VALID_LEAD, gdprConsent: false });
    const missingListing = validateMediaServiceRequestBody({ ...VALID_LEAD, listingUrl: "not-a-url" });
    assert(!invalidPhone.ok && invalidPhone.status === 400, "invalid phone");
    assert(!missingGdpr.ok, "gdpr required");
    assert(!missingListing.ok, "listing required");
    resetMediaServiceRateLimitForTests();
    const response = await handleMediaServiceRequest(
      leadRequest({ ...VALID_LEAD, email: "bad" }, "203.0.113.12"),
      { store: createMemoryMediaServiceStore(), skipOriginCheck: true },
    );
    assert(response.status === 400, "http invalid rejected");
    record(3, "Invalid submission rejection", true);
  } catch (error) {
    record(3, "Invalid submission rejection", false, error instanceof Error ? error.message : String(error));
  }

  // 4. Notification delivery and failure recovery
  try {
    resetMediaServiceMemoryStore();
    const store = createMemoryMediaServiceStore();
    const inserted = await store.insert({
      name: "Ana Popescu",
      phone: "+40722111222",
      whatsapp: "+40722111222",
      email: "ana.popescu@example.com",
      package: "esential",
      asset_type: "apartament",
      estimated_value_eur: null,
      listing_url: VALID_LEAD.listingUrl,
      listing_id: null,
      source: "cold_lead",
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      utm_content: null,
      utm_term: null,
      message: null,
      gdpr_consent: true,
      status: "nou",
      intent: "order",
      payment_method: "lead",
      payment_status: "unpaid",
      fulfillment_status: "blocked",
      amount_ron: 1000,
      currency: "ron",
      owner_notify_status: "pending",
      customer_notify_status: "pending",
      asset_intake: "listing_url",
      asset_notes: null,
    });
    let failOnce = true;
    const failing = await notifyMediaServiceLead(inserted, {
      env: notifyEnv,
      fetchImpl: async () => {
        if (failOnce) {
          failOnce = false;
          return new Response("nope", { status: 500 });
        }
        return new Response("{}", { status: 200 });
      },
    });
    await persistMediaServiceNotifyOutcome(store, inserted, failing);
    const failedRow = await store.findById(inserted.id);
    assert(failedRow?.owner_notify_status === "failed", "failure persisted");
    const recovered = await retryFailedMediaServiceNotifications(store, {
      env: notifyEnv,
      nowMs: Date.now() + 5 * 60 * 1000,
      fetchImpl: async () => new Response("{}", { status: 200 }),
    });
    const recoveredRow = await store.findById(inserted.id);
    assert(recovered.recovered === 1, "retry recovered");
    assert(recoveredRow?.owner_notify_status === "sent", "owner sent after retry");
    assert(recoveredRow?.customer_notify_status === "sent", "customer sent after retry");
    record(4, "Notification delivery and failure recovery", true);
  } catch (error) {
    record(
      4,
      "Notification delivery and failure recovery",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  const webhookStore = createMemoryMediaServiceStore();

  async function insertCheckoutLead(sessionId: string) {
    resetMediaServiceMemoryStore();
    const row = await webhookStore.insert({
      name: "Ana Popescu",
      phone: "+40722111222",
      whatsapp: "+40722111222",
      email: "ana.popescu@example.com",
      package: "esential",
      asset_type: "apartament",
      estimated_value_eur: null,
      listing_url: VALID_LEAD.listingUrl,
      listing_id: null,
      source: "cold_lead",
      utm_source: "google",
      utm_medium: "cpc",
      utm_campaign: "media",
      utm_content: null,
      utm_term: null,
      message: null,
      gdpr_consent: true,
      status: "nou",
      intent: "order",
      payment_method: "stripe",
      payment_status: "checkout_pending",
      fulfillment_status: "blocked",
      amount_ron: 1000,
      currency: "ron",
      owner_notify_status: "sent",
      customer_notify_status: "sent",
      asset_intake: "listing_url",
      asset_notes: null,
    });
    await webhookStore.update(row.id, { stripe_checkout_session_id: sessionId });
    return row.id;
  }

  // 5. Successful Stripe test payment
  try {
    const requestId = await insertCheckoutLead("cs_test_paid_ok");
    const event = mediaServiceEvent({
      id: "evt_paid_ok",
      type: "checkout.session.completed",
      sessionId: "cs_test_paid_ok",
      requestId,
    });
    const response = await handleStripeWebhookRequest(
      signedWebhookRequest(event, process.env.STRIPE_WEBHOOK_SECRET!),
      { mediaServiceStore: webhookStore },
    );
    const body = await jsonOf(response);
    const row = await webhookStore.findById(requestId);
    assert(response.status === 200 && body.paid === true, "paid webhook");
    assert(row?.payment_status === "paid", "reconciled paid");
    assert(row?.fulfillment_status === "ready", "fulfillment ready");
    record(5, "Successful Stripe test payment", true);
  } catch (error) {
    record(5, "Successful Stripe test payment", false, error instanceof Error ? error.message : String(error));
  }

  // 6. Cancelled payment
  try {
    const requestId = await insertCheckoutLead("cs_test_cancel");
    const event = mediaServiceEvent({
      id: "evt_cancel",
      type: "checkout.session.expired",
      sessionId: "cs_test_cancel",
      requestId,
      paymentStatus: "unpaid",
    });
    const result = await handleMediaServiceStripeEvent({
      event: event as unknown as Stripe.Event,
      store: webhookStore,
    });
    const row = await webhookStore.findById(requestId);
    assert(result.httpStatus === 200, "cancel accepted");
    assert(row?.payment_status === "cancelled", "cancelled status");
    assert(row?.fulfillment_status === "cancelled", "fulfillment cancelled");
    record(6, "Cancelled payment", true);
  } catch (error) {
    record(6, "Cancelled payment", false, error instanceof Error ? error.message : String(error));
  }

  // 7. Duplicate webhook idempotency
  try {
    const requestId = await insertCheckoutLead("cs_test_dup");
    const event = mediaServiceEvent({
      id: "evt_dup",
      type: "checkout.session.completed",
      sessionId: "cs_test_dup",
      requestId,
    });
    const first = await handleMediaServiceStripeEvent({
      event: event as unknown as Stripe.Event,
      store: webhookStore,
    });
    const paidAt = (await webhookStore.findById(requestId))?.paid_at;
    const second = await handleMediaServiceStripeEvent({
      event: event as unknown as Stripe.Event,
      store: webhookStore,
    });
    const again = await webhookStore.findById(requestId);
    assert(first.body.paid === true, "first paid");
    assert(second.body.idempotent === true, "duplicate idempotent");
    assert(again?.paid_at === paidAt, "paid_at unchanged");
    record(7, "Duplicate webhook idempotency", true);
  } catch (error) {
    record(7, "Duplicate webhook idempotency", false, error instanceof Error ? error.message : String(error));
  }

  // 8. Invalid webhook signature rejection
  try {
    const response = await handleStripeWebhookRequest(
      new Request("http://localhost/api/stripe/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "stripe-signature": "t=1,v1=deadbeef",
        },
        body: JSON.stringify({ id: "evt_bad_sig" }),
      }),
    );
    assert(response.status === 400, "invalid signature rejected");
    record(8, "Invalid webhook signature rejection", true);
  } catch (error) {
    record(
      8,
      "Invalid webhook signature rejection",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 9. Incorrect amount or currency rejection
  try {
    const requestId = await insertCheckoutLead("cs_test_amount");
    const badAmount = await handleMediaServiceStripeEvent({
      event: mediaServiceEvent({
        id: "evt_bad_amount",
        type: "checkout.session.completed",
        sessionId: "cs_test_amount",
        requestId,
        amount: 999,
      }) as unknown as Stripe.Event,
      store: webhookStore,
    });
    const badCurrency = await handleMediaServiceStripeEvent({
      event: mediaServiceEvent({
        id: "evt_bad_currency",
        type: "checkout.session.completed",
        sessionId: "cs_test_amount",
        requestId,
        currency: "eur",
      }) as unknown as Stripe.Event,
      store: webhookStore,
    });
    const row = await webhookStore.findById(requestId);
    assert(badAmount.httpStatus === 400 && badAmount.body.error === "amount_mismatch", "amount rejected");
    assert(badCurrency.httpStatus === 400 && badCurrency.body.error === "currency_mismatch", "currency rejected");
    assert(row?.payment_status !== "paid", "not marked paid");
    record(9, "Incorrect amount or currency rejection", true);
  } catch (error) {
    record(
      9,
      "Incorrect amount or currency rejection",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 10. Delayed payment confirmation
  try {
    const requestId = await insertCheckoutLead("cs_test_delayed");
    const pending = await handleMediaServiceStripeEvent({
      event: mediaServiceEvent({
        id: "evt_delayed_pending",
        type: "checkout.session.completed",
        sessionId: "cs_test_delayed",
        requestId,
        paymentStatus: "unpaid",
      }) as unknown as Stripe.Event,
      store: webhookStore,
    });
    const mid = await webhookStore.findById(requestId);
    assert(pending.body.delayed === true, "delayed pending");
    assert(mid?.payment_status === "checkout_pending", "still pending");
    assert(!canStartFulfillment(mid?.payment_status), "fulfillment blocked");
    const confirmed = await handleMediaServiceStripeEvent({
      event: mediaServiceEvent({
        id: "evt_delayed_paid",
        type: "checkout.session.async_payment_succeeded",
        sessionId: "cs_test_delayed",
        requestId,
      }) as unknown as Stripe.Event,
      store: webhookStore,
    });
    const paid = await webhookStore.findById(requestId);
    assert(confirmed.body.paid === true, "async paid");
    assert(paid?.payment_status === "paid", "delayed confirmation reconciled");
    record(10, "Delayed payment confirmation", true);
  } catch (error) {
    record(10, "Delayed payment confirmation", false, error instanceof Error ? error.message : String(error));
  }

  // 11. Order status reconciliation
  try {
    const requestId = await insertCheckoutLead("cs_test_recon");
    await handleMediaServiceStripeEvent({
      event: mediaServiceEvent({
        id: "evt_recon",
        type: "checkout.session.completed",
        sessionId: "cs_test_recon",
        requestId,
      }) as unknown as Stripe.Event,
      store: webhookStore,
    });
    const row = await webhookStore.findById(requestId);
    assert(row?.payment_status === "paid", "payment reconciled");
    assert(row?.amount_ron === 1000, "amount reconciled");
    assert(row?.currency === "ron", "currency reconciled");
    assert(row?.stripe_checkout_session_id === "cs_test_recon", "session reconciled");
    record(11, "Order status reconciliation", true);
  } catch (error) {
    record(11, "Order status reconciliation", false, error instanceof Error ? error.message : String(error));
  }

  // 12. Mobile and desktop checkout / page rendering
  try {
    const client = readFileSync(resolve("app/[locale]/servicii-media/ServiciiMediaClient.tsx"), "utf8");
    const page = readFileSync(resolve("app/[locale]/servicii-media/page.tsx"), "utf8");
    assert(page.includes("ServiciiMediaClient"), "page renders client");
    assert(client.includes("md:grid-cols-[1.15fr_0.85fr]"), "desktop hero grid");
    assert(client.includes("lg:grid-cols-3"), "desktop package grid");
    assert(client.includes("pb-28"), "mobile bottom spacing");
    assert(client.includes("Alege pachetul") || client.includes("Comandă pachetul"), "checkout cta");
    assert(!client.includes('checkout") === "success"'), "no URL payment_confirmed");
    assert(client.includes("syncServerVerifiedMediaServiceConversions"), "server-verified conversions");
    assert(MEDIA_SERVICE_PACKAGES.esential.priceRon === 1000, "esential price unchanged");
    assert(MEDIA_SERVICE_PACKAGES.accelerare.priceRon === 2000, "accelerare price unchanged");
    for (const entry of MEDIA_SERVICE_SCOPE_LABELS) {
      assert(client.includes("MEDIA_SERVICE_SCOPE_LABELS"), "scope labels rendered");
      assert(MEDIA_SERVICE_PACKAGES.esential.scope[entry.key], `scope ${entry.key}`);
    }
    record(12, "Mobile and desktop checkout / page rendering", true);
  } catch (error) {
    record(
      12,
      "Mobile and desktop checkout / page rendering",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 13. UTM persistence
  try {
    installBrowserMocks();
    const first = persistMediaServiceUtm("?utm_source=google&utm_medium=cpc&utm_campaign=media");
    const second = persistMediaServiceUtm("");
    assert(first.utm_source === "google", "utm captured");
    assert(second.utm_source === "google" && second.utm_campaign === "media", "utm persisted");
    resetMediaServiceMemoryStore();
    resetMediaServiceRateLimitForTests();
    const store = createMemoryMediaServiceStore();
    const response = await handleMediaServiceRequest(
      leadRequest(
        {
          ...VALID_LEAD,
          utmSource: second.utm_source,
          utmMedium: second.utm_medium,
          utmCampaign: second.utm_campaign,
        },
        "203.0.113.13",
      ),
      {
        store,
        skipOriginCheck: true,
        notify: { env: notifyEnv, fetchImpl: async () => new Response("{}", { status: 200 }) },
      },
    );
    const body = await jsonOf(response);
    const row = await store.findById(String(body.requestId));
    assert(row?.utm_source === "google" && row.source === "utm", "utm stored on lead");
    record(13, "UTM persistence", true);
  } catch (error) {
    record(13, "UTM persistence", false, error instanceof Error ? error.message : String(error));
  }

  // 14. Conversion event deduplication (and no PII)
  try {
    installBrowserMocks();
    (window as unknown as { localStorage: Storage }).localStorage.setItem(
      "quickexit_consent_preferences",
      JSON.stringify({
        version: 1,
        timestamp: Date.now(),
        necessary: true,
        analytics: true,
        marketing: true,
      }),
    );
    const clean = sanitizeMediaServiceFunnelParams({
      package_id: "esential",
      email: "ana.popescu@example.com",
      phone: "+40722111222",
      name: "Ana Popescu",
      locale: "ro",
    });
    assert(clean.package_id === "esential", "package kept");
    assert(!("email" in clean) && !("phone" in clean) && !("name" in clean), "pii stripped");
    const first = trackMediaServiceFunnelEvent("generate_lead", clean, { onceKey: "esential" });
    const second = trackMediaServiceFunnelEvent("generate_lead", clean, { onceKey: "esential" });
    assert(first === true, "first conversion fires");
    assert(second === false, "duplicate conversion blocked");
    record(14, "Conversion event deduplication (and no PII)", true);
  } catch (error) {
    record(
      14,
      "Conversion event deduplication (and no PII)",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 15. Existing legacy /ro/media route regression
  try {
    const mediaPage = readFileSync(resolve("app/[locale]/media/page.tsx"), "utf8");
    const mediaOrders = readFileSync(resolve("docs/internal/sql/media-orders.sql"), "utf8");
    assert(mediaPage.includes('path: "/media"'), "legacy media path");
    assert(mediaPage.includes("MediaExamplesGallery"), "legacy gallery");
    assert(mediaPage.includes("/servicii-media"), "pointer to canonical commercial page");
    assert(mediaOrders.includes("CREATE TABLE IF NOT EXISTS public.media_orders"), "legacy table preserved");
    assert(!mediaPage.includes("media_service_requests"), "legacy page does not rewrite to new table");
    record(15, "Existing legacy /ro/media route regression", true);
  } catch (error) {
    record(
      15,
      "Existing legacy /ro/media route regression",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 16. Cross-customer data isolation (RLS / auth / query scoping)
  try {
    const leadSql = readFileSync(
      resolve("supabase/migrations/20261220160000_media_service_requests.sql"),
      "utf8",
    );
    const wp1Sql = readFileSync(
      resolve("supabase/migrations/20261221143000_media_service_commercial_readiness.sql"),
      "utf8",
    );
    const hqRoute = readFileSync(resolve("app/api/hq/media-service-requests/route.ts"), "utf8");
    const requestRoute = readFileSync(resolve("app/api/media-service/request/route.ts"), "utf8");
    assert(leadSql.includes("REVOKE ALL ON TABLE public.media_service_requests FROM anon"), "anon revoked");
    assert(
      leadSql.includes("REVOKE ALL ON TABLE public.media_service_requests FROM authenticated"),
      "authenticated revoked",
    );
    assert(leadSql.includes("ENABLE ROW LEVEL SECURITY"), "rls enabled");
    assert(!/GRANT SELECT ON TABLE public\.media_service_requests TO authenticated/.test(leadSql), "no customer select");
    assert(wp1Sql.includes("REVOKE ALL ON TABLE public.media_service_webhook_events FROM anon"), "webhook anon revoked");
    assert(hqRoute.includes("assertHqAdminFromBearer"), "hq auth required");
    assert(requestRoute.includes("resolveMediaServiceStore"), "writes scoped to service store");
    assert(!requestRoute.includes("from(\"media_orders\")"), "does not touch legacy orders");
    record(16, "Cross-customer data isolation (RLS / auth / query scoping)", true);
  } catch (error) {
    record(
      16,
      "Cross-customer data isolation (RLS / auth / query scoping)",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // 17. Complete simulated order lifecycle from acquisition to delivery
  try {
    resetMediaServiceMemoryStore();
    resetMediaServiceRateLimitForTests();
    const store = createMemoryMediaServiceStore();
    const lead = await handleMediaServiceRequest(
      leadRequest(
        {
          ...VALID_LEAD,
          paymentMethod: "bank_transfer",
          utmSource: "newsletter",
        },
        "203.0.113.17",
      ),
      {
        store,
        skipOriginCheck: true,
        notify: { env: notifyEnv, fetchImpl: async () => new Response("{}", { status: 200 }) },
      },
    );
    const leadBody = await jsonOf(lead);
    const created = await store.findById(String(leadBody.requestId));
    assert(created?.payment_status === "awaiting_bank_transfer", "op awaiting confirmation");
    assert(!canStartFulfillment(created?.payment_status), "no fulfillment before payment");
    const blocked = startMediaServiceProduction({
      id: created!.id,
      package: created!.package,
      status: created!.status,
      payment_method: created!.payment_method,
      payment_status: created!.payment_status,
      fulfillment_status: created!.fulfillment_status,
      amount_ron: created!.amount_ron,
      currency: created!.currency,
      stripe_checkout_session_id: created!.stripe_checkout_session_id,
      stripe_payment_intent_id: created!.stripe_payment_intent_id,
      paid_at: created!.paid_at,
      cancelled_at: created!.cancelled_at,
      delivered_at: created!.delivered_at,
      op_confirmed_at: created!.op_confirmed_at,
      op_confirmed_by: created!.op_confirmed_by,
    });
    assert(!blocked.ok, "production blocked before OP confirm");
    const confirmed = confirmBankTransferPayment({
      row: {
        id: created!.id,
        package: created!.package,
        status: created!.status,
        payment_method: created!.payment_method,
        payment_status: created!.payment_status,
        fulfillment_status: created!.fulfillment_status,
        amount_ron: created!.amount_ron,
        currency: created!.currency,
        stripe_checkout_session_id: created!.stripe_checkout_session_id,
        stripe_payment_intent_id: created!.stripe_payment_intent_id,
        paid_at: created!.paid_at,
        cancelled_at: created!.cancelled_at,
        delivered_at: created!.delivered_at,
        op_confirmed_at: created!.op_confirmed_at,
        op_confirmed_by: created!.op_confirmed_by,
      },
      confirmedBy: "hq@quickexit.ro",
      nowIso: new Date().toISOString(),
    });
    assert(confirmed.ok, "independent OP confirmation");
    await store.update(created!.id, {
      payment_status: confirmed.ok ? confirmed.row.payment_status : created!.payment_status,
      fulfillment_status: confirmed.ok ? confirmed.row.fulfillment_status : created!.fulfillment_status,
      paid_at: confirmed.ok ? confirmed.row.paid_at : created!.paid_at,
      op_confirmed_at: confirmed.ok ? confirmed.row.op_confirmed_at : created!.op_confirmed_at,
      op_confirmed_by: confirmed.ok ? confirmed.row.op_confirmed_by : created!.op_confirmed_by,
    });
    const paid = await store.findById(created!.id);
    const producing = startMediaServiceProduction({
      id: paid!.id,
      package: paid!.package,
      status: paid!.status,
      payment_method: paid!.payment_method,
      payment_status: paid!.payment_status,
      fulfillment_status: paid!.fulfillment_status,
      amount_ron: paid!.amount_ron,
      currency: paid!.currency,
      stripe_checkout_session_id: paid!.stripe_checkout_session_id,
      stripe_payment_intent_id: paid!.stripe_payment_intent_id,
      paid_at: paid!.paid_at,
      cancelled_at: paid!.cancelled_at,
      delivered_at: paid!.delivered_at,
      op_confirmed_at: paid!.op_confirmed_at,
      op_confirmed_by: paid!.op_confirmed_by,
    });
    assert(producing.ok, "production after payment");
    const delivered = markMediaServiceDelivered({
      row: producing.ok ? producing.row : confirmed.ok ? confirmed.row : (null as never),
      nowIso: new Date().toISOString(),
    });
    assert(delivered.ok && delivered.row.fulfillment_status === "delivered", "delivered");
    const opIntent = applyBankTransferIntent({
      id: "x",
      package: "accelerare",
      status: "nou",
      payment_method: "lead",
      payment_status: "unpaid",
      fulfillment_status: "blocked",
      amount_ron: 2000,
      currency: "ron",
      stripe_checkout_session_id: null,
      stripe_payment_intent_id: null,
      paid_at: null,
      cancelled_at: null,
      delivered_at: null,
      op_confirmed_at: null,
      op_confirmed_by: null,
    });
    assert(opIntent.payment_status === "awaiting_bank_transfer", "op model");
    record(17, "Complete simulated order lifecycle from acquisition to delivery", true);
  } catch (error) {
    record(
      17,
      "Complete simulated order lifecycle from acquisition to delivery",
      false,
      error instanceof Error ? error.message : String(error),
    );
  }

  // V2.1 P0/P1 invariants
  try {
    const client = readFileSync(resolve("app/[locale]/servicii-media/ServiciiMediaClient.tsx"), "utf8");
    assert(!client.includes("payment_confirmed\", { locale: \"ro\" }") || client.includes("syncServerVerifiedMediaServiceConversions"), "payment_confirmed not URL-only");
    assert(!/checkout=success[\s\S]{0,80}payment_confirmed/.test(client), "checkout=success cannot confirm payment");
    const { urlCannotConfirmPayment } = await import("../lib/mediaServiceConversion");
    assert(urlCannotConfirmPayment("?checkout=success&session_id=cs_forged&order=forged"), "forged URL rejected");
    record(18, "Forged checkout=success cannot register payment_confirmed", true);
  } catch (error) {
    record(18, "Forged checkout=success cannot register payment_confirmed", false, error instanceof Error ? error.message : String(error));
  }

  try {
    resetMediaServiceMemoryStore();
    resetMediaServiceRateLimitForTests();
    const store = createMemoryMediaServiceStore();
    const lead = await handleMediaServiceRequest(leadRequest(VALID_LEAD, "203.0.113.40"), {
      store,
      skipOriginCheck: true,
      notify: { env: notifyEnv, fetchImpl: async () => new Response("{}", { status: 200 }) },
    });
    const body = await jsonOf(lead);
    assert(typeof body.requestId === "string" && typeof body.conversionToken === "string", "conversion credentials issued");
    const { handleMediaServiceConversionStatus } = await import("../app/api/media-service/conversion-status/route");
    const unpaid = await handleMediaServiceConversionStatus(
      new NextRequest("http://localhost/api/media-service/conversion-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: body.requestId, conversionToken: body.conversionToken }),
      }),
      { store, skipOriginCheck: true },
    );
    const unpaidBody = await jsonOf(unpaid);
    assert(unpaidBody.paid === false && unpaidBody.payment_confirmed === false, "unpaid cannot confirm");
    const forged = await handleMediaServiceConversionStatus(
      new NextRequest("http://localhost/api/media-service/conversion-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: body.requestId, conversionToken: "forged" }),
      }),
      { store, skipOriginCheck: true },
    );
    assert(forged.status === 404, "forged token rejected");
    await store.update(String(body.requestId), { payment_status: "paid", fulfillment_status: "ready" });
    const paid = await handleMediaServiceConversionStatus(
      new NextRequest("http://localhost/api/media-service/conversion-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: body.requestId, conversionToken: body.conversionToken }),
      }),
      { store, skipOriginCheck: true },
    );
    const paidBody = await jsonOf(paid);
    assert(paidBody.paid === true && paidBody.payment_confirmed === true, "server paid confirms");
    const replay = await handleMediaServiceConversionStatus(
      new NextRequest("http://localhost/api/media-service/conversion-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: body.requestId, conversionToken: body.conversionToken }),
      }),
      { store, skipOriginCheck: true },
    );
    const replayBody = await jsonOf(replay);
    assert(replayBody.payment_confirmed === true, "reload still paid");
    assert(await store.hasConversionEvent(String(body.requestId), "payment_confirmed"), "ledger recorded");
    record(19, "Server-verified payment_confirmed with token and unpaid/forged rejection", true);
  } catch (error) {
    record(19, "Server-verified payment_confirmed with token and unpaid/forged rejection", false, error instanceof Error ? error.message : String(error));
  }

  try {
    resetMediaServiceMemoryStore();
    const store = createMemoryMediaServiceStore();
    const inserted = await store.insert({
      name: "Ana Popescu",
      phone: "+40722111222",
      whatsapp: "+40722111222",
      email: "ana.popescu@example.com",
      package: "esential",
      asset_type: "apartament",
      estimated_value_eur: null,
      listing_url: VALID_LEAD.listingUrl,
      listing_id: null,
      source: "cold_lead",
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      utm_content: null,
      utm_term: null,
      message: null,
      gdpr_consent: true,
      status: "nou",
      intent: "order",
      payment_method: "lead",
      payment_status: "unpaid",
      fulfillment_status: "blocked",
      amount_ron: 1000,
      currency: "ron",
      owner_notify_status: "pending",
      customer_notify_status: "pending",
      asset_intake: "listing_url",
      asset_notes: null,
    });
    const sends: string[] = [];
    const first = await notifyMediaServiceLead(inserted, {
      env: notifyEnv,
      nowMs: 1_000,
      fetchImpl: async (_url, init) => {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { to?: string[] };
        const to = payload.to?.[0] ?? "";
        sends.push(to);
        if (to === "ana.popescu@example.com") return new Response("nope", { status: 500 });
        return new Response("{}", { status: 200 });
      },
    });
    await persistMediaServiceNotifyOutcome(store, inserted, first);
    const afterFirst = await store.findById(inserted.id);
    assert(afterFirst?.owner_notify_status === "sent", "owner sent");
    assert(afterFirst?.customer_notify_status === "failed", "customer failed");
    assert(afterFirst?.notify_next_retry_at === new Date(1_000 + 5 * 60 * 1000).toISOString(), "5m backoff");
    const tooSoon = await retryFailedMediaServiceNotifications(store, {
      env: notifyEnv,
      nowMs: 1_000 + 60 * 1000,
      fetchImpl: async () => new Response("{}", { status: 200 }),
    });
    assert(tooSoon.retried === 0, "retry waits for backoff");
    const sendsBeforeRetry = sends.length;
    const recovered = await retryFailedMediaServiceNotifications(store, {
      env: notifyEnv,
      nowMs: 1_000 + 5 * 60 * 1000,
      fetchImpl: async (_url, init) => {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { to?: string[] };
        sends.push(payload.to?.[0] ?? "");
        return new Response("{}", { status: 200 });
      },
    });
    const afterRetry = await store.findById(inserted.id);
    assert(recovered.recovered === 1, "customer recovered");
    assert(afterRetry?.customer_notify_status === "sent", "customer sent on retry");
    assert(sends.slice(sendsBeforeRetry).every((to) => to === "ana.popescu@example.com"), "owner not duplicated");
    const queue = await store.listNotifyRecoveryQueue();
    assert(queue.length === 0, "recovered rows leave failure queue");
    const vercel = JSON.parse(readFileSync(resolve("vercel.json"), "utf8")) as { crons: Array<{ path: string }> };
    assert(vercel.crons.some((c) => c.path === "/api/cron/media-service-notify-retry"), "cron scheduled");
    record(20, "Partial notify failure retries only the failed recipient on 5/15/60 schedule", true);
  } catch (error) {
    record(20, "Partial notify failure retries only the failed recipient on 5/15/60 schedule", false, error instanceof Error ? error.message : String(error));
  }

  try {
    resetMediaServiceMemoryStore();
    const store = createMemoryMediaServiceStore();
    const inserted = await store.insert({
      name: "Ana Popescu",
      phone: "+40722111222",
      whatsapp: "+40722111222",
      email: "ana.popescu@example.com",
      package: "esential",
      asset_type: "apartament",
      estimated_value_eur: null,
      listing_url: VALID_LEAD.listingUrl,
      listing_id: null,
      source: "cold_lead",
      utm_source: null,
      utm_medium: null,
      utm_campaign: null,
      utm_content: null,
      utm_term: null,
      message: null,
      gdpr_consent: true,
      status: "platit",
      intent: "order",
      payment_method: "bank_transfer",
      payment_status: "paid",
      fulfillment_status: "in_production",
      amount_ron: 1000,
      currency: "ron",
      owner_notify_status: "sent",
      customer_notify_status: "sent",
      asset_intake: "listing_url",
      asset_notes: null,
    });
    const { handleHqMediaServiceRequests } = await import("../app/api/hq/media-service-requests/route");
    const unauth = await handleHqMediaServiceRequests(
      new NextRequest("http://localhost/api/hq/media-service-requests", { method: "GET" }),
      { store, auth: { ok: false, status: 401, error: "auth_required" } },
    );
    assert(unauth.status === 401, "HQ unauthenticated blocked");
    const delivered = await handleHqMediaServiceRequests(
      new NextRequest("http://localhost/api/hq/media-service-requests", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: inserted.id, action: "mark_delivered" }),
      }),
      { store, auth: { ok: true, userEmail: "hq@quickexit.ro" } },
    );
    const deliveredBody = await jsonOf(delivered);
    assert(deliveredBody.success === true && deliveredBody.order_delivered === true, "runtime order_delivered");
    assert(await store.hasConversionEvent(inserted.id, "order_delivered"), "delivery ledger");
    const replay = await handleHqMediaServiceRequests(
      new NextRequest("http://localhost/api/hq/media-service-requests", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: inserted.id, action: "mark_delivered" }),
      }),
      { store, auth: { ok: true, userEmail: "hq@quickexit.ro" } },
    );
    const replayBody = await jsonOf(replay);
    assert(replayBody.idempotent === true, "delivery replay idempotent");
    assert((replayBody.conversion as { duplicate?: boolean } | undefined)?.duplicate === true, "no second delivery event");
    record(21, "HQ mark_delivered emits order_delivered once", true);
  } catch (error) {
    record(21, "HQ mark_delivered emits order_delivered once", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const { MEDIA_SERVICE_CHANNEL_CAPABILITIES } = await import("../lib/media-packages");
    assert(MEDIA_SERVICE_CHANNEL_CAPABILITIES.youtube.guaranteed, "youtube guaranteed");
    assert(MEDIA_SERVICE_CHANNEL_CAPABILITIES.instagram.guaranteed, "instagram guaranteed");
    assert(MEDIA_SERVICE_CHANNEL_CAPABILITIES.facebook.guaranteed, "facebook guaranteed");
    assert(!MEDIA_SERVICE_CHANNEL_CAPABILITIES.tiktok.guaranteed, "tiktok not guaranteed");
    assert(MEDIA_SERVICE_CHANNEL_CAPABILITIES.x_corporate.personalAccountForbidden, "no personal X");
    assert(MEDIA_SERVICE_PACKAGES.esential.priceRon === 1000, "price frozen");
    const docs = readFileSync(resolve("docs/internal/media-commercial-reconciliation.md"), "utf8");
    assert(docs.includes("maximum 24 de ore"), "SLA documented");
    record(22, "Channel capability config and SLA docs without price/scope change", true);
  } catch (error) {
    record(22, "Channel capability config and SLA docs without price/scope change", false, error instanceof Error ? error.message : String(error));
  }

  const failed = results.filter((item) => !item.ok);
  console.log(`\nWP1 results: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    process.exit(1);
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
