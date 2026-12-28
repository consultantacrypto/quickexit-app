import { LEAD_KINDS, type LeadKind } from "@/lib/leadSla";

export const FOLLOWUP_EVENT_TYPES = ["contacted", "outcome", "note"] as const;
export const FOLLOWUP_CHANNELS = ["phone", "whatsapp", "email", "in_person", "other"] as const;
export const FOLLOWUP_OUTCOMES = [
  "no_answer",
  "callback_scheduled",
  "interested",
  "viewing_scheduled",
  "negotiating",
  "won",
  "lost",
  "spam",
] as const;
export const FOLLOWUP_ALLOWED_KEYS = ["lead_kind", "lead_id", "event_type", "channel", "outcome", "note"] as const;
export const FOLLOWUP_NOTE_MAX = 500;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type FollowupInput = {
  lead_kind: LeadKind;
  lead_id: string;
  event_type: (typeof FOLLOWUP_EVENT_TYPES)[number];
  channel: (typeof FOLLOWUP_CHANNELS)[number] | null;
  outcome: (typeof FOLLOWUP_OUTCOMES)[number] | null;
  note: string | null;
};

export type FollowupParse =
  | { ok: true; data: FollowupInput }
  | { ok: false; status: 400; error_code: string; error: string };

const bad = (error_code: string, error: string): FollowupParse => ({ ok: false, status: 400, error_code, error });

/** Strict body parser for POST /api/hq/followups. `sla_alert` is system-only and rejected here. */
export function parseFollowupBody(raw: unknown): FollowupParse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return bad("validation_error", "Body JSON invalid.");
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).some((k) => !(FOLLOWUP_ALLOWED_KEYS as readonly string[]).includes(k))) {
    return bad("validation_error", "Câmpuri nepermise.");
  }
  if (!(LEAD_KINDS as readonly string[]).includes(String(r.lead_kind))) return bad("invalid_lead_kind", "Tip lead invalid.");
  if (typeof r.lead_id !== "string" || !UUID_RE.test(r.lead_id.trim())) return bad("invalid_lead_id", "ID lead invalid.");
  if (!(FOLLOWUP_EVENT_TYPES as readonly string[]).includes(String(r.event_type))) return bad("invalid_event_type", "Tip eveniment invalid.");
  const channel = r.channel == null || r.channel === "" ? null : String(r.channel);
  if (channel && !(FOLLOWUP_CHANNELS as readonly string[]).includes(channel)) return bad("invalid_channel", "Canal invalid.");
  const outcome = r.outcome == null || r.outcome === "" ? null : String(r.outcome);
  if (outcome && !(FOLLOWUP_OUTCOMES as readonly string[]).includes(outcome)) return bad("invalid_outcome", "Rezultat invalid.");
  if (r.event_type === "outcome" && !outcome) return bad("outcome_required", "Rezultatul e obligatoriu.");
  let note: string | null = null;
  if (r.note != null && r.note !== "") {
    if (typeof r.note !== "string") return bad("invalid_note", "Notă invalidă.");
    note = r.note.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, FOLLOWUP_NOTE_MAX) || null;
  }
  return {
    ok: true,
    data: {
      lead_kind: r.lead_kind as LeadKind,
      lead_id: r.lead_id.trim().toLowerCase(),
      event_type: r.event_type as FollowupInput["event_type"],
      channel: channel as FollowupInput["channel"],
      outcome: outcome as FollowupInput["outcome"],
      note,
    },
  };
}

export const LEAD_KIND_TABLE: Record<LeadKind, string> = {
  listing_offer: "listing_offers",
  listing_inquiry: "listing_inquiries",
  demand_offer: "demand_offers",
};
