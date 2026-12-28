-- Daily viewing-request count for the scorecard.
-- Read-only. Requires supabase/migrations/20261130180000_listing_inquiries_viewing_kind.sql.
-- Do not run this as a migration.

SELECT
  (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
  count(*)::integer AS viewing_requests
FROM public.listing_inquiries
WHERE inquiry_kind = 'viewing'
GROUP BY 1
ORDER BY 1 DESC;
