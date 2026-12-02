-- Read-only wallets scorecard. Run as service_role after
-- supabase/migrations/20261202191000_wallet_traffic_events.sql is applied.
-- This file does not change the database.
-- Grain matches public.wallet_click_daily:
-- Bucharest day x product x partner x placement x utm_source.
-- Page and band impressions use product '(none)' and partner '(none)'.
-- ctr is null on those impression rows. On a click row it is
-- clicks / placement views for the same day and utm_source.
-- Sum views only from rows where product = '(none)'.

SELECT
  day,
  product,
  partner,
  placement,
  utm_source,
  views,
  clicks,
  code_copies,
  ctr
FROM public.wallet_click_daily
-- WHERE day = (now() AT TIME ZONE 'Europe/Bucharest')::date
ORDER BY day DESC, placement, partner, product, utm_source;

-- Placement totals for one day. Still read-only.
-- SELECT
--   placement,
--   utm_source,
--   sum(views) FILTER (WHERE product = '(none)') AS views,
--   sum(clicks) AS clicks,
--   sum(code_copies) AS code_copies
-- FROM public.wallet_click_daily
-- WHERE day = (now() AT TIME ZONE 'Europe/Bucharest')::date
-- GROUP BY placement, utm_source
-- ORDER BY placement, utm_source;
