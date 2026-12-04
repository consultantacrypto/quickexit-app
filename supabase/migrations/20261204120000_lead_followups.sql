-- =============================================================================
-- NOT APPLIED. Proposal G03 (lead follow-up status + 2h SLA alert).
-- Do not run against production or staging from a pull request.
-- Apply only with Dani's explicit GO, on geywuzwbzecknokvnins, via the
-- reviewed migration path. Additive only: one new table, no change to
-- listing_offers / listing_inquiries / demand_offers.
--
-- Why a separate table and not columns on listing_offers:
-- anon holds a table-level INSERT grant on listing_offers, so a column such as
-- contacted_at could be set by the buyer at insert time and silence the alert.
-- lead_followups has RLS on, no policies, and no grants for anon/authenticated.
-- Only service_role (HQ API + cron) can read or write it.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.lead_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_kind text NOT NULL
    CHECK (lead_kind IN ('listing_offer', 'listing_inquiry', 'demand_offer')),
  lead_id uuid NOT NULL,
  event_type text NOT NULL
    CHECK (event_type IN ('contacted', 'outcome', 'note', 'sla_alert')),
  channel text
    CHECK (channel IS NULL OR channel IN ('phone', 'whatsapp', 'email', 'in_person', 'other')),
  outcome text
    CHECK (outcome IS NULL OR outcome IN (
      'no_answer', 'callback_scheduled', 'interested', 'viewing_scheduled',
      'negotiating', 'won', 'lost', 'spam'
    )),
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  actor text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.lead_followups IS
  'Append-only follow-up log per lead (offer / inquiry). contacted or outcome = handled for the 2h SLA; sla_alert = one alert already sent. Service role only.';

CREATE INDEX IF NOT EXISTS lead_followups_lead_idx
  ON public.lead_followups (lead_kind, lead_id, created_at DESC);

-- One SLA alert per lead, enforced by the database (cron claims the row before it emails).
CREATE UNIQUE INDEX IF NOT EXISTS lead_followups_one_sla_alert
  ON public.lead_followups (lead_kind, lead_id)
  WHERE event_type = 'sla_alert';

ALTER TABLE public.lead_followups ENABLE ROW LEVEL SECURITY;

-- Supabase default privileges grant new public tables to anon/authenticated. Remove them.
REVOKE ALL ON TABLE public.lead_followups FROM PUBLIC;
REVOKE ALL ON TABLE public.lead_followups FROM anon;
REVOKE ALL ON TABLE public.lead_followups FROM authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.lead_followups TO service_role;

COMMIT;
