/**
 * G03: follow-up SLA for incoming leads (listing offers, inquiries, demand offers).
 * A lead is "waiting" while status = 'new' and no `contacted` / `outcome` row exists in lead_followups.
 * Waiting longer than 2h inside the Bucharest working window triggers ONE email digest.
 * No new service: Resend (RESEND_API_KEY + RESEND_FROM) and existing alert recipients only.
 * Never logs phone, email, or message text.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { logInfo, logWarn } from "@/lib/observability";
import {
  bucharestMorningDue,
  bucharestParts,
  formatEuropeBucharest,
  PROMO_DAY_END_MS,
  PROMO_DAY_START_MS,
} from "@/lib/notifyPromoPayment";
import { parseMediaHqAlertEmails } from "@/lib/notifyMediaHq";
import { resolveTransactionalFromAddress, sanitizeEmailHeaderValue, type NotifySellerDeps } from "@/lib/notifySeller";

export const LEAD_SLA_MS = 2 * 60 * 60 * 1000;
/** Leads older than this are backlog: reported by SQL once, never alerted by the cron. */
export const LEAD_SLA_BACKLOG_FROM = "2026-12-01T00:00:00.000Z";
export const LEAD_SLA_MAX_PER_RUN = 25;

export const LEAD_KINDS = ["listing_offer", "listing_inquiry", "demand_offer"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

export type SlaLead = {
  kind: LeadKind;
  id: string;
  listingId: string | null;
  amount: number | null;
  createdAt: string;
  dueAt: string;
};

type Admin = Pick<SupabaseClient, "from">;

/** listing_offers / demand_offers.created_at are `timestamp` (UTC, no zone suffix). Treat them as UTC. */
export function parseDbTimestamp(value: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/.test(value);
  return new Date(hasZone ? value : `${value}Z`);
}

function msOfDay(date: Date): number {
  const p = bucharestParts(date);
  return ((p.hour * 60 + p.minute) * 60 + p.second) * 1000;
}

/**
 * created + 2h. If that instant falls outside 08:00-22:00 Europe/Bucharest it moves to the next 09:00,
 * so nobody is paged at night. The 09:00 / 21:00 reports still list the lead.
 */
export function leadSlaDueAt(createdAt: Date): Date {
  const raw = new Date(createdAt.getTime() + LEAD_SLA_MS);
  const ms = msOfDay(raw);
  if (ms >= PROMO_DAY_START_MS && ms <= PROMO_DAY_END_MS) return raw;
  const p = bucharestParts(raw);
  if (ms < PROMO_DAY_START_MS) return bucharestMorningDue(p.year, p.month, p.day);
  const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  return bucharestMorningDue(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

type RawLead = {
  id: string;
  listing_id?: string | null;
  demand_id?: string | null;
  offer_price?: number | string | null;
  created_at: string;
};

const SOURCES: Array<{
  kind: LeadKind;
  table: string;
  columns: string;
  amount: (row: RawLead) => number | null;
  ref: (row: RawLead) => string | null;
}> = [
  {
    kind: "listing_offer",
    table: "listing_offers",
    columns: "id, listing_id, offer_price, created_at",
    amount: (r) => (r.offer_price == null ? null : Number(r.offer_price)),
    ref: (r) => r.listing_id ?? null,
  },
  {
    kind: "listing_inquiry",
    table: "listing_inquiries",
    columns: "id, listing_id, created_at",
    amount: () => null,
    ref: (r) => r.listing_id ?? null,
  },
  {
    kind: "demand_offer",
    table: "demand_offers",
    columns: "id, demand_id, offer_price, created_at",
    amount: (r) => (r.offer_price == null ? null : Number(r.offer_price)),
    ref: (r) => r.demand_id ?? null,
  },
];

export type SlaScan = { breaches: SlaLead[]; waiting: number; error: string | null };

/** Read-only. Leads past their due time, still `new`, with no contacted/outcome/sla_alert row. */
export async function findSlaBreaches(admin: Admin, now: Date): Promise<SlaScan> {
  const waitingLeads: SlaLead[] = [];
  for (const source of SOURCES) {
    const { data, error } = await admin
      .from(source.table)
      .select(source.columns)
      .eq("status", "new")
      .gte("created_at", LEAD_SLA_BACKLOG_FROM)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) return { breaches: [], waiting: 0, error: `read_${source.table}` };
    for (const row of (data ?? []) as unknown as RawLead[]) {
      const created = parseDbTimestamp(row.created_at);
      if (Number.isNaN(created.getTime())) continue;
      waitingLeads.push({
        kind: source.kind,
        id: row.id,
        listingId: source.ref(row),
        amount: source.amount(row),
        createdAt: created.toISOString(),
        dueAt: leadSlaDueAt(created).toISOString(),
      });
    }
  }
  if (waitingLeads.length === 0) return { breaches: [], waiting: 0, error: null };

  const { data: marks, error: marksError } = await admin
    .from("lead_followups")
    .select("lead_kind, lead_id, event_type")
    .in("lead_id", waitingLeads.map((l) => l.id))
    .in("event_type", ["contacted", "outcome", "sla_alert"]);
  if (marksError) return { breaches: [], waiting: waitingLeads.length, error: "read_lead_followups" };

  const handled = new Set(
    ((marks ?? []) as Array<{ lead_kind: string; lead_id: string }>).map((m) => `${m.lead_kind}:${m.lead_id}`),
  );
  const breaches = waitingLeads.filter(
    (l) => !handled.has(`${l.kind}:${l.id}`) && new Date(l.dueAt).getTime() <= now.getTime(),
  );
  return { breaches, waiting: waitingLeads.length, error: null };
}

export function resolveLeadSlaRecipients(deps?: NotifySellerDeps): string[] {
  const env = deps?.env ?? process.env;
  for (const key of ["LEAD_SLA_ALERT_EMAILS", "MEDIA_HQ_ALERT_EMAILS", "PROMO_NOTIFY_EMAIL"]) {
    const list = parseMediaHqAlertEmails(env[key]);
    if (list.length > 0) return list;
  }
  return [];
}

const KIND_LABEL: Record<LeadKind, string> = {
  listing_offer: "Ofertă pe anunț",
  listing_inquiry: "Cerere / vizionare",
  demand_offer: "Ofertă la cerere",
};

export function buildLeadSlaEmail(input: {
  from: string;
  to: string[];
  breaches: SlaLead[];
  hqUrl: string;
  now: Date;
}): { from: string; to: string[]; subject: string; text: string } {
  const n = input.breaches.length;
  const subject = sanitizeEmailHeaderValue(
    `[QuickExit] ${n} ${n === 1 ? "lead necontactat" : "lead-uri necontactate"} peste 2 ore`,
    120,
  );
  const lines = [
    "Lead-uri noi fără contactare înregistrată, peste SLA-ul de 2 ore (ore lucrătoare, Europe/Bucharest).",
    "Marchezi contactul din HQ (POST /api/hq/followups) sau scrie-i CTO Bot; alerta nu se repetă pentru același lead.",
    "",
  ];
  for (const b of input.breaches) {
    const ageH = Math.max(0, (input.now.getTime() - new Date(b.createdAt).getTime()) / 3_600_000);
    lines.push(
      `- ${KIND_LABEL[b.kind]} · ${b.id}`,
      `  primit: ${formatEuropeBucharest(b.createdAt)} (acum ${ageH.toFixed(1)} h)` +
        (b.amount != null && Number.isFinite(b.amount) ? ` · sumă: ${b.amount}` : ""),
    );
  }
  lines.push("", `HQ: ${input.hqUrl}`);
  return { from: input.from, to: input.to, subject, text: lines.join("\n") };
}

export type LeadSlaRunResult = {
  mode: "dry_run" | "live";
  waiting: number;
  breaches: number;
  claimed: number;
  email: "sent" | "skipped" | "failed" | "none";
  emailReason: string | null;
  error: string | null;
  /** Only ids and kinds. No contact data. */
  leads: Array<{ kind: LeadKind; id: string; createdAt: string }>;
};

/**
 * dryRun: read only, returns what would be alerted.
 * live: claim one `sla_alert` row per lead first (unique index), email the claimed ones,
 * and release the claims if the email fails so the next run retries.
 */
export async function runLeadSlaCheck(input: {
  admin: Admin;
  now?: Date;
  dryRun?: boolean;
  deps?: NotifySellerDeps;
  correlationId?: string | null;
}): Promise<LeadSlaRunResult> {
  const now = input.now ?? new Date();
  const dryRun = Boolean(input.dryRun);
  const scan = await findSlaBreaches(input.admin, now);
  const base: LeadSlaRunResult = {
    mode: dryRun ? "dry_run" : "live",
    waiting: scan.waiting,
    breaches: scan.breaches.length,
    claimed: 0,
    email: "none",
    emailReason: null,
    error: scan.error,
    leads: scan.breaches.map((b) => ({ kind: b.kind, id: b.id, createdAt: b.createdAt })),
  };
  if (scan.error || dryRun || scan.breaches.length === 0) return base;

  const candidates = scan.breaches.slice(0, LEAD_SLA_MAX_PER_RUN);
  const claimed: Array<{ lead: SlaLead; rowId: string }> = [];
  for (const lead of candidates) {
    const { data, error } = await input.admin
      .from("lead_followups")
      .insert({ lead_kind: lead.kind, lead_id: lead.id, event_type: "sla_alert", actor: "system" })
      .select("id")
      .maybeSingle();
    if (error) {
      if (error.code !== "23505") base.error = "claim_failed";
      continue;
    }
    if (data?.id) claimed.push({ lead, rowId: String(data.id) });
  }
  base.claimed = claimed.length;
  if (claimed.length === 0) return base;

  const release = async () => {
    await input.admin.from("lead_followups").delete().in("id", claimed.map((c) => c.rowId));
    base.claimed = 0;
  };

  const env = input.deps?.env ?? process.env;
  const recipients = resolveLeadSlaRecipients(input.deps);
  const apiKey = String(env.RESEND_API_KEY ?? "").trim();
  const from = resolveTransactionalFromAddress(input.deps);
  if (recipients.length === 0 || !apiKey || !from) {
    await release();
    base.email = "skipped";
    base.emailReason = recipients.length === 0 ? "missing_recipient" : "no_provider";
    logWarn({
      component: "lead_sla",
      operation: "alert",
      result: "warn",
      error_code: base.emailReason,
      correlation_id: input.correlationId ?? null,
      breaches: base.breaches,
    });
    return base;
  }

  const site = String(env.NEXT_PUBLIC_SITE_URL ?? env.NEXT_PUBLIC_BASE_URL ?? "").trim() || "https://www.quickexit.ro";
  const email = buildLeadSlaEmail({
    from,
    to: recipients,
    breaches: claimed.map((c) => c.lead),
    hqUrl: `${site.replace(/\/$/, "")}/ro/hq-admin`,
    now,
  });
  try {
    const fetchImpl = input.deps?.fetchImpl ?? fetch;
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(email),
    });
    if (!response.ok) {
      await release();
      base.email = "failed";
      base.emailReason = `http_${response.status}`;
      logWarn({
        component: "lead_sla",
        operation: "alert",
        result: "warn",
        error_code: "send_failed",
        correlation_id: input.correlationId ?? null,
        httpStatus: response.status,
      });
      return base;
    }
  } catch {
    await release();
    base.email = "failed";
    base.emailReason = "send_threw";
    return base;
  }
  base.email = "sent";
  logInfo({
    component: "lead_sla",
    operation: "alert",
    result: "ok",
    correlation_id: input.correlationId ?? null,
    claimed: base.claimed,
  });
  return base;
}
