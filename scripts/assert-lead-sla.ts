/**
 * G03: lead follow-up SLA. CI-safe: fake Supabase, no network, no database.
 * The cron records sla_alert rows and never emails.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseFollowupBody } from "../lib/leadFollowups";
import {
  LEAD_SLA_BACKLOG_FROM,
  LEAD_SLA_MAX_PER_RUN,
  findSlaBreaches,
  leadSlaDueAt,
  parseDbTimestamp,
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
assert(iso(leadSlaDueAt(new Date("2026-12-02T12:26:09.955Z"))) === "2026-12-02T14:26:09.955Z", "Murighiol offer (14:26 EET) was due 16:26 EET");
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

function slaRows(db: Record<string, Row[]>) {
  return db.lead_followups!.filter((r) => r.event_type === "sla_alert");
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
assert(LEAD_SLA_MAX_PER_RUN === 25, "25-per-run cap");

const scan = await findSlaBreaches(fakeAdmin(base).admin, NOW);
const ids = scan.breaches.map((b) => b.id).sort();
assert(scan.error === null, "scan ok");
assert(ids.join(",") === "i-late,o-late", `breaches are late + unhandled only (got ${ids.join(",")})`);

// dry run: nothing written
const dryEnv = fakeAdmin(base);
const dry = await runLeadSlaCheck({ admin: dryEnv.admin, now: NOW, dryRun: true });
assert(dry.mode === "dry_run" && dry.breaches === 2 && dry.claimed === 0, "dry run reports and claims nothing");
assert(dryEnv.db.lead_followups!.length === 1, "dry run writes nothing");
assert(!JSON.stringify(dry).match(/phone|buyer_|offer_price|"message"/i), "result carries no contact fields");
assert(!("email" in dry), "dry result has no email field");

// live: claims stay, second run does not insert again (unique index, conflict does nothing)
const live = fakeAdmin(base);
const first = await runLeadSlaCheck({ admin: live.admin, now: NOW });
assert(first.mode === "live" && first.claimed === 2 && first.error === null, "live run records both leads");
assert(slaRows(live.db).length === 2, "one sla_alert row per lead");
assert(slaRows(live.db).every((r) => r.actor === "system"), "sla_alert actor is system");
const second = await runLeadSlaCheck({ admin: live.admin, now: NOW });
assert(second.breaches === 0 && second.claimed === 0, "no second sla_alert for the same lead");
assert(slaRows(live.db).length === 2, "claimed sla_alert rows are kept");
assert(!JSON.stringify(first).match(/phone|buyer_|offer_price|"message"/i), "live result carries no contact fields");

// a failed insert does not delete the rows already claimed
const partial = fakeAdmin(base, { failInsertFor: "i-late" });
const failed = await runLeadSlaCheck({ admin: partial.admin, now: NOW });
assert(failed.error === "claim_failed" && failed.claimed === 1, "a failed insert is reported and the other claim counts");
assert(slaRows(partial.db).length === 1 && slaRows(partial.db)[0]?.lead_id === "o-late", "successful sla_alert rows are kept");

// contacted later -> never recorded
const lateContact = fakeAdmin({ ...base, lead_followups: [{ id: "f1", lead_kind: "listing_offer", lead_id: "o-late", event_type: "outcome" }] });
const lc = await findSlaBreaches(lateContact.admin, NOW);
assert(!lc.breaches.some((b) => b.id === "o-late") && lc.breaches.some((b) => b.id === "o-handled"), "outcome row clears exactly that lead");

// 25-per-run cap: extra breaches stay unclaimed until a later run
const manyOffers = Array.from({ length: 30 }, (_, i) => lead(`cap-${i}`, "2026-12-04T04:00:00"));
const capped = fakeAdmin({ listing_offers: manyOffers, listing_inquiries: [], demand_offers: [], lead_followups: [] });
const capRun = await runLeadSlaCheck({ admin: capped.admin, now: NOW });
assert(capRun.breaches === 30 && capRun.claimed === 25, "live run claims at most 25");
assert(slaRows(capped.db).length === 25, "only 25 sla_alert rows are written");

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
const lib = readFileSync(resolve("lib/leadSla.ts"), "utf8");
assert(cron.includes("CRON_SECRET") && cron.includes("x-cron-secret") && cron.includes("Bearer "), "cron accepts Bearer or x-cron-secret");
assert(cron.includes("status: 503") && cron.includes("status: 401"), "503 if CRON_SECRET unset, 401 on mismatch");
assert(cron.includes('"dry"') && cron.includes("dryRun"), "cron has a read-only dry mode");
for (const [label, source] of [["route", cron], ["lib", lib]] as const) {
  assert(!source.includes("api.resend.com"), `${label} does not call Resend`);
  assert(!/\bfetch\s*\(/.test(source), `${label} does not fetch`);
  assert(!source.includes("LEAD_SLA_ALERT_EMAILS"), `${label} does not read LEAD_SLA_ALERT_EMAILS`);
  assert(!source.includes("MEDIA_HQ_ALERT_EMAILS"), `${label} does not read MEDIA_HQ_ALERT_EMAILS`);
  assert(!source.includes("PROMO_NOTIFY_EMAIL"), `${label} does not read PROMO_NOTIFY_EMAIL`);
  assert(!source.includes("RESEND_"), `${label} does not read a Resend key`);
  assert(!/\.delete\s*\(/.test(source), `${label} does not delete claimed rows`);
}
assert(!cron.includes("notifySeller") && !cron.includes("notifyMediaHq"), "route module has no email call");
assert(!lib.includes("notifySeller") && !lib.includes("notifyMediaHq"), "sla lib has no email helper");
assert(!lib.includes("buildLeadSlaEmail") && !lib.includes("resolveLeadSlaRecipients"), "email builders are gone");

const vercel = JSON.parse(readFileSync(resolve("vercel.json"), "utf8")) as {
  crons: Array<{ path: string; schedule: string }>;
};
const expire = vercel.crons.filter((c) => c.path === "/api/cron/expire-demands");
assert(expire.length === 1 && expire[0]?.schedule === "0 * * * *", "expire-demands cron kept");
const leadCron = vercel.crons.filter((c) => c.path === "/api/cron/lead-sla");
assert(leadCron.length === 1 && leadCron[0]?.schedule === "0 * * * *", "hourly lead-sla cron");

const note = readFileSync(resolve("docs/internal/sql/g03-proposed/lead_sla_report.sql"), "utf8");
assert(note.includes("select * from lead_followups where event_type='sla_alert' order by created_at desc"), "report notes where sla_alert rows are read");

  console.log("PASS lead SLA (G03, record-only)");
}

void main();
