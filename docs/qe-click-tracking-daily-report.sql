-- Ad-hoc daily click report. Read-only. Run as service_role.
-- This file does not change the database. Click rows appear after
-- supabase/migrations/20261129120000_listing_click_events.sql is applied manually.
-- Grain: Bucharest day x event_type x utm_source x utm_content.
-- Missing UTM is the '(none)' bucket. ctr_vs_pageview is NULL on pageview rows
-- and when that day/UTM pair has no pageviews.

SELECT
  daily.day,
  daily.event_type,
  daily.utm_source,
  daily.utm_content,
  daily.events,
  daily.distinct_listings,
  daily.pageviews,
  daily.ctr_vs_pageview
FROM (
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
   AND pageviews.utm_content = clicks.utm_content
) AS daily
-- WHERE daily.day = (now() AT TIME ZONE 'Europe/Bucharest')::date - 1
ORDER BY daily.day DESC, daily.event_type, daily.utm_source, daily.utm_content;
