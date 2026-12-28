-- Viewing requests reuse listing_inquiries.
-- Apply this file before the application code that inserts kind = 'viewing'.
-- Existing rows stay valid: inquiry_kind defaults to 'contact'.
--
-- RLS: listing_inquiries_buyer_insert (supabase/migrations/20261010120800_reconcile_baseline_rls_production_truth.sql)
-- is WITH CHECK (buyer_id = auth.uid()) and does not name columns.
-- New columns are covered by that INSERT policy. No policy change.
-- The BEFORE INSERT trigger listing_inquiries_assign_ownership still sets
-- buyer_id, seller_id, consent_version, status, and notification fields.
-- It does not overwrite inquiry_kind, buyer_name, preferred_slot, utm,
-- attribution_first, attribution_last, or heard_from.

BEGIN;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS inquiry_kind text NOT NULL DEFAULT 'contact';

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS buyer_name text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS preferred_slot text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS utm jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'listing_inquiries_inquiry_kind_check'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_inquiry_kind_check
      CHECK (inquiry_kind IN ('contact', 'viewing'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'listing_inquiries_preferred_slot_check'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_preferred_slot_check
      CHECK (
        preferred_slot IS NULL
        OR preferred_slot IN ('today', 'tomorrow', 'this_week')
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'listing_inquiries_buyer_name_len'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_buyer_name_len
      CHECK (buyer_name IS NULL OR char_length(buyer_name) BETWEEN 1 AND 80);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS listing_inquiries_inquiry_kind_created_idx
  ON public.listing_inquiries (inquiry_kind, created_at);

COMMENT ON COLUMN public.listing_inquiries.inquiry_kind IS
  'contact = existing details request; viewing = schedule-a-viewing request.';
COMMENT ON COLUMN public.listing_inquiries.buyer_name IS
  'Name collected for a viewing request. Null on contact rows.';
COMMENT ON COLUMN public.listing_inquiries.preferred_slot IS
  'today, tomorrow, or this_week. Null on contact rows.';
COMMENT ON COLUMN public.listing_inquiries.utm IS
  'Optional marketing attribution captured at submit. Keys: utm_source, utm_medium, utm_campaign, utm_content, utm_term.';

COMMIT;
