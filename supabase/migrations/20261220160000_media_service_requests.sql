-- =============================================================================
-- NOT APPLIED. Servicii Media lead capture.
-- Do not run against production from a pull request.
-- Apply only on staging/local, after explicit GO.
-- Additive only: one new table + RLS. No ALTER/DROP on existing tables.
-- Inserts go through the server route with the service role.
-- No public SELECT. No anon/authenticated grants.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.media_service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  phone text NOT NULL CHECK (phone ~ '^\+40[0-9]{9}$'),
  whatsapp text NOT NULL CHECK (whatsapp ~ '^\+40[0-9]{9}$'),
  email text CHECK (email IS NULL OR char_length(email) <= 160),
  package text NOT NULL CHECK (package IN ('esential', 'accelerare', 'custom')),
  asset_type text NOT NULL CHECK (asset_type IN ('auto', 'apartament', 'vila_teren', 'comercial')),
  estimated_value_eur numeric CHECK (estimated_value_eur IS NULL OR estimated_value_eur >= 0),
  listing_url text NOT NULL CHECK (char_length(listing_url) BETWEEN 8 AND 500),
  listing_id uuid,
  source text NOT NULL CHECK (source IN ('qe_user', 'cold_lead', 'utm')),
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  message text CHECK (message IS NULL OR char_length(message) <= 2000),
  gdpr_consent boolean NOT NULL CHECK (gdpr_consent = true),
  status text NOT NULL DEFAULT 'nou' CHECK (char_length(status) BETWEEN 1 AND 40)
);

COMMENT ON TABLE public.media_service_requests IS
  'Lead-uri Servicii Media (pachete Esențial / Accelerare / Custom). Scriere doar server-side. Fără SELECT public.';

CREATE INDEX IF NOT EXISTS media_service_requests_created_at_idx
  ON public.media_service_requests (created_at DESC);

CREATE INDEX IF NOT EXISTS media_service_requests_status_idx
  ON public.media_service_requests (status, created_at DESC);

ALTER TABLE public.media_service_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.media_service_requests FROM PUBLIC;
REVOKE ALL ON TABLE public.media_service_requests FROM anon;
REVOKE ALL ON TABLE public.media_service_requests FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.media_service_requests TO service_role;

COMMIT;
