-- Schedule-viewing leads wait for the owner before any agency or agent sees them.
-- Additive only. No UPDATE, no DELETE, no drop, no rename, no type change.
-- Existing rows keep approval_status NULL and stay valid.
--
-- Future ANG / agent sync (not built here):
-- expose a listing_inquiries row to agents only when approval_status = 'approved'.
-- pending_dani and rejected stay hidden.
-- NULL is legacy (contact, WhatsApp viewing, the older leave-a-number form)
-- and is NOT an approval. Do not treat NULL as approved.
-- Do not sync lead_followups sla_alert rows for a listing_inquiry unless that
-- inquiry's approval_status is approved.
-- HQ service role can still read pending rows. That is the owner queue, not ANG.

BEGIN;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS preferred_date date;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS preferred_time time;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS approval_status text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS approved_by text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS approval_note text;

-- ref_code and inquiry_channel already exist where the WhatsApp viewing migration
-- was applied. Staging may not have them yet. IF NOT EXISTS keeps both databases
-- able to store this form. No phone-nullability change and no traffic-table change.
ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS ref_code text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS inquiry_channel text NOT NULL DEFAULT 'form';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'listing_inquiries_inquiry_channel_check'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_inquiry_channel_check
      CHECK (inquiry_channel IN ('form', 'whatsapp'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'listing_inquiries_ref_code_format'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_ref_code_format
      CHECK (ref_code IS NULL OR ref_code ~ '^QE-[0-9A-HJKMNP-TV-Z]{6}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS listing_inquiries_ref_code_uidx
  ON public.listing_inquiries (ref_code);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'listing_inquiries_approval_status_check'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_approval_status_check
      CHECK (
        approval_status IS NULL
        OR approval_status IN ('pending_dani', 'approved', 'rejected')
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'listing_inquiries_approved_by_len'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_approved_by_len
      CHECK (approved_by IS NULL OR char_length(approved_by) BETWEEN 1 AND 80);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'listing_inquiries_approval_note_len'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_approval_note_len
      CHECK (approval_note IS NULL OR char_length(approval_note) BETWEEN 1 AND 500);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS listing_inquiries_approval_status_created_idx
  ON public.listing_inquiries (approval_status, created_at DESC)
  WHERE approval_status IS NOT NULL;

COMMENT ON COLUMN public.listing_inquiries.preferred_date IS
  'Exact preferred day for a schedule-viewing form lead. Null on older rows.';
COMMENT ON COLUMN public.listing_inquiries.preferred_time IS
  'Exact preferred time (no time zone) for a schedule-viewing form lead. Null when the visitor only picked a coarse slot.';
COMMENT ON COLUMN public.listing_inquiries.approval_status IS
  'Owner gate. New schedule-viewing form rows are pending_dani. Agents may see a row only when this is approved. NULL is legacy and is not an approval.';
COMMENT ON COLUMN public.listing_inquiries.approved_by IS
  'Who approved or rejected the lead. Set later by an owner action. Null until then.';
COMMENT ON COLUMN public.listing_inquiries.approved_at IS
  'When the owner approved or rejected the lead.';
COMMENT ON COLUMN public.listing_inquiries.approval_note IS
  'Optional owner note. Not shown to the visitor.';

-- Anon and authenticated clients cannot choose the gate. The schedule-viewing
-- route inserts with service_role and sets pending_dani. The classic inquiry
-- route stays on the anon or user client, so its rows keep NULL.
CREATE OR REPLACE FUNCTION public.listing_inquiries_guard_viewing_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO public, pg_temp
AS $$
BEGIN
  IF current_user IS DISTINCT FROM 'service_role' AND current_user IS DISTINCT FROM 'postgres' THEN
    NEW.approval_status := NULL;
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.approval_note := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listing_inquiries_guard_viewing_approval_trigger ON public.listing_inquiries;
CREATE TRIGGER listing_inquiries_guard_viewing_approval_trigger
  BEFORE INSERT ON public.listing_inquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.listing_inquiries_guard_viewing_approval();

-- Hides pending_dani and rejected from authenticated seller and buyer reads.
-- Legacy NULL rows and approved rows stay visible. service_role bypasses RLS,
-- so HQ can still read the owner queue.
DROP POLICY IF EXISTS listing_inquiries_select_hide_unapproved_gate ON public.listing_inquiries;
CREATE POLICY listing_inquiries_select_hide_unapproved_gate
  ON public.listing_inquiries
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (approval_status IS NULL OR approval_status = 'approved');

COMMIT;
