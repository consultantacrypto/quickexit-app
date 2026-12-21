-- =============================================================================
-- NOT APPLIED. Included marketplace listing entitlement for paid Media orders.
-- Do not run against production from a pull request.
-- Additive only. Does not alter public.media_orders or public.listings.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.media_service_listing_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES public.media_service_requests (id),
  customer_user_id uuid,
  media_package text NOT NULL CHECK (media_package IN ('esential', 'accelerare', 'custom')),
  listing_package text CHECK (listing_package IS NULL OR listing_package IN ('economy', 'urgent', 'custom')),
  duration_days integer,
  status text NOT NULL CHECK (status IN (
    'granted',
    'awaiting_authorization',
    'declined',
    'associated',
    'published',
    'extended',
    'manual_review',
    'blocked_moderation',
    'activation_failed',
    'revalidation_required',
    'revoked',
    'suspended'
  )),
  listing_id uuid,
  listing_url text,
  campaign_url text,
  included_in_media_bundle boolean NOT NULL DEFAULT true,
  additional_charge_ron numeric NOT NULL DEFAULT 0 CHECK (additional_charge_ron = 0),
  publication_authorized boolean NOT NULL DEFAULT false,
  period_starts_at timestamptz,
  expires_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS media_service_listing_entitlements_listing_uidx
  ON public.media_service_listing_entitlements (listing_id)
  WHERE listing_id IS NOT NULL AND status NOT IN ('declined', 'revoked');

ALTER TABLE public.media_service_listing_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_service_listing_entitlements FROM PUBLIC;
REVOKE ALL ON TABLE public.media_service_listing_entitlements FROM anon;
REVOKE ALL ON TABLE public.media_service_listing_entitlements FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.media_service_listing_entitlements TO service_role;

COMMENT ON TABLE public.media_service_listing_entitlements IS
  'One included listing entitlement per paid Media order. 0 RON additional charge. Period starts on publication.';

COMMIT;
