-- Anonymous viewing requests.
-- Apply after 20261130180000_listing_inquiries_viewing_kind.sql.
-- Contact inquiries stay authenticated. buyer_id may be NULL only for viewing.
-- The anon INSERT policy matches listing_offers_insert_anon_guest_null:
-- the role is anon and the guest column is NULL, plus inquiry_kind = 'viewing'.
-- Do not apply this file from the application. Rollback is the comment block at the end.

BEGIN;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS attribution_first jsonb;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS attribution_last jsonb;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS heard_from text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS heard_from_detail text;

ALTER TABLE public.listing_inquiries
  ALTER COLUMN buyer_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'listing_inquiries_buyer_id_kind'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_buyer_id_kind
      CHECK (buyer_id IS NOT NULL OR inquiry_kind = 'viewing');
  END IF;
END $$;

-- NULL buyer_id does not equal seller_id, so the old <> check already
-- allowed it. Restate it so a null guest is explicit and a real buyer
-- still cannot inquire on their own listing. The FK to auth.users stays:
-- NULL does not reference a user.
ALTER TABLE public.listing_inquiries
  DROP CONSTRAINT IF EXISTS listing_inquiries_not_self;

ALTER TABLE public.listing_inquiries
  ADD CONSTRAINT listing_inquiries_not_self
  CHECK (buyer_id IS NULL OR buyer_id <> seller_id);

GRANT INSERT ON public.listing_inquiries TO anon;

DROP POLICY IF EXISTS listing_inquiries_insert_anon_viewing ON public.listing_inquiries;
CREATE POLICY listing_inquiries_insert_anon_viewing
  ON public.listing_inquiries
  FOR INSERT
  TO anon
  WITH CHECK (buyer_id IS NULL AND inquiry_kind = 'viewing');

CREATE OR REPLACE FUNCTION public.listing_inquiries_assign_ownership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  listing_owner uuid;
  listing_status text;
  listing_is_seed boolean;
  listing_expires timestamptz;
  listing_kind text;
  listing_availability text;
  recent_count integer;
  hourly_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    IF NEW.inquiry_kind IS DISTINCT FROM 'viewing' OR NEW.buyer_id IS NOT NULL THEN
      RAISE EXCEPTION 'QEX:auth_required' USING ERRCODE = '42501';
    END IF;
  ELSE
    NEW.buyer_id := auth.uid();
  END IF;

  SELECT l.user_id, l.status, l.is_seed, l.expires_at, l.listing_kind, l.availability_status
    INTO listing_owner, listing_status, listing_is_seed, listing_expires, listing_kind, listing_availability
    FROM public.listings l
   WHERE l.id = NEW.listing_id;

  IF listing_owner IS NULL THEN
    RAISE EXCEPTION 'QEX:listing_unavailable' USING ERRCODE = 'P0001';
  END IF;

  IF listing_status IS DISTINCT FROM 'active'
     OR listing_is_seed IS DISTINCT FROM false
     OR listing_availability IN ('sold', 'archived')
     OR (
       COALESCE(listing_kind, 'specific_asset') IS DISTINCT FROM 'catalog_offer'
       AND COALESCE(listing_availability, 'available') IS DISTINCT FROM 'needs_confirmation'
       AND listing_expires IS NOT NULL
       AND listing_expires <= now()
     ) THEN
    RAISE EXCEPTION 'QEX:listing_unavailable' USING ERRCODE = 'P0001';
  END IF;

  NEW.seller_id := listing_owner;

  IF NEW.buyer_id IS NOT NULL AND NEW.buyer_id = NEW.seller_id THEN
    RAISE EXCEPTION 'QEX:own_listing' USING ERRCODE = 'P0001';
  END IF;

  NEW.consent_version := '2026-08';
  NEW.status := 'new';
  NEW.notification_status := 'pending';
  NEW.notification_error_code := NULL;

  IF NEW.buyer_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(
      871003,
      hashtext(NEW.listing_id::text || ':' || NEW.buyer_phone)
    );
    PERFORM pg_advisory_xact_lock(
      871004,
      hashtext('phone:' || NEW.buyer_phone)
    );
    PERFORM pg_advisory_xact_lock(
      871004,
      hashtext('listing:' || NEW.listing_id::text)
    );

    SELECT count(*)::integer
      INTO recent_count
      FROM public.listing_inquiries i
     WHERE i.buyer_id IS NULL
       AND i.listing_id = NEW.listing_id
       AND i.buyer_phone = NEW.buyer_phone
       AND i.created_at > now() - interval '15 minutes';

    IF recent_count > 0 THEN
      RAISE EXCEPTION 'QEX:duplicate_inquiry' USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*)::integer
      INTO hourly_count
      FROM public.listing_inquiries i
     WHERE i.buyer_id IS NULL
       AND i.buyer_phone = NEW.buyer_phone
       AND i.created_at > now() - interval '1 hour';

    IF hourly_count >= 3 THEN
      RAISE EXCEPTION 'QEX:rate_limited' USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*)::integer
      INTO hourly_count
      FROM public.listing_inquiries i
     WHERE i.buyer_id IS NULL
       AND i.listing_id = NEW.listing_id
       AND i.created_at > now() - interval '1 hour';

    IF hourly_count >= 20 THEN
      RAISE EXCEPTION 'QEX:rate_limited' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    -- Namespace 871001: per buyer+listing duplicate; 871002: per-buyer hourly cap.
    PERFORM pg_advisory_xact_lock(
      871001,
      hashtext(NEW.buyer_id::text || ':' || NEW.listing_id::text)
    );
    PERFORM pg_advisory_xact_lock(
      871002,
      hashtext(NEW.buyer_id::text)
    );

    SELECT count(*)::integer
      INTO recent_count
      FROM public.listing_inquiries i
     WHERE i.buyer_id = NEW.buyer_id
       AND i.listing_id = NEW.listing_id
       AND i.created_at > now() - interval '15 minutes';

    IF recent_count > 0 THEN
      RAISE EXCEPTION 'QEX:duplicate_inquiry' USING ERRCODE = 'P0001';
    END IF;

    SELECT count(*)::integer
      INTO hourly_count
      FROM public.listing_inquiries i
     WHERE i.buyer_id = NEW.buyer_id
       AND i.created_at > now() - interval '1 hour';

    IF hourly_count >= 5 THEN
      RAISE EXCEPTION 'QEX:rate_limited' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;

