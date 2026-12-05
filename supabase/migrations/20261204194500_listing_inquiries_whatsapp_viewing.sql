-- WhatsApp viewing leads on listing_inquiries, plus the click event.
-- Apply manually after a separate GO. This file is not applied by the app deploy.
-- Do not run it against production or any other remote database from the app.
--
-- Additive and idempotent. No UPDATE, no DELETE, no rewrite of existing rows.
-- A new nullable ref_code is NULL on every current row. inquiry_channel is a
-- constant default ('form'), which PostgreSQL stores without rewriting the heap.
-- New checks that could reject a historical row are NOT VALID: old rows stay
-- as they are, and new inserts and updates are checked.
-- RLS policies are unchanged.

BEGIN;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS ref_code text;

ALTER TABLE public.listing_inquiries
  ADD COLUMN IF NOT EXISTS inquiry_channel text NOT NULL DEFAULT 'form';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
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
    SELECT 1
      FROM pg_constraint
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

-- Phone stays required for form and contact rows. A WhatsApp lead has no
-- name and no phone until the visitor sends the message themselves.
ALTER TABLE public.listing_inquiries
  ALTER COLUMN buyer_phone DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'listing_inquiries_channel_phone_check'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_channel_phone_check
      CHECK (
        (
          inquiry_channel = 'whatsapp'
          AND (buyer_phone IS NULL OR char_length(buyer_phone) BETWEEN 8 AND 20)
        )
        OR (
          inquiry_channel IS DISTINCT FROM 'whatsapp'
          AND buyer_phone IS NOT NULL
          AND char_length(buyer_phone) BETWEEN 8 AND 20
        )
      ) NOT VALID;
  END IF;
END $$;

-- Name, phone and slot stay required for a form viewing. WhatsApp is the
-- only channel that may omit them. NOT VALID so a historical row is not
-- rewritten or rejected by this migration.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'listing_inquiries_viewing_identity_required'
       AND conrelid = 'public.listing_inquiries'::regclass
  ) THEN
    ALTER TABLE public.listing_inquiries
      ADD CONSTRAINT listing_inquiries_viewing_identity_required
      CHECK (
        inquiry_channel = 'whatsapp'
        OR inquiry_kind IS DISTINCT FROM 'viewing'
        OR (
          buyer_name IS NOT NULL
          AND buyer_phone IS NOT NULL
          AND preferred_slot IS NOT NULL
        )
      ) NOT VALID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS listing_inquiries_whatsapp_recent_idx
  ON public.listing_inquiries (listing_id, created_at DESC)
  WHERE inquiry_channel = 'whatsapp';

COMMENT ON COLUMN public.listing_inquiries.ref_code IS
  'Short public reference QE-XXXXXX. Null on form inquiries. Unique; not a secret.';
COMMENT ON COLUMN public.listing_inquiries.inquiry_channel IS
  'form = name, phone and slot collected on site. whatsapp = visitor opens wa.me; name and phone stay empty.';

-- Null phone must not reach pg_advisory_xact_lock. Form rows still use the
-- phone duplicate and phone hourly caps. WhatsApp without a phone keeps the
-- per-listing hourly cap only. Session reuse of the same ref is application-side.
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
    IF NEW.inquiry_channel IS NOT DISTINCT FROM 'whatsapp' AND NEW.buyer_phone IS NULL THEN
      PERFORM pg_advisory_xact_lock(
        871004,
        hashtext('listing:' || NEW.listing_id::text)
      );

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

ALTER TABLE public.listing_traffic_events
  DROP CONSTRAINT IF EXISTS listing_traffic_events_event_type_check;

ALTER TABLE public.listing_traffic_events
  ADD CONSTRAINT listing_traffic_events_event_type_check
  CHECK (
    event_type IN (
      'pageview',
      'lead',
      'offer_click',
      'whatsapp_click',
      'phone_click',
      'viewing_whatsapp_click'
    )
  );

ALTER TABLE public.listing_traffic_events
  DROP CONSTRAINT IF EXISTS listing_traffic_events_conversion_check;

ALTER TABLE public.listing_traffic_events
  ADD CONSTRAINT listing_traffic_events_conversion_check
  CHECK (
    (event_type = 'pageview' AND conversion IS NULL)
    OR (event_type = 'lead' AND conversion IN ('offer', 'inquiry', 'financing'))
    OR (
      event_type IN (
        'offer_click',
        'whatsapp_click',
        'phone_click',
        'viewing_whatsapp_click'
      )
      AND conversion IS NULL
    )
  );

CREATE OR REPLACE VIEW public.listing_click_daily
WITH (security_invoker = true) AS
SELECT
  clicks.day,
  clicks.event_type,
  clicks.utm_source,
  clicks.utm_content,
  clicks.events,
  clicks.distinct_listings,
  pageviews.events AS pageviews,
  CASE
    WHEN clicks.event_type = 'pageview' THEN NULL
    WHEN pageviews.events > 0 THEN round(clicks.events::numeric / pageviews.events, 4)
    ELSE NULL
  END AS ctr_vs_pageview
FROM (
  SELECT
    (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
    event_type,
    COALESCE(utm_source, '(none)') AS utm_source,
    COALESCE(utm_content, '(none)') AS utm_content,
    count(*)::bigint AS events,
    count(DISTINCT listing_id)::bigint AS distinct_listings
  FROM public.listing_traffic_events
  WHERE event_type IN (
    'pageview',
    'offer_click',
    'whatsapp_click',
    'phone_click',
    'viewing_whatsapp_click'
  )
  GROUP BY 1, 2, 3, 4
) AS clicks
LEFT JOIN (
  SELECT
    (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
    COALESCE(utm_source, '(none)') AS utm_source,
    COALESCE(utm_content, '(none)') AS utm_content,
    count(*)::bigint AS events
  FROM public.listing_traffic_events
  WHERE event_type = 'pageview'
  GROUP BY 1, 2, 3
) AS pageviews
  ON pageviews.day = clicks.day
 AND pageviews.utm_source = clicks.utm_source
 AND pageviews.utm_content = clicks.utm_content;

COMMENT ON VIEW public.listing_click_daily IS
  'Daily listing pageviews and CTA clicks by Bucharest day, event type, utm_source and utm_content. service_role only.';

REVOKE ALL ON TABLE public.listing_click_daily FROM PUBLIC;
REVOKE ALL ON TABLE public.listing_click_daily FROM anon;
REVOKE ALL ON TABLE public.listing_click_daily FROM authenticated;

GRANT SELECT ON TABLE public.listing_click_daily TO service_role;

COMMIT;
