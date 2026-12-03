-- Read-only wallets scorecard. Run as service_role after
-- supabase/migrations/20261203153000_wallet_click_daily_v2.sql is applied.
-- This file does not change the database.
--
-- Day is the Europe/Bucharest civil date, same as
-- 20261202191000_wallet_traffic_events.sql. It is not the UTC date.
--
-- wallet_click_daily grain:
-- Bucharest day x product x partner x placement x utm_source x utm_campaign.
-- views on every row is the placement impression count for that day, placement,
-- utm_source, and utm_campaign. View events have no product, so they land on
-- product '(none)' and partner '(none)'. ctr is that row's clicks divided by
-- those placement views, or null when the placement has no views.
-- Do not sum views across product rows. Sum views only where product = '(none)',
-- or read wallet_placement_daily.
--
-- wallet_placement_daily grain:
-- Bucharest day x placement x utm_source x utm_campaign.
-- views, clicks, code_copies, and ctr are the placement totals.
-- ctr is clicks / views for that placement.

SELECT
  day,
  product,
  partner,
  placement,
  utm_source,
  utm_campaign,
  views,
  clicks,
  code_copies,
  ctr
FROM public.wallet_click_daily
-- WHERE day = (now() AT TIME ZONE 'Europe/Bucharest')::date
ORDER BY day DESC, placement, utm_source, utm_campaign, partner, product;

SELECT
  day,
  placement,
  utm_source,
  utm_campaign,
  views,
  clicks,
  code_copies,
  ctr
FROM public.wallet_placement_daily
-- WHERE day = (now() AT TIME ZONE 'Europe/Bucharest')::date
ORDER BY day DESC, placement, utm_source, utm_campaign;
