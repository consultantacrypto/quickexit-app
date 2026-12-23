-- =============================================================================
-- NOT APPLIED.
-- Do not run this file against production or staging from the pull request.
-- Additive only. No UPDATE, no DELETE, no drop, no rename, no type change
-- on existing tables. Stripe checkout, webhooks, and public.payments stay as-is.
--
-- Apply only after review, on the database that should receive Base USDC writes.
-- service_role (BYPASSRLS) is the only writer. anon and authenticated have no
-- policies. Preview must not be treated as a license to apply this remotely.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.base_usdc_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_ref text NOT NULL UNIQUE,
  email text NOT NULL,
  user_id uuid,
  listing_id uuid,
  demand_id uuid,
  package_id text,
  media_package_id text,
  media_order_id uuid,
  amount_ron numeric(12, 2) NOT NULL,
  amount_usdc_units bigint NOT NULL,
  fx_rate_ron_per_usd numeric(18, 8) NOT NULL,
  chain_id integer NOT NULL,
  token_address text NOT NULL,
  treasury_address text NOT NULL,
  builder_code text NOT NULL,
  tx_hash text UNIQUE,
  payer_address text,
  status text NOT NULL DEFAULT 'pending',
  quote_expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT base_usdc_orders_email_check CHECK (char_length(trim(email)) > 3),
  CONSTRAINT base_usdc_orders_amount_ron_check CHECK (amount_ron > 0),
  CONSTRAINT base_usdc_orders_amount_usdc_check CHECK (amount_usdc_units > 0),
  CONSTRAINT base_usdc_orders_fx_check CHECK (fx_rate_ron_per_usd > 0),
  CONSTRAINT base_usdc_orders_status_check CHECK (
    status IN ('pending', 'paid', 'expired', 'failed')
  ),
  CONSTRAINT base_usdc_orders_target_check CHECK (
    listing_id IS NOT NULL OR demand_id IS NOT NULL
  )
);

COMMENT ON TABLE public.base_usdc_orders IS
  'Pending and paid native USDC checkout orders on Base. Service-role only. Independent of Stripe Checkout sessions.';

CREATE INDEX IF NOT EXISTS base_usdc_orders_listing_id_idx
  ON public.base_usdc_orders (listing_id);
CREATE INDEX IF NOT EXISTS base_usdc_orders_demand_id_idx
  ON public.base_usdc_orders (demand_id);
CREATE INDEX IF NOT EXISTS base_usdc_orders_status_created_idx
  ON public.base_usdc_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS base_usdc_orders_user_id_idx
  ON public.base_usdc_orders (user_id);

ALTER TABLE public.base_usdc_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.base_usdc_orders FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.base_usdc_orders FROM PUBLIC;
REVOKE ALL ON TABLE public.base_usdc_orders FROM anon;
REVOKE ALL ON TABLE public.base_usdc_orders FROM authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.base_usdc_orders TO service_role;

COMMIT;
