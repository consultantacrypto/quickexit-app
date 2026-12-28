-- Local and CI assertion for wallet_click_daily v2.
-- Do not run this against a hosted Supabase project. It inserts rows and rolls them back.
--
-- Apply first, as a role that can create the Supabase roles if this is empty Postgres:
--   20261202191000_wallet_traffic_events.sql
--   20261203153000_wallet_click_daily_v2.sql
-- Roles anon, authenticated, and service_role must already exist.
-- service_role must be BYPASSRLS, matching Supabase, because the views are security_invoker
-- and wallet_traffic_events has RLS enabled with no policies.
--
-- Session "S" is a real UUID. The table rejects any other session shape.
-- cb37 timestamps are 2026-12-03 12:00 Europe/Bucharest (UTC+2 in December), so the
-- Bucharest day is 2026-12-03. utc-late is 2026-12-03 23:30 UTC, which is
-- 2026-12-04 01:30 in Bucharest, so its day is 2026-12-04.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'anon, authenticated, and service_role must exist before this test';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'wallet_click_daily'
      AND 'security_invoker=true' = ANY (c.reloptions)
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'wallet_placement_daily'
      AND 'security_invoker=true' = ANY (c.reloptions)
  ) THEN
    RAISE EXCEPTION 'wallet views must be security_invoker';
  END IF;

  IF has_table_privilege('anon', 'public.wallet_click_daily', 'SELECT')
     OR has_table_privilege('authenticated', 'public.wallet_click_daily', 'SELECT')
     OR has_table_privilege('public', 'public.wallet_click_daily', 'SELECT')
     OR has_table_privilege('anon', 'public.wallet_placement_daily', 'SELECT')
     OR has_table_privilege('authenticated', 'public.wallet_placement_daily', 'SELECT')
     OR has_table_privilege('public', 'public.wallet_placement_daily', 'SELECT') THEN
    RAISE EXCEPTION 'anon, authenticated, or PUBLIC can read a wallet daily view';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.wallet_click_daily', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.wallet_placement_daily', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.wallet_traffic_events', 'SELECT') THEN
    RAISE EXCEPTION 'service_role is missing SELECT on a wallet daily view or the events table';
  END IF;

  IF has_table_privilege('anon', 'public.wallet_traffic_events', 'SELECT')
     OR has_table_privilege('authenticated', 'public.wallet_traffic_events', 'SELECT') THEN
    RAISE EXCEPTION 'anon or authenticated can read wallet_traffic_events';
  END IF;
END $$;

BEGIN;

INSERT INTO public.wallet_traffic_events (
  event_type,
  product,
  partner,
  placement,
  slot_index,
  session_id,
  utm_source,
  utm_campaign,
  created_at
) VALUES
  (
    'view', NULL, NULL, 'wallets_page', NULL,
    '11111111-1111-4111-8111-111111111111',
    'test', 'cb37', timestamptz '2026-12-03 12:00:00+02'
  ),
  (
    'click', 'tangem-ring', 'tangem', 'wallets_page', NULL,
    '11111111-1111-4111-8111-111111111111',
    'test', 'cb37', timestamptz '2026-12-03 12:00:00+02'
  ),
  (
    'code_copy', 'tangem-2-cards', 'tangem', 'wallets_page', NULL,
    '11111111-1111-4111-8111-111111111111',
    'test', 'cb37', timestamptz '2026-12-03 12:00:00+02'
  ),
  -- Same source and placement, different campaign. Must not dilute cb37.
  (
    'view', NULL, NULL, 'wallets_page', NULL,
    '11111111-1111-4111-8111-111111111111',
    'test', 'other', timestamptz '2026-12-03 12:00:00+02'
  ),
  -- 23:30 UTC is the next Bucharest civil day in December (UTC+2).
  (
    'view', NULL, NULL, 'wallets_page', NULL,
    '11111111-1111-4111-8111-111111111111',
    'test', 'utc-late', timestamptz '2026-12-03 23:30:00+00'
  );

