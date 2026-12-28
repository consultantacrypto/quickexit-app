-- Anonymous wallets page and homepage-band measurement.
-- Apply manually after review. This file is not applied by the app deploy.
-- No IP, no user agent, no email, no affiliate URL.
-- service_role is the only reader and writer. anon has no SELECT and no INSERT.
-- Existing listing visit rows and wallet affiliate rows are untouched.

BEGIN;

CREATE TABLE IF NOT EXISTS public.wallet_traffic_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  product text,
  partner text,
  placement text NOT NULL,
  slot_index integer,
  session_id text NOT NULL,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  referrer text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_traffic_events_event_type_check
    CHECK (event_type IN ('view', 'click', 'code_copy')),
  CONSTRAINT wallet_traffic_events_placement_check
    CHECK (placement IN ('wallets_page', 'home_band')),
  CONSTRAINT wallet_traffic_events_partner_check
    CHECK (partner IS NULL OR partner ~ '^[a-z0-9-]{1,40}$'),
  CONSTRAINT wallet_traffic_events_product_check
    CHECK (product IS NULL OR product ~ '^[a-z0-9-]{1,80}$'),
  CONSTRAINT wallet_traffic_events_slot_check
    CHECK (slot_index IS NULL OR (slot_index >= 0 AND slot_index <= 40)),
  CONSTRAINT wallet_traffic_events_session_check
    CHECK (session_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  CONSTRAINT wallet_traffic_events_utm_len_check
    CHECK (
      (utm_source IS NULL OR char_length(utm_source) <= 120)
      AND (utm_medium IS NULL OR char_length(utm_medium) <= 120)
      AND (utm_campaign IS NULL OR char_length(utm_campaign) <= 120)
      AND (utm_content IS NULL OR char_length(utm_content) <= 120)
      AND (utm_term IS NULL OR char_length(utm_term) <= 120)
    ),
  CONSTRAINT wallet_traffic_events_referrer_check
    CHECK (
      referrer IS NULL
      OR (
        char_length(referrer) <= 200
        AND referrer !~ '[?@#]'
        AND referrer ~ '^https?://'
      )
    ),
  CONSTRAINT wallet_traffic_events_shape_check
    CHECK (
      (
        event_type = 'view'
        AND partner IS NULL
        AND product IS NULL
        AND slot_index IS NULL
      )
      OR (
        event_type IN ('click', 'code_copy')
        AND partner IS NOT NULL
      )
    )
);

CREATE INDEX IF NOT EXISTS wallet_traffic_events_dedup_idx
  ON public.wallet_traffic_events (
    session_id,
    event_type,
    placement,
    partner,
    product,
    slot_index,
    created_at DESC
  );

CREATE INDEX IF NOT EXISTS wallet_traffic_events_created_idx
  ON public.wallet_traffic_events (created_at DESC);

COMMENT ON TABLE public.wallet_traffic_events IS
  'Append-only anonymous wallets page views, homepage band impressions, affiliate clicks, and checkout-code copies. No IP and no PII.';

ALTER TABLE public.wallet_traffic_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.wallet_traffic_events FROM PUBLIC;
REVOKE ALL ON TABLE public.wallet_traffic_events FROM anon;
REVOKE ALL ON TABLE public.wallet_traffic_events FROM authenticated;

GRANT SELECT, INSERT ON TABLE public.wallet_traffic_events TO service_role;

-- Grain: Bucharest day x product x partner x placement x utm_source.
-- views on a row is the count of view events in that same grain.
-- ctr is clicks divided by the placement impression for that day and utm_source.
-- A view row has product and partner '(none)' and a null ctr.
CREATE OR REPLACE VIEW public.wallet_click_daily
WITH (security_invoker = true) AS
SELECT
  grain.day,
  grain.product,
  grain.partner,
  grain.placement,
  grain.utm_source,
  grain.views,
  grain.clicks,
  grain.code_copies,
  CASE
    WHEN grain.clicks = 0 THEN NULL
    WHEN impressions.views > 0 THEN round(grain.clicks::numeric / impressions.views, 4)
    ELSE NULL
  END AS ctr
FROM (
  SELECT
    (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
    COALESCE(product, '(none)') AS product,
    COALESCE(partner, '(none)') AS partner,
    placement,
    COALESCE(utm_source, '(none)') AS utm_source,
    count(*) FILTER (WHERE event_type = 'view')::bigint AS views,
    count(*) FILTER (WHERE event_type = 'click')::bigint AS clicks,
    count(*) FILTER (WHERE event_type = 'code_copy')::bigint AS code_copies
  FROM public.wallet_traffic_events
  GROUP BY 1, 2, 3, 4, 5
) AS grain
LEFT JOIN (
  SELECT
    (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
    placement,
    COALESCE(utm_source, '(none)') AS utm_source,
    count(*)::bigint AS views
  FROM public.wallet_traffic_events
  WHERE event_type = 'view'
  GROUP BY 1, 2, 3
) AS impressions
  ON impressions.day = grain.day
 AND impressions.placement = grain.placement
 AND impressions.utm_source = grain.utm_source;

COMMENT ON VIEW public.wallet_click_daily IS
  'Read-only daily wallets scorecard. security_invoker. service_role only.';

REVOKE ALL ON TABLE public.wallet_click_daily FROM PUBLIC;
REVOKE ALL ON TABLE public.wallet_click_daily FROM anon;
REVOKE ALL ON TABLE public.wallet_click_daily FROM authenticated;

GRANT SELECT ON TABLE public.wallet_click_daily TO service_role;

COMMIT;

-- ROLLBACK (commented; drops this table and view only):
-- BEGIN;
-- DROP VIEW IF EXISTS public.wallet_click_daily;
-- DROP TABLE IF EXISTS public.wallet_traffic_events;
-- COMMIT;
