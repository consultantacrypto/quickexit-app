-- Replace public.wallet_click_daily from 20261202191000_wallet_traffic_events.sql.
-- Apply manually after review. This file is not applied by the app deploy.
-- It does not change wallet_traffic_events and does not grant anon or authenticated.
--
-- Day is unchanged: (created_at AT TIME ZONE 'Europe/Bucharest')::date.
-- That is the civil date in Europe/Bucharest (EET/EEST), not the UTC date.
--
-- Null utm_source and utm_campaign stay '(none)', matching the previous utm_source.
-- Columns 1-9 of wallet_click_daily keep their names and order. utm_campaign is
-- appended. views is no longer the product-grain count (view events have no
-- product, so that count was 0 on click rows). views is the placement impression
-- for the same Bucharest day, placement, utm_source, and utm_campaign, repeated
-- on every row in that placement. ctr = clicks / NULLIF(those views, 0),
-- rounded to 4 decimal places. A placement with views and no clicks has ctr 0,
-- not null. ctr is null only when that placement has no views.
-- Do not sum views across product rows. Sum views where product = '(none)',
-- or read public.wallet_placement_daily.

BEGIN;

CREATE OR REPLACE VIEW public.wallet_placement_daily
WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
  placement,
  COALESCE(utm_source, '(none)') AS utm_source,
  COALESCE(utm_campaign, '(none)') AS utm_campaign,
  count(*) FILTER (WHERE event_type = 'view')::bigint AS views,
  count(*) FILTER (WHERE event_type = 'click')::bigint AS clicks,
  count(*) FILTER (WHERE event_type = 'code_copy')::bigint AS code_copies,
  round(
    count(*) FILTER (WHERE event_type = 'click')::numeric
    / NULLIF(count(*) FILTER (WHERE event_type = 'view'), 0),
    4
  ) AS ctr
FROM public.wallet_traffic_events
GROUP BY 1, 2, 3, 4;

COMMENT ON VIEW public.wallet_placement_daily IS
  'Bucharest day x placement x utm_source x utm_campaign. views are page or band impressions. ctr is clicks / NULLIF(views, 0). security_invoker. service_role only.';

REVOKE ALL ON TABLE public.wallet_placement_daily FROM PUBLIC;
REVOKE ALL ON TABLE public.wallet_placement_daily FROM anon;
REVOKE ALL ON TABLE public.wallet_placement_daily FROM authenticated;

GRANT SELECT ON TABLE public.wallet_placement_daily TO service_role;

CREATE OR REPLACE VIEW public.wallet_click_daily
WITH (security_invoker = true) AS
SELECT
  grain.day,
  grain.product,
  grain.partner,
  grain.placement,
  grain.utm_source,
  placement.views,
  grain.clicks,
  grain.code_copies,
  round(grain.clicks::numeric / NULLIF(placement.views, 0), 4) AS ctr,
  grain.utm_campaign
FROM (
  SELECT
    (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
    COALESCE(product, '(none)') AS product,
    COALESCE(partner, '(none)') AS partner,
    placement,
    COALESCE(utm_source, '(none)') AS utm_source,
    COALESCE(utm_campaign, '(none)') AS utm_campaign,
    count(*) FILTER (WHERE event_type = 'click')::bigint AS clicks,
    count(*) FILTER (WHERE event_type = 'code_copy')::bigint AS code_copies
  FROM public.wallet_traffic_events
  GROUP BY 1, 2, 3, 4, 5, 6
) AS grain
JOIN public.wallet_placement_daily AS placement
  ON placement.day = grain.day
 AND placement.placement = grain.placement
 AND placement.utm_source = grain.utm_source
 AND placement.utm_campaign = grain.utm_campaign;

COMMENT ON VIEW public.wallet_click_daily IS
  'Bucharest day x product x partner x placement x utm_source x utm_campaign. views and the ctr denominator are the placement impressions for that day, placement, utm_source, and utm_campaign. security_invoker. service_role only.';

REVOKE ALL ON TABLE public.wallet_click_daily FROM PUBLIC;
REVOKE ALL ON TABLE public.wallet_click_daily FROM anon;
REVOKE ALL ON TABLE public.wallet_click_daily FROM authenticated;

GRANT SELECT ON TABLE public.wallet_click_daily TO service_role;

COMMIT;

-- ROLLBACK (commented; does not touch wallet_traffic_events).
-- Drop the product view first because it reads wallet_placement_daily.
-- Then re-apply the wallet_click_daily block from
-- 20261202191000_wallet_traffic_events.sql.
-- BEGIN;
-- DROP VIEW IF EXISTS public.wallet_click_daily;
-- DROP VIEW IF EXISTS public.wallet_placement_daily;
-- COMMIT;