SELECT day, placement, utm_source, utm_campaign, views, clicks, code_copies, ctr
FROM public.wallet_placement_daily
ORDER BY day, utm_campaign;

SELECT day, product, partner, placement, utm_source, utm_campaign, views, clicks, code_copies, ctr
FROM public.wallet_click_daily
ORDER BY day, utm_campaign, product;

DO $$
DECLARE
  placement_gap bigint;
  click_gap bigint;
  service_placement bigint;
BEGIN
  SELECT count(*) INTO placement_gap
  FROM (
    SELECT day, placement, utm_source, utm_campaign, views, clicks, code_copies, ctr
    FROM (
      VALUES
        (date '2026-12-03', 'wallets_page', 'test', 'cb37', 1::bigint, 1::bigint, 1::bigint, 1.0000::numeric),
        (date '2026-12-03', 'wallets_page', 'test', 'other', 1::bigint, 0::bigint, 0::bigint, 0.0000::numeric),
        (date '2026-12-04', 'wallets_page', 'test', 'utc-late', 1::bigint, 0::bigint, 0::bigint, 0.0000::numeric)
    ) AS expected (day, placement, utm_source, utm_campaign, views, clicks, code_copies, ctr)
    EXCEPT
    SELECT day, placement, utm_source, utm_campaign, views, clicks, code_copies, ctr
    FROM public.wallet_placement_daily
  ) AS missing;

  IF placement_gap <> 0 THEN
    RAISE EXCEPTION 'wallet_placement_daily is missing % expected row(s)', placement_gap;
  END IF;

  IF (SELECT count(*) FROM public.wallet_placement_daily) <> 3 THEN
    RAISE EXCEPTION 'wallet_placement_daily row count is %, expected 3', (SELECT count(*) FROM public.wallet_placement_daily);
  END IF;

  SELECT count(*) INTO click_gap
  FROM (
    SELECT day, product, partner, placement, utm_source, views, clicks, code_copies, ctr, utm_campaign
    FROM (
      VALUES
        (date '2026-12-03', '(none)', '(none)', 'wallets_page', 'test', 1::bigint, 0::bigint, 0::bigint, 0.0000::numeric, 'cb37'),
        (date '2026-12-03', 'tangem-2-cards', 'tangem', 'wallets_page', 'test', 1::bigint, 0::bigint, 1::bigint, 0.0000::numeric, 'cb37'),
        (date '2026-12-03', 'tangem-ring', 'tangem', 'wallets_page', 'test', 1::bigint, 1::bigint, 0::bigint, 1.0000::numeric, 'cb37'),
        (date '2026-12-03', '(none)', '(none)', 'wallets_page', 'test', 1::bigint, 0::bigint, 0::bigint, 0.0000::numeric, 'other'),
        (date '2026-12-04', '(none)', '(none)', 'wallets_page', 'test', 1::bigint, 0::bigint, 0::bigint, 0.0000::numeric, 'utc-late')
    ) AS expected (day, product, partner, placement, utm_source, views, clicks, code_copies, ctr, utm_campaign)
    EXCEPT
    SELECT day, product, partner, placement, utm_source, views, clicks, code_copies, ctr, utm_campaign
    FROM public.wallet_click_daily
  ) AS missing;

  IF click_gap <> 0 THEN
    RAISE EXCEPTION 'wallet_click_daily is missing % expected row(s)', click_gap;
  END IF;

  IF (SELECT count(*) FROM public.wallet_click_daily) <> 5 THEN
    RAISE EXCEPTION 'wallet_click_daily row count is %, expected 5', (SELECT count(*) FROM public.wallet_click_daily);
  END IF;

  SET LOCAL ROLE service_role;
  SELECT count(*) INTO service_placement
  FROM public.wallet_placement_daily
  WHERE utm_campaign = 'cb37' AND views = 1 AND clicks = 1 AND code_copies = 1 AND ctr = 1.0000;
  IF service_placement <> 1 THEN
    RAISE EXCEPTION 'service_role did not see the cb37 placement row';
  END IF;
  RESET ROLE;
END $$;

ROLLBACK;
