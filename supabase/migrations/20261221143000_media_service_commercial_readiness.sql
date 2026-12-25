-- =============================================================================
-- NOT APPLIED. Servicii Media commercial readiness (WP1).
-- Do not run against production from a pull request.
-- Apply only on staging/local, after explicit GO.
-- Additive only on media_service_requests. Does not alter media_orders.
-- =============================================================================

BEGIN;

ALTER TABLE public.media_service_requests
  ADD COLUMN IF NOT EXISTS intent text,
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'lead',
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'blocked',
  ADD COLUMN IF NOT EXISTS amount_ron numeric,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'ron',
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS op_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS op_confirmed_by text,
  ADD COLUMN IF NOT EXISTS owner_notify_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS customer_notify_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS notify_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_notify_error text,
  ADD COLUMN IF NOT EXISTS asset_intake text NOT NULL DEFAULT 'listing_url',
  ADD COLUMN IF NOT EXISTS asset_notes text;

ALTER TABLE public.media_service_requests
  DROP CONSTRAINT IF EXISTS media_service_requests_payment_method_check;
ALTER TABLE public.media_service_requests
  ADD CONSTRAINT media_service_requests_payment_method_check
  CHECK (payment_method IN ('lead', 'stripe', 'bank_transfer'));

ALTER TABLE public.media_service_requests
  DROP CONSTRAINT IF EXISTS media_service_requests_payment_status_check;
ALTER TABLE public.media_service_requests
  ADD CONSTRAINT media_service_requests_payment_status_check
  CHECK (payment_status IN (
    'unpaid',
    'checkout_pending',
    'awaiting_bank_transfer',
    'paid',
    'cancelled',
    'failed'
  ));

ALTER TABLE public.media_service_requests
  DROP CONSTRAINT IF EXISTS media_service_requests_fulfillment_status_check;
ALTER TABLE public.media_service_requests
  ADD CONSTRAINT media_service_requests_fulfillment_status_check
  CHECK (fulfillment_status IN (
    'blocked',
    'ready',
    'in_production',
    'delivered',
    'cancelled'
  ));

ALTER TABLE public.media_service_requests
  DROP CONSTRAINT IF EXISTS media_service_requests_currency_ron;
ALTER TABLE public.media_service_requests
  ADD CONSTRAINT media_service_requests_currency_ron
  CHECK (currency = 'ron');

ALTER TABLE public.media_service_requests
  DROP CONSTRAINT IF EXISTS media_service_requests_asset_intake_check;
ALTER TABLE public.media_service_requests
  ADD CONSTRAINT media_service_requests_asset_intake_check
  CHECK (asset_intake IN ('listing_url', 'manual_fallback'));

CREATE UNIQUE INDEX IF NOT EXISTS media_service_requests_stripe_session_uidx
  ON public.media_service_requests (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS media_service_requests_dedup_idx
  ON public.media_service_requests (phone, package, listing_url, created_at DESC);

CREATE INDEX IF NOT EXISTS media_service_requests_payment_status_idx
  ON public.media_service_requests (payment_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.media_service_webhook_events (
  event_id text PRIMARY KEY,
  request_id uuid REFERENCES public.media_service_requests (id),
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.media_service_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_service_webhook_events FROM PUBLIC;
REVOKE ALL ON TABLE public.media_service_webhook_events FROM anon;
REVOKE ALL ON TABLE public.media_service_webhook_events FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.media_service_webhook_events TO service_role;

COMMENT ON TABLE public.media_service_requests IS
  'Canonical commercial ledger for /ro/servicii-media. Separate from legacy media_orders.';

COMMIT;
