/**
 * G03: lead follow-up SLA. CI-safe: fake Supabase, fake Resend, no network.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseFollowupBody } from "../lib/leadFollowups";
import {
  LEAD_SLA_BACKLOG_FROM,
  buildLeadSlaEmail,
  findSlaBreaches,
  leadSlaDueAt,
  parseDbTimestamp,
  resolveLeadSlaRecipients,
  runLeadSlaCheck,
} from "../lib/leadSla";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}
function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

// ---- due-time rules (Europe/Bucharest = UTC+2 in December) ----
const iso = (d: Date) => d.toISOString();
assert(iso(leadSlaDueAt(new Date("2026-12-04T08:00:00Z"))) === "2026-12-04T10:00:00.000Z", "10:00 EET lead is due 12:00 EET");
assert(iso(leadSlaDueAt(new Date("2026-12-04T19:30:00Z"))) === "2026-12-05T07:00:00.000Z", "21:30 EET lead is due next 09:00 EET");
assert(iso(leadSlaDueAt(new Date("2026-12-04T02:00:00Z"))) === "2026-12-04T07:00:00.000Z", "04:00 EET lead is due 09:00 EET");
assert(iso(leadSlaDueAt(new Date("2026-12-02T10:26:09.955Z"))) === "2026-12-02T12:26:09.955Z", "Murighiol offer would have been due 14:26 EET");
assert(iso(leadSlaDueAt(new Date("2026-07-04T08:00:00Z"))) === "2026-07-04T10:00:00.000Z", "summer time (UTC+3) 11:00 EEST lead is due 13:00 EEST");
assert(parseDbTimestamp("2026-12-02T10:26:09.955553").toISOString() === "2026-12-02T10:26:09.955Z", "zone-less timestamp read as UTC");
assert(parseDbTimestamp("2026-12-02T10:26:09+00:00").toISOString() === "2026-12-02T10:26:09.000Z", "zoned timestamp kept");

// ---- fake supabase ----
type Row = Record<string, unknown>;
function fakeAdmin(tables: Record<string, Row[]>, opts: { failInsertFor?: string } = {}) {
  const db: Record<string, Row[]> = JSON.parse(JSON.stringify(tables));
  let seq = 0;
  function from(table: string) {
    const filters: Array<(r: Row) => boolean> = [];
    let op: "select" | "insert" | "delete" = "select";
    let payload: Row | null = null;
    const b: Record<string, unknown> = {};
    const run = (): { data: unknown; error: { code?: string } | null } => {
      const rows = (db[table] ??= []);
      if (op === "insert") {
        if (opts.failInsertFor && payload?.lead_id === opts.failInsertFor) return { data: null, error: { code: "XX000" } };
        const dup = rows.some(
          (r) => r.event_type === "sla_alert" && payload?.event_type === "sla_alert" && r.lead_kind === payload.lead_kind && r.lead_id === payload.lead_id,
        );
        if (dup) return { data: null, error: { code: "23505" } };
        const row = { id: `fu-${++seq}`, ...payload };
        rows.push(row);
        return { data: row, error: null };
      }
      if (op === "delete") {
        db[table] = rows.filter((r) => !filters.every((f) => f(r)));
        return { data: null, error: null };
      }
      return { data: rows.filter((r) => filters.every((f) => f(r))), error: null };
    };
    b.select = () => b;
    b.insert = (p: Row) => { op = "insert"; payload = p; return b; };
    b.delete = () => { op = "delete"; return b; };
    b.eq = (k: string, v: unknown) => { filters.push((r) => r[k] === v); return b; };
    b.in = (k: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[k])); return b; };
    b.gte = (k: string, v: string) => { filters.push((r) => String(r[k]) >= v.replace("Z", "")); return b; };
    b.order = () => b;
    b.limit = () => b;
    b.maybeSingle = () => Promise.resolve(run());
    b.then = (resolveFn: (v: unknown) => unknown) => Promise.resolve(run()).then(resolveFn);
    return b;
  }
  return { admin: { from } as never, db };
}

async function main() {
const NOW = new Date("2026-12-04T09:00:00Z"); // 11:00 EET
const lead = (id: string, created: string, status = "new"): Row => ({ id, listing_id: "L1", offer_price: 3500000, status, created_at: created });
const base = {
  listing_offers: [
    lead("o-late", "2026-12-04T05:00:00"), // 07:00 EET, due 09:00 EET (07:00Z) -> breach
    lead("o-fresh", "2026-12-04T08:30:00"), // 10:30 EET, due 12:30 EET -> not yet
    lead("o-handled", "2026-12-04T04:00:00"),
    lead("o-closed", "2026-12-04T04:00:00", "accepted"),
    lead("o-backlog", "2026-11-01T04:00:00"), // before backlog cutoff -> ignored
  ],
  listing_inquiries: [{ id: "i-late", listing_id: "L2", status: "new", created_at: "2026-12-03T08:00:00+00:00" }],
  demand_offers: [],
  lead_followups: [{ id: "f0", lead_kind: "listing_offer", lead_id: "o-handled", event_type: "contacted" }],
};
assert(LEAD_SLA_BACKLOG_FROM.startsWith("2026-12-01"), "backlog cutoff pinned");

const scan = await findSlaBreaches(fakeAdmin(base).admin, NOW);
const ids = scan.breaches.map((b) => b.id).sort();
assert(scan.error === null, "scan ok");
assert(ids.join(",") === "i-late,o-late", `breaches are late + unhandled only (got ${ids.join(",")})`);

// dry run: nothing written, nothing sent
let sent = 0;
const env = { RESEND_API_KEY: "re_test", RESEND_FROM: "QE <a@example.com>", PROMO_NOTIFY_EMAIL: "ops@example.com" };
const fetchOk = (async () => { sent++; return { ok: true, status: 200 } as Response; }) as unknown as typeof fetch;
const dryEnv = fakeAdmin(base);
const dry = await runLeadSlaCheck({ admin: dryEnv.admin, now: NOW, dryRun: true, deps: { env, fetchImpl: fetchOk } });
assert(dry.mode === "dry_run" && dry.breaches === 2 && sent === 0, "dry run reports, sends nothing");
assert(dryEnv.db.lead_followups!.length === 1, "dry run writes nothing");
assert(!JSON.stringify(dry).match(/phone|buyer_|offer_price|"message"/i), "result carries no contact fields");

// live: claims, sends once, second run is silent
const live = fakeAdmin(base);
const first = await runLeadSlaCheck({ admin: live.admin, now: NOW, deps: { env, fetchImpl: fetchOk } });
assert(first.email === "sent" && first.claimed === 2 && sent === 1, "live run sends one digest for both leads");
assert(live.db.lead_followups!.filter((r) => r.event_type === "sla_alert").length === 2, "one sla_alert claim per lead");
const second = await runLeadSlaCheck({ admin: live.admin, now: NOW, deps: { env, fetchImpl: fetchOk } });
assert(second.breaches === 0 && sent === 1, "no repeat alert for the same lead");

// contacted later -> never alerted
const lateContact = fakeAdmin({ ...base, lead_followups: [{ id: "f1", lead_kind: "listing_offer", lead_id: "o-late", event_type: "outcome" }] });
const lc = await findSlaBreaches(lateContact.admin, NOW);
assert(!lc.breaches.some((b) => b.id === "o-late") && lc.breaches.some((b) => b.id === "o-handled"), "outcome row clears exactly that lead");

// email failure releases the claims so the next run retries
let calls = 0;
const fetchFail = (async () => { calls++; return { ok: false, status: 500 } as Response; }) as unknown as typeof fetch;
const failing = fakeAdmin(base);
const f1 = await runLeadSlaCheck({ admin: failing.admin, now: NOW, deps: { env, fetchImpl: fetchFail } });
assert(f1.email === "failed" && f1.claimed === 0, "failed send reports failure");
assert(failing.db.lead_followups!.filter((r) => r.event_type === "sla_alert").length === 0, "claims released after failed send");
const f2 = await runLeadSlaCheck({ admin: failing.admin, now: NOW, deps: { env, fetchImpl: fetchOk } });
assert(f2.email === "sent" && f2.claimed === 2 && calls === 1, "next run retries after failure");

// missing provider / recipient: skipped, claims released, nothing thrown
const noRec = fakeAdmin(base);
const nr = await runLeadSlaCheck({ admin: noRec.admin, now: NOW, deps: { env: { RESEND_API_KEY: "x", RESEND_FROM: "a@b.co" }, fetchImpl: fetchOk } });
assert(nr.email === "skipped" && nr.emailReason === "missing_recipient", "missing recipient is skipped");
assert(noRec.db.lead_followups!.filter((r) => r.event_type === "sla_alert").length === 0, "claims released when skipped");

// recipients fall back to existing env names only
assert(resolveLeadSlaRecipients({ env: { PROMO_NOTIFY_EMAIL: "p@x.co" } }).join() === "p@x.co", "falls back to PROMO_NOTIFY_EMAIL");
assert(resolveLeadSlaRecipients({ env: { MEDIA_HQ_ALERT_EMAILS: "a@x.co, b@x.co", PROMO_NOTIFY_EMAIL: "p@x.co" } }).join() === "a@x.co,b@x.co", "MEDIA_HQ_ALERT_EMAILS first");

// email body: ids and times only
const mail = buildLeadSlaEmail({ from: "a@b.co", to: ["c@d.co"], breaches: scan.breaches, hqUrl: "https://x/ro/hq-admin", now: NOW });
assert(mail.subject.includes("2 lead-uri necontactate"), "subject counts leads");
assert(mail.text.includes("o-late") && mail.text.includes("Europe/Bucharest"), "body lists ids and zone");

// ---- follow-up body parser ----
const U = "62e9fd66-2d0f-4745-8fdb-0c00ad48b883";
assert(parseFollowupBody({ lead_kind: "listing_offer", lead_id: U, event_type: "contacted", channel: "phone" }).ok, "valid contacted");
assert(parseFollowupBody({ lead_kind: "listing_offer", lead_id: U, event_type: "outcome", outcome: "interested", note: "a\nb" }).ok, "valid outcome");
assert(!parseFollowupBody({ lead_kind: "listing_offer", lead_id: U, event_type: "outcome" }).ok, "outcome needs a result");
assert(!parseFollowupBody({ lead_kind: "listing_offer", lead_id: U, event_type: "sla_alert" }).ok, "sla_alert is system-only");
assert(!parseFollowupBody({ lead_kind: "profiles", lead_id: U, event_type: "note" }).ok, "unknown lead kind rejected");
assert(!parseFollowupBody({ lead_kind: "listing_offer", lead_id: "1; drop", event_type: "note" }).ok, "bad uuid rejected");
assert(!parseFollowupBody({ lead_kind: "listing_offer", lead_id: U, event_type: "note", actor: "x@y" }).ok, "client-supplied actor rejected");
const long = parseFollowupBody({ lead_kind: "listing_offer", lead_id: U, event_type: "note", note: "x".repeat(900) });
assert(long.ok && long.data.note!.length === 500, "note capped at 500");

// ---- structural guards ----
const migration = readFileSync(resolve("supabase/migrations/20261204120000_lead_followups.sql"), "utf8");
assert(migration.includes("ENABLE ROW LEVEL SECURITY"), "RLS on");
assert(migration.includes("REVOKE ALL ON TABLE public.lead_followups FROM anon"), "anon revoked");
assert(migration.includes("REVOKE ALL ON TABLE public.lead_followups FROM authenticated"), "authenticated revoked");
assert(!/CREATE POLICY/i.test(migration), "no policies: service role only");
assert(!/ALTER TABLE public\.(listing_offers|listing_inquiries|demand_offers)/i.test(migration), "existing tables untouched");
assert(migration.includes("lead_followups_one_sla_alert"), "one-alert unique index");
const cron = readFileSync(resolve("app/api/cron/lead-sla/route.ts"), "utf8");
assert(cron.includes("CRON_SECRET") && cron.includes('"dry"'), "cron is authenticated and has a dry mode");
assert(!JSON.parse(readFileSync(resolve("vercel.json"), "utf8")).crons.some((c: { path: string }) => c.path.includes("lead-sla")), "cron entry not registered by this change");

  console.log("PASS lead SLA (G03)");
}

void main();