/*
ROLLBACK

DROP POLICY IF EXISTS listing_inquiries_insert_anon_viewing ON public.listing_inquiries;
REVOKE INSERT ON public.listing_inquiries FROM anon;

ALTER TABLE public.listing_inquiries DROP CONSTRAINT IF EXISTS listing_inquiries_buyer_id_kind;
ALTER TABLE public.listing_inquiries DROP CONSTRAINT IF EXISTS listing_inquiries_not_self;
ALTER TABLE public.listing_inquiries
  ADD CONSTRAINT listing_inquiries_not_self
  CHECK (buyer_id <> seller_id);
-- Destructive rollback step: anonymous viewing rows cannot survive buyer_id NOT NULL.
DELETE FROM public.listing_inquiries WHERE buyer_id IS NULL;
ALTER TABLE public.listing_inquiries
  ALTER COLUMN buyer_id SET NOT NULL;

CREATE OR REPLACE FUNCTION public.listing_inquiries_assign_ownership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  listing_owner uuid;
  listing_status text;
  listing_is_seed boolean;
  listing_expires timestamptz;
  listing_kind text;
  listing_availability text;
  recent_count integer;
  hourly_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'QEX:auth_required' USING ERRCODE = '42501';
  END IF;

  NEW.buyer_id := auth.uid();

  SELECT l.user_id, l.status, l.is_seed, l.expires_at, l.listing_kind, l.availability_status
    INTO listing_owner, listing_status, listing_is_seed, listing_expires, listing_kind, listing_availability
    FROM public.listings l
   WHERE l.id = NEW.listing_id;

  IF listing_owner IS NULL THEN
    RAISE EXCEPTION 'QEX:listing_unavailable' USING ERRCODE = 'P0001';
  END IF;

  IF listing_status IS DISTINCT FROM 'active'
     OR listing_is_seed IS DISTINCT FROM false
     OR listing_availability IN ('sold', 'archived')
     OR (
       COALESCE(listing_kind, 'specific_asset') IS DISTINCT FROM 'catalog_offer'
       AND COALESCE(listing_availability, 'available') IS DISTINCT FROM 'needs_confirmation'
       AND listing_expires IS NOT NULL
       AND listing_expires <= now()
     ) THEN
    RAISE EXCEPTION 'QEX:listing_unavailable' USING ERRCODE = 'P0001';
  END IF;

  NEW.seller_id := listing_owner;

  IF NEW.buyer_id = NEW.seller_id THEN
    RAISE EXCEPTION 'QEX:own_listing' USING ERRCODE = 'P0001';
  END IF;

  NEW.consent_version := '2026-08';
  NEW.status := 'new';
  NEW.notification_status := 'pending';
  NEW.notification_error_code := NULL;

  -- Namespace 871001: per buyer+listing duplicate; 871002: per-buyer hourly cap.
  PERFORM pg_advisory_xact_lock(
    871001,
    hashtext(NEW.buyer_id::text || ':' || NEW.listing_id::text)
  );
  PERFORM pg_advisory_xact_lock(
    871002,
    hashtext(NEW.buyer_id::text)
  );

  SELECT count(*)::integer
    INTO recent_count
    FROM public.listing_inquiries i
   WHERE i.buyer_id = NEW.buyer_id
     AND i.listing_id = NEW.listing_id
     AND i.created_at > now() - interval '15 minutes';

  IF recent_count > 0 THEN
    RAISE EXCEPTION 'QEX:duplicate_inquiry' USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*)::integer
    INTO hourly_count
    FROM public.listing_inquiries i
   WHERE i.buyer_id = NEW.buyer_id
     AND i.created_at > now() - interval '1 hour';

  IF hourly_count >= 5 THEN
    RAISE EXCEPTION 'QEX:rate_limited' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

-- attribution_first, attribution_last, heard_from, and heard_from_detail
-- are left in place. Drop them only when no row depends on them.
*/
