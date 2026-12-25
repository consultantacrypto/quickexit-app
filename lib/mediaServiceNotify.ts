/**
 * Owner alert + customer confirmation for Servicii Media leads.
 * Never throws into the request path. Failures are persisted for retry.
 * Customer mail is sent only when the lead included an email.
 * Retries skip any recipient side that already succeeded.
 */

import {
  resolveTransactionalFromAddress,
  sanitizeEmailHeaderValue,
} from "@/lib/notifySeller";
import { parseMediaHqAlertEmails } from "@/lib/notifyMediaHq";
import { companyInfo } from "@/lib/company";
import {
  MEDIA_SERVICE_BANK_TRANSFER,
  bankTransferReference,
  type MediaServiceNotifyStatus,
} from "@/lib/mediaServiceCommercial";
import type { MediaServiceRequestRow, MediaServiceStore } from "@/lib/mediaServiceStore";
import { MEDIA_SERVICE_PACKAGES } from "@/lib/media-packages";

export const MEDIA_SERVICE_NOTIFY_RETRY_DELAYS_MS = [
  5 * 60 * 1000,
  15 * 60 * 1000,
  60 * 60 * 1000,
] as const;

export type MediaServiceNotifyDeps = {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  nowMs?: number;
};

export type MediaServiceNotifyOutcome = {
  owner: MediaServiceNotifyStatus;
  customer: MediaServiceNotifyStatus;
  attempts: number;
  lastError: string | null;
  ownerAttempts: number;
  customerAttempts: number;
  ownerLastAttemptAt: string | null;
  customerLastAttemptAt: string | null;
  nextRetryAt: string | null;
  exhausted: boolean;
};

function readEnv(deps: MediaServiceNotifyDeps | undefined, key: string): string {
  const bag = deps?.env ?? process.env;
  return String(bag[key] ?? "").trim();
}

function ownerRecipients(deps?: MediaServiceNotifyDeps): string[] {
  const dedicated = parseMediaHqAlertEmails(readEnv(deps, "MEDIA_SERVICE_ALERT_EMAILS"));
  if (dedicated.length) return dedicated;
  return parseMediaHqAlertEmails(readEnv(deps, "MEDIA_HQ_ALERT_EMAILS"));
}

function nowIso(deps?: MediaServiceNotifyDeps): string {
  return new Date(deps?.nowMs ?? Date.now()).toISOString();
}

export function nextNotifyRetryAt(failedRetryCount: number, fromMs: number): string | null {
  const delay = MEDIA_SERVICE_NOTIFY_RETRY_DELAYS_MS[failedRetryCount];
  if (delay == null) return null;
  return new Date(fromMs + delay).toISOString();
}

async function sendResendEmail(
  payload: { from: string; to: string[]; subject: string; text: string },
  deps?: MediaServiceNotifyDeps,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = readEnv(deps, "RESEND_API_KEY");
  const from = resolveTransactionalFromAddress({ env: deps?.env });
  if (!apiKey || !from) return { ok: false, error: "no_provider" };

  try {
    const fetchImpl = deps?.fetchImpl ?? fetch;
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...payload, from }),
    });
    if (!response.ok) {
      return { ok: false, error: `provider_${response.status}` };
    }
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "send_threw";
    return { ok: false, error: message.slice(0, 120) };
  }
}

