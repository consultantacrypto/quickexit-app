-- Anonymous server-side listing visits and UTM parameters.
-- Append-only. No IP, no user agent, no email, no cookies.
-- visitor_day_hash is an optional salted daily SHA-256. The salt is not stored.
-- Apply manually after review. This migration is not applied by the app deploy.
-- service_role is the only reader and writer. anon and authenticated have no policies.

BEGIN;

CREATE TABLE IF NOT EXISTS public.listing_server_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  path text NOT NULL,
  listing_id text NOT NULL,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  has_referrer boolean NOT NULL,
  referrer_host text,
  bot_class text,
  suspect boolean NOT NULL DEFAULT false,
  suspect_reason text,
  visitor_day_hash text,
  CONSTRAINT listing_server_visits_path_check
    CHECK (path ~ '^/(ro|en)/anunt/[A-Za-z0-9_-]{1,80}$'),
  CONSTRAINT listing_server_visits_listing_id_check
    CHECK (
      char_length(listing_id) BETWEEN 1 AND 80
      AND listing_id ~ '^[A-Za-z0-9_-]+$'
    ),
  CONSTRAINT listing_server_visits_utm_len_check
    CHECK (
      (utm_source IS NULL OR char_length(utm_source) <= 120)
      AND (utm_medium IS NULL OR char_length(utm_medium) <= 120)
      AND (utm_campaign IS NULL OR char_length(utm_campaign) <= 120)
      AND (utm_content IS NULL OR char_length(utm_content) <= 120)
    ),
  CONSTRAINT listing_server_visits_referrer_host_check
    CHECK (referrer_host IS NULL OR char_length(referrer_host) <= 120),
  CONSTRAINT listing_server_visits_bot_class_check
    CHECK (bot_class IS NULL OR bot_class IN ('crawler', 'preview', 'prefetch')),
  CONSTRAINT listing_server_visits_suspect_reason_check
    CHECK (
      suspect_reason IS NULL
      OR suspect_reason IN (
        'crawler',
        'preview',
        'prefetch',
        'yt_no_referrer_publish_minute',
        'yt_no_referrer_non_navigation'
      )
    ),
  CONSTRAINT listing_server_visits_suspect_pair_check
    CHECK (
      (suspect = false AND suspect_reason IS NULL)
      OR (suspect = true AND suspect_reason IS NOT NULL)
    ),
  CONSTRAINT listing_server_visits_hash_check
    CHECK (visitor_day_hash IS NULL OR visitor_day_hash ~ '^[0-9a-f]{64}$')
);

COMMENT ON TABLE public.listing_server_visits IS
  'Append-only anonymous server-side listing visits. No IP, no user agent, no email. Suspect rows are kept. visitor_day_hash is a salted daily digest and is null when no salt is configured.';

COMMENT ON COLUMN public.listing_server_visits.visitor_day_hash IS
  'SHA-256 of salt, Bucharest day, IP and user agent. The salt is not stored. The hash cannot be reversed without the salt. Null when the salt is unset.';

COMMENT ON COLUMN public.listing_server_visits.suspect_reason IS
  'crawler, preview, prefetch, yt_no_referrer_non_navigation, or yt_no_referrer_publish_minute. The publish-minute reason needs a video publish timestamp that is not on the HTTP request.';

CREATE INDEX IF NOT EXISTS listing_server_visits_created_at_idx
  ON public.listing_server_visits (created_at DESC);

CREATE INDEX IF NOT EXISTS listing_server_visits_listing_created_idx
  ON public.listing_server_visits (listing_id, created_at DESC);

CREATE INDEX IF NOT EXISTS listing_server_visits_utm_source_created_idx
  ON public.listing_server_visits (utm_source, created_at DESC);

ALTER TABLE public.listing_server_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listing_server_visits FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.listing_server_visits FROM PUBLIC;
REVOKE ALL ON TABLE public.listing_server_visits FROM anon;
REVOKE ALL ON TABLE public.listing_server_visits FROM authenticated;

GRANT SELECT, INSERT ON TABLE public.listing_server_visits TO service_role;

CREATE OR REPLACE FUNCTION public.listing_server_visit_yt_publish_minute(
  utm_source text,
  has_referrer boolean,
  visited_at timestamptz,
  published_at timestamptz
) RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    published_at IS NOT NULL
    AND visited_at IS NOT NULL
    AND has_referrer IS FALSE
    AND lower(btrim(coalesce(utm_source, ''))) IN ('yt', 'youtube')
    AND date_trunc('minute', visited_at AT TIME ZONE 'Europe/Bucharest')
      = date_trunc('minute', published_at AT TIME ZONE 'Europe/Bucharest');
$$;

COMMENT ON FUNCTION public.listing_server_visit_yt_publish_minute(text, boolean, timestamptz, timestamptz) IS
  'True when a yt hit has no referrer and falls in the same Bucharest minute as a video publish time. Does not delete the row.';

REVOKE ALL ON FUNCTION public.listing_server_visit_yt_publish_minute(text, boolean, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.listing_server_visit_yt_publish_minute(text, boolean, timestamptz, timestamptz) FROM anon;
REVOKE ALL ON FUNCTION public.listing_server_visit_yt_publish_minute(text, boolean, timestamptz, timestamptz) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.listing_server_visit_yt_publish_minute(text, boolean, timestamptz, timestamptz) TO service_role;

CREATE OR REPLACE VIEW public.listing_server_visits_daily
WITH (security_invoker = true) AS
SELECT
  (created_at AT TIME ZONE 'Europe/Bucharest')::date AS day,
  listing_id,
  COALESCE(utm_source, '(none)') AS utm_source,
  COALESCE(utm_medium, '(none)') AS utm_medium,
  COALESCE(utm_campaign, '(none)') AS utm_campaign,
  COALESCE(utm_content, '(none)') AS utm_content,
  suspect,
  COALESCE(bot_class, '(none)') AS bot_class,
  COALESCE(suspect_reason, '(none)') AS suspect_reason,
  count(*)::bigint AS visits,
  count(DISTINCT visitor_day_hash)::bigint AS distinct_day_hashes
FROM public.listing_server_visits
GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9;

COMMENT ON VIEW public.listing_server_visits_daily IS
  'Bucharest day counts of server-side listing visits by UTM and suspect reason. service_role only. Null hashes are not counted as distinct visitors.';

REVOKE ALL ON TABLE public.listing_server_visits_daily FROM PUBLIC;
REVOKE ALL ON TABLE public.listing_server_visits_daily FROM anon;
REVOKE ALL ON TABLE public.listing_server_visits_daily FROM authenticated;
GRANT SELECT ON TABLE public.listing_server_visits_daily TO service_role;

COMMIT;
