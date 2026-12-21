/**
 * Owner alert + customer confirmation for Servicii Media leads.
 * Never throws into the request path. Failures are persisted for retry.
 * Customer mail is sent only when the lead included an email.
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

export type MediaServiceNotifyDeps = {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
};

export type MediaServiceNotifyOutcome = {
  owner: MediaServiceNotifyStatus;
  customer: MediaServiceNotifyStatus;
  attempts: number;
  lastError: string | null;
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

export async function notifyMediaServiceLead(
  row: MediaServiceRequestRow,
  deps?: MediaServiceNotifyDeps,
): Promise<MediaServiceNotifyOutcome> {
  const attempts = (row.notify_attempts ?? 0) + 1;
  const from = resolveTransactionalFromAddress({ env: deps?.env });
  const apiKey = readEnv(deps, "RESEND_API_KEY");
  const recipients = ownerRecipients(deps);

  let owner: MediaServiceNotifyStatus = "pending";
  let customer: MediaServiceNotifyStatus = row.email ? "pending" : "skipped_no_email";
  let lastError: string | null = null;

  if (!apiKey || !from) {
    owner = "skipped_no_provider";
    if (row.email) customer = "skipped_no_provider";
    return { owner, customer, attempts, lastError: "no_provider" };
  }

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

  if (row.email) {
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

  return { owner, customer, attempts, lastError };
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
  });
}

export async function retryFailedMediaServiceNotifications(
  store: MediaServiceStore,
  deps?: MediaServiceNotifyDeps,
): Promise<{ retried: number; recovered: number }> {
  const failed = await store.listFailedNotifications();
  let recovered = 0;
  for (const row of failed) {
    const outcome = await notifyMediaServiceLead(row, deps);
    await persistMediaServiceNotifyOutcome(store, row, outcome);
    if (outcome.owner !== "failed" && outcome.customer !== "failed") recovered += 1;
  }
  return { retried: failed.length, recovered };
}