export function buildMediaServiceOwnerEmail(row: MediaServiceRequestRow): {
  subject: string;
  text: string;
} {
  const pkg = MEDIA_SERVICE_PACKAGES[row.package]?.name ?? row.package;
  return {
    subject: `[QuickExit Servicii Media] Cerere nouă — ${sanitizeEmailHeaderValue(pkg)}`,
    text: [
      "Cerere nouă Servicii Media.",
      `ID: ${row.id}`,
      `Pachet: ${pkg}`,
      `Tip activ: ${row.asset_type}`,
      `Intake: ${row.asset_intake}`,
      `Anunț: ${row.listing_url}`,
      `Plată: ${row.payment_method} / ${row.payment_status}`,
      `Sursă: ${row.source}`,
      row.utm_source ? `UTM source: ${row.utm_source}` : null,
      "Datele de contact rămân în HQ / baza de date. Răspunde din evidența internă.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildMediaServiceCustomerEmail(row: MediaServiceRequestRow): {
  subject: string;
  text: string;
} {
  const pkg = MEDIA_SERVICE_PACKAGES[row.package]?.name ?? row.package;
  const lines = [
    `Salut ${sanitizeEmailHeaderValue(row.name, 80)},`,
    "",
    "Am înregistrat cererea ta pentru QuickExit Servicii Media.",
    `Pachet: ${pkg}`,
    `Referință: ${bankTransferReference(row.id)}`,
    "Te contactăm în cel mult 24 de ore.",
  ];
  if (row.payment_method === "bank_transfer") {
    lines.push(
      "",
      "Ai ales plata prin ordin de plată.",
      MEDIA_SERVICE_BANK_TRANSFER.instructions,
      MEDIA_SERVICE_BANK_TRANSFER.confirmation,
    );
  }
  lines.push("", companyInfo.publicEmail);
  return {
    subject: "Am primit cererea ta — QuickExit Servicii Media",
    text: lines.join("\n"),
  };
}

function sideAlreadyDelivered(status: MediaServiceNotifyStatus): boolean {
  return status === "sent" || status === "skipped_no_email";
}

export async function notifyMediaServiceLead(
  row: MediaServiceRequestRow,
  deps?: MediaServiceNotifyDeps,
): Promise<MediaServiceNotifyOutcome> {
  const stamp = nowIso(deps);
  const fromMs = deps?.nowMs ?? Date.now();
  const from = resolveTransactionalFromAddress({ env: deps?.env });
  const apiKey = readEnv(deps, "RESEND_API_KEY");
  const recipients = ownerRecipients(deps);

  let owner: MediaServiceNotifyStatus = row.owner_notify_status;
  let customer: MediaServiceNotifyStatus = row.email
    ? row.customer_notify_status
    : "skipped_no_email";
  let lastError: string | null = row.last_notify_error;
  let ownerAttempts = row.owner_notify_attempts ?? 0;
  let customerAttempts = row.customer_notify_attempts ?? 0;
  let ownerLast = row.owner_notify_last_attempt_at;
  let customerLast = row.customer_notify_last_attempt_at;

  if (!apiKey || !from) {
    if (!sideAlreadyDelivered(owner)) owner = "skipped_no_provider";
    if (row.email && !sideAlreadyDelivered(customer)) customer = "skipped_no_provider";
    return {
      owner,
      customer,
      attempts: (row.notify_attempts ?? 0) + 1,
      lastError: "no_provider",
      ownerAttempts,
      customerAttempts,
      ownerLastAttemptAt: ownerLast,
      customerLastAttemptAt: customerLast,
      nextRetryAt: null,
      exhausted: false,
    };
  }

  if (!sideAlreadyDelivered(owner)) {
    ownerAttempts += 1;
    ownerLast = stamp;
    if (recipients.length === 0) {
      owner = "skipped_missing_recipient";
    } else {
      const ownerMail = buildMediaServiceOwnerEmail(row);
      const sent = await sendResendEmail(
        { from, to: recipients, subject: ownerMail.subject, text: ownerMail.text },
        deps,
      );
      if (sent.ok) {
        owner = "sent";
      } else {
        owner = "failed";
        lastError = sent.error;
        console.warn("[media-service/notify] owner send failed", {
          requestId: row.id,
          error: sent.error,
        });
      }
    }
  }

  if (row.email && !sideAlreadyDelivered(customer)) {
    customerAttempts += 1;
    customerLast = stamp;
    const customerMail = buildMediaServiceCustomerEmail(row);
    const sent = await sendResendEmail(
      { from, to: [row.email], subject: customerMail.subject, text: customerMail.text },
      deps,
    );
    if (sent.ok) {
      customer = "sent";
    } else {
      customer = "failed";
      lastError = sent.error;
      console.warn("[media-service/notify] customer send failed", {
        requestId: row.id,
        error: sent.error,
      });
    }
  }

  const stillFailed = owner === "failed" || customer === "failed";
  const failedRetryCount = Math.max(ownerAttempts, customerAttempts, 1) - 1;
  const nextRetryAt = stillFailed ? nextNotifyRetryAt(failedRetryCount, fromMs) : null;
  const exhausted = stillFailed && nextRetryAt == null;

  return {
    owner,
    customer,
    attempts: (row.notify_attempts ?? 0) + 1,
    lastError: stillFailed ? lastError : null,
    ownerAttempts,
    customerAttempts,
    ownerLastAttemptAt: ownerLast,
    customerLastAttemptAt: customerLast,
    nextRetryAt,
    exhausted,
  };
}

export async function persistMediaServiceNotifyOutcome(
  store: MediaServiceStore,
  row: MediaServiceRequestRow,
  outcome: MediaServiceNotifyOutcome,
): Promise<MediaServiceRequestRow | null> {
  return store.update(row.id, {
    owner_notify_status: outcome.owner,
    customer_notify_status: outcome.customer,
    notify_attempts: outcome.attempts,
    last_notify_error: outcome.lastError,
    owner_notify_attempts: outcome.ownerAttempts,
    customer_notify_attempts: outcome.customerAttempts,
    owner_notify_last_attempt_at: outcome.ownerLastAttemptAt,
    customer_notify_last_attempt_at: outcome.customerLastAttemptAt,
    notify_next_retry_at: outcome.nextRetryAt,
    notify_exhausted: outcome.exhausted,
  });
}

export async function retryFailedMediaServiceNotifications(
  store: MediaServiceStore,
  deps?: MediaServiceNotifyDeps,
): Promise<{ retried: number; recovered: number; exhausted: number }> {
  const failed = await store.listFailedNotifications(nowIso(deps));
  let recovered = 0;
  let exhausted = 0;
  for (const row of failed) {
    const outcome = await notifyMediaServiceLead(row, deps);
    await persistMediaServiceNotifyOutcome(store, row, outcome);
    if (outcome.owner !== "failed" && outcome.customer !== "failed") recovered += 1;
    if (outcome.exhausted) exhausted += 1;
  }
  return { retried: failed.length, recovered, exhausted };
}

export function publicNotifyRecoveryView(row: MediaServiceRequestRow) {
  return {
    id: row.id,
    package: row.package,
    owner_notify_status: row.owner_notify_status,
    customer_notify_status: row.customer_notify_status,
    owner_notify_attempts: row.owner_notify_attempts,
    customer_notify_attempts: row.customer_notify_attempts,
    notify_attempts: row.notify_attempts,
    last_notify_error: row.last_notify_error,
    notify_next_retry_at: row.notify_next_retry_at,
    notify_exhausted: row.notify_exhausted,
    owner_notify_last_attempt_at: row.owner_notify_last_attempt_at,
    customer_notify_last_attempt_at: row.customer_notify_last_attempt_at,
  };
}
