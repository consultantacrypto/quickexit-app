-- =============================================================================
-- NOT APPLIED. Servicii Media RC V2.1 corrective columns.
-- Do not run against production from a pull request.
-- Apply only on staging/local, after explicit GO.
-- Additive only. Does not alter public.media_orders.
-- =============================================================================

BEGIN;

ALTER TABLE public.media_service_requests
  ADD COLUMN IF NOT EXISTS conversion_token_hash text,
  ADD COLUMN IF NOT EXISTS owner_notify_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS customer_notify_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS owner_notify_last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_notify_last_attempt_at timestamptz,
  ADD COLUMN IF NOT EXISTS notify_next_retry_at timestamptz,
  ADD COLUMN IF NOT EXISTS notify_exhausted boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS media_service_requests_notify_retry_idx
  ON public.media_service_requests (notify_next_retry_at)
  WHERE notify_exhausted = false;

CREATE TABLE IF NOT EXISTS public.media_service_conversion_events (
  request_id uuid NOT NULL REFERENCES public.media_service_requests (id),
  event_name text NOT NULL CHECK (event_name IN ('payment_confirmed', 'order_delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, event_name)
);

ALTER TABLE public.media_service_conversion_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_service_conversion_events FROM PUBLIC;
REVOKE ALL ON TABLE public.media_service_conversion_events FROM anon;
REVOKE ALL ON TABLE public.media_service_conversion_events FROM authenticated;
GRANT SELECT, INSERT ON TABLE public.media_service_conversion_events TO service_role;

COMMENT ON TABLE public.media_service_conversion_events IS
  'Idempotent server-side conversion ledger for Servicii Media. No PII.';

COMMIT;
