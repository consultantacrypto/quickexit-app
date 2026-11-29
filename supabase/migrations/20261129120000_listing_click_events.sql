-- Anonymous listing CTA clicks (offer, WhatsApp, phone).
-- Append-only. No IP and no PII. Existing rows stay as they are.
-- Apply manually after review. This migration is not applied by the app deploy.
-- service_role remains the only reader and writer.

BEGIN;

ALTER TABLE public.listing_traffic_events
  DROP CONSTRAINT IF EXISTS listing_traffic_events_event_type_check;

ALTER TABLE public.listing_traffic_events
  ADD CONSTRAINT listing_traffic_events_event_type_check
  CHECK (
    event_type IN ('pageview', 'lead', 'offer_click', 'whatsapp_click', 'phone_click')
  );

ALTER TABLE public.listing_traffic_events
  DROP CONSTRAINT IF EXISTS listing_traffic_events_conversion_check;

ALTER TABLE public.listing_traffic_events
  ADD CONSTRAINT listing_traffic_events_conversion_check
  CHECK (
    (event_type = 'pageview' AND conversion IS NULL)
    OR (event_type = 'lead' AND conversion IN ('offer', 'inquiry', 'financing'))
    OR (
      event_type IN ('offer_click', 'whatsapp_click', 'phone_click')
      AND conversion IS NULL
    )
  );

COMMENT ON TABLE public.listing_traffic_events IS
  'Append-only anonymous listing visits, CTA clicks and conversions. No IP and no PII.';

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
  WHERE event_type IN ('pageview', 'offer_click', 'whatsapp_click', 'phone_click')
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
