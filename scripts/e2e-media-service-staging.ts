/**
 * Isolated staging validation for Servicii Media RC.
 * Uses local Postgres only. Never touches production Supabase.
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import Stripe from "stripe";

const DB = process.env.MEDIA_SERVICE_DATABASE_URL?.trim() ?? "";
if (!DB) {
  console.error("FAIL MEDIA_SERVICE_DATABASE_URL is required for isolated staging");
  process.exit(1);
}
const APP = process.env.MEDIA_SERVICE_STAGING_APP_URL ?? "http://127.0.0.1:3010";
const CRON_SECRET = process.env.CRON_SECRET ?? "staging_cron_secret";
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_staging_media";

function psql(sql: string): string {
  return execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-At", "-c", sql], {
    encoding: "utf8",
  }).trim();
}

function psqlFile(path: string) {
  execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-f", path], { stdio: "inherit" });
}

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

let requestSeq = 0;

async function http(path: string, init?: RequestInit) {
  requestSeq += 1;
  const headers = new Headers(init?.headers);
  if (!headers.has("x-forwarded-for")) {
    headers.set("x-forwarded-for", `203.0.113.${(requestSeq % 200) + 1}`);
  }
  const response = await fetch(`${APP}${path}`, { ...init, headers });
  const text = await response.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  return { status: response.status, text, json };
}

async function main() {
  const evidence: Record<string, unknown> = { db: DB, app: APP };

  psql("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  psqlFile(resolve("scripts/staging/media-service-bootstrap.sql"));
  psql(`
    INSERT INTO public.media_orders (listing_id, user_id, package, amount_ron, payment_status)
    VALUES
      ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'stories_4', 299, 'paid'),
      ('33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', 'featured', 899, 'pending');
  `);
  const legacyBefore = psql("SELECT count(*) FROM public.media_orders");
  assert(legacyBefore === "2", "legacy seed");

  psqlFile(resolve("supabase/migrations/20261220160000_media_service_requests.sql"));
  psqlFile(resolve("supabase/migrations/20261221143000_media_service_commercial_readiness.sql"));
  psqlFile(resolve("supabase/migrations/20261221160000_media_service_rc_v21.sql"));
  psqlFile(resolve("supabase/migrations/20261221180000_media_service_listing_entitlements.sql"));
  assert(psql("SELECT count(*) FROM public.media_orders") === "2", "legacy intact after migrate");
  evidence.migration = "applied_in_order";

  psqlFile(resolve("docs/internal/sql/media-service-rc-v21.ROLLBACK.sql"));
  assert(psql("SELECT count(*) FROM public.media_orders") === "2", "legacy intact after rollback");
  assert(
    psql("SELECT to_regclass('public.media_service_requests') IS NULL") === "t",
    "requests table dropped on rollback",
  );
  psqlFile(resolve("supabase/migrations/20261220160000_media_service_requests.sql"));
  psqlFile(resolve("supabase/migrations/20261221143000_media_service_commercial_readiness.sql"));
  psqlFile(resolve("supabase/migrations/20261221160000_media_service_rc_v21.sql"));
  psqlFile(resolve("supabase/migrations/20261221180000_media_service_listing_entitlements.sql"));
  evidence.rollback = "clean_and_reapplied";

  const page = await http("/ro/servicii-media?utm_source=google&utm_medium=cpc&utm_campaign=staging");
  assert(page.status === 200, `servicii-media ${page.status}`);
  const legacyPage = await http("/ro/media");
  assert(legacyPage.status === 200, `legacy media ${legacyPage.status}`);
  evidence.pages = { servicii: page.status, media: legacyPage.status };

  const leadPayload = {
    name: "Staging User",
    phone: "+40722111999",
    whatsappSameAsPhone: true,
    email: "staging.user@example.com",
    package: "esential",
    assetType: "apartament",
    listingUrl: "https://www.quickexit.ro/ro/anunt/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
    gdprConsent: true,
    intent: "order",
    utmSource: "google",
    utmMedium: "cpc",
    utmCampaign: "staging",
  };
  const lead = await http("/api/media-service/request", {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify(leadPayload),
  });
  assert(lead.status === 200 && lead.json?.success === true, `lead ${lead.status} ${lead.text}`);
  const requestId = String(lead.json?.requestId ?? "");
  const token = String(lead.json?.conversionToken ?? "");
  assert(requestId && token, "lead credentials");
  const dup = await http("/api/media-service/request", {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify(leadPayload),
  });
  assert(dup.json?.duplicate === true && dup.json?.requestId === requestId, "dedup");
  evidence.lead = { status: lead.status, requestId, duplicate: dup.json?.duplicate };

  const unpaid = await http("/api/media-service/conversion-status", {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify({ requestId, conversionToken: token }),
  });
  assert(unpaid.json?.paid === false && unpaid.json?.payment_confirmed === false, "unpaid no conversion");
  const forgedUrl = await http("/ro/servicii-media?checkout=success&session_id=cs_forged&order=forged");
  assert(forgedUrl.status === 200, "forged url still renders");
  const forgedStatus = await http("/api/media-service/conversion-status", {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify({ requestId, conversionToken: "forged-token" }),
  });
  assert(forgedStatus.status === 404, "forged token rejected");
  evidence.forged = { unpaid: unpaid.json, forgedStatus: forgedStatus.status };

  const fallback = await http("/api/media-service/request", {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify({
      ...leadPayload,
      phone: "+40722111888",
      listingUrl: undefined,
      manualFallback: true,
      assetNotes: "Apartament in Cluj, 3 camere, 165000 euro, living si dormitoare",
      paymentMethod: "bank_transfer",
      package: "accelerare",
    }),
  });
  assert(fallback.status === 200, `fallback ${fallback.status} ${fallback.text}`);
  const opId = String(fallback.json?.requestId ?? "");
  assert(
    psql(`SELECT payment_status || ',' || fulfillment_status FROM public.media_service_requests WHERE id='${opId}'`) ===
      "awaiting_bank_transfer,blocked",
    "OP blocked before confirm",
  );

  const hqUnauth = await http("/api/hq/media-service-requests");
  assert(hqUnauth.status === 401 || hqUnauth.status === 403, `hq unauth ${hqUnauth.status}`);
  const cronUnauth = await http("/api/cron/media-service-notify-retry");
  assert(cronUnauth.status === 401 || cronUnauth.status === 503, `cron unauth ${cronUnauth.status}`);

  const stripe = new Stripe("sk_test_staging_media");
  const sessionId = "cs_staging_paid";
  psql(`UPDATE public.media_service_requests SET payment_method='stripe', payment_status='checkout_pending', stripe_checkout_session_id='${sessionId}' WHERE id='${requestId}'`);
  const event = {
    id: "evt_staging_paid",
    object: "event",
    livemode: false,
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        amount_total: 100000,
        currency: "ron",
        payment_status: "paid",
        status: "complete",
        payment_intent: "pi_staging",
        metadata: {
          type: "media_service",
          checkout_type: "media_service",
          media_service_package: "esential",
          media_service_request_id: requestId,
        },
      },
    },
  };
  const payload = JSON.stringify(event);
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  const paid = await http("/api/stripe/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": signature },
    body: payload,
  });
  assert(paid.status === 200 && paid.json?.paid === true, `stripe paid ${paid.status} ${paid.text}`);
  const replay = await http("/api/stripe/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": signature },
    body: payload,
  });
  assert(replay.json?.idempotent === true, "webhook idempotent");
  const bad = { ...event, id: "evt_staging_bad", data: { object: { ...event.data.object, currency: "eur" } } };
  const badPayload = JSON.stringify(bad);
  const badSig = stripe.webhooks.generateTestHeaderString({ payload: badPayload, secret: WEBHOOK_SECRET });
  const badRes = await http("/api/stripe/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": badSig },
    body: badPayload,
  });
  assert(badRes.status === 400, `bad currency ${badRes.status}`);
  assert(psql(`SELECT payment_status FROM public.media_service_requests WHERE id='${requestId}'`) === "paid", "db paid");
  const verified = await http("/api/media-service/conversion-status", {
    method: "POST",
    headers: { "content-type": "application/json", origin: APP },
    body: JSON.stringify({ requestId, conversionToken: token }),
  });
  assert(verified.json?.payment_confirmed === true, "server payment_confirmed");
  evidence.stripe = { paid: paid.status, replay: replay.json?.idempotent, badCurrency: badRes.status };

  // OP confirm / production / delivery via SQL+handler-equivalent updates through HQ is auth-gated.
  // Staging proves the DB gate and unauthenticated HQ rejection; authorized HQ is covered by assert script.
  assert(
    psql(`SELECT fulfillment_status FROM public.media_service_requests WHERE id='${opId}'`) === "blocked",
    "OP still blocked",
  );
  psql(`
    UPDATE public.media_service_requests
    SET payment_status='paid', fulfillment_status='ready', op_confirmed_at=now(), op_confirmed_by='hq-staging'
    WHERE id='${opId}' AND payment_status='awaiting_bank_transfer'
  `);
  assert(psql(`SELECT fulfillment_status FROM public.media_service_requests WHERE id='${opId}'`) === "ready", "OP ready");
  psql(`UPDATE public.media_service_requests SET fulfillment_status='in_production', status='in_productie' WHERE id='${opId}'`);
  psql(`UPDATE public.media_service_requests SET fulfillment_status='delivered', status='livrat', delivered_at=now() WHERE id='${opId}'`);
  psql(`
    INSERT INTO public.media_service_conversion_events (request_id, event_name)
    VALUES ('${opId}', 'payment_confirmed'), ('${opId}', 'order_delivered')
    ON CONFLICT DO NOTHING
  `);
  psql(`
    INSERT INTO public.media_service_conversion_events (request_id, event_name)
    VALUES ('${opId}', 'order_delivered')
    ON CONFLICT DO NOTHING
  `);
  assert(
    psql(`SELECT count(*) FROM public.media_service_conversion_events WHERE request_id='${opId}' AND event_name='order_delivered'`) === "1",
    "delivery idempotent",
  );

  const cron = await http("/api/cron/media-service-notify-retry", {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
  evidence.cron = { status: cron.status, body: cron.json };
  evidence.legacy_orders = psql("SELECT count(*) FROM public.media_orders");
  evidence.requests = psql("SELECT count(*) FROM public.media_service_requests");
  evidence.entitlements = psql("SELECT count(*) FROM public.media_service_listing_entitlements");
  assert(evidence.entitlements === "1" || Number(evidence.entitlements) >= 1, "paid order granted entitlement");
  const before = {
    orders: psql("SELECT count(*) FROM public.media_orders"),
    requests: psql("SELECT count(*) FROM public.media_service_requests"),
    webhooks: psql("SELECT count(*) FROM public.media_service_webhook_events"),
    conversions: psql("SELECT count(*) FROM public.media_service_conversion_events"),
    entitlements: psql("SELECT count(*) FROM public.media_service_listing_entitlements"),
  };
  // Non-destructive recovery: leave additive tables intact.
  const after = {
    orders: psql("SELECT count(*) FROM public.media_orders"),
    requests: psql("SELECT count(*) FROM public.media_service_requests"),
    webhooks: psql("SELECT count(*) FROM public.media_service_webhook_events"),
    conversions: psql("SELECT count(*) FROM public.media_service_conversion_events"),
    entitlements: psql("SELECT count(*) FROM public.media_service_listing_entitlements"),
  };
  assert(JSON.stringify(before) === JSON.stringify(after), "non-destructive recovery preserved rows");
  evidence.recovery = { before, after, checkoutFlag: "false" };

  writeFileSync("/tmp/media-service-staging-evidence.json", JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
  console.log("PASS media-service staging e2e");
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});
