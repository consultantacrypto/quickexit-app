-- LOCAL-ONLY destructive rollback for Servicii Media RC.
-- Drops media_service_requests. NOT FOR PRODUCTION.
-- Production recovery: docs/internal/media-production-rollback.md
-- Does NOT drop or alter public.media_orders.

BEGIN;

DROP TABLE IF EXISTS public.media_service_listing_entitlements;
DROP TABLE IF EXISTS public.media_service_conversion_events;
DROP TABLE IF EXISTS public.media_service_webhook_events;

ALTER TABLE IF EXISTS public.media_service_requests
  DROP COLUMN IF EXISTS conversion_token_hash,
  DROP COLUMN IF EXISTS owner_notify_attempts,
  DROP COLUMN IF EXISTS customer_notify_attempts,
  DROP COLUMN IF EXISTS owner_notify_last_attempt_at,
  DROP COLUMN IF EXISTS customer_notify_last_attempt_at,
  DROP COLUMN IF EXISTS notify_next_retry_at,
  DROP COLUMN IF EXISTS notify_exhausted,
  DROP COLUMN IF EXISTS intent,
  DROP COLUMN IF EXISTS payment_method,
  DROP COLUMN IF EXISTS payment_status,
  DROP COLUMN IF EXISTS fulfillment_status,
  DROP COLUMN IF EXISTS amount_ron,
  DROP COLUMN IF EXISTS currency,
  DROP COLUMN IF EXISTS stripe_checkout_session_id,
  DROP COLUMN IF EXISTS stripe_payment_intent_id,
  DROP COLUMN IF EXISTS paid_at,
  DROP COLUMN IF EXISTS cancelled_at,
  DROP COLUMN IF EXISTS delivered_at,
  DROP COLUMN IF EXISTS op_confirmed_at,
  DROP COLUMN IF EXISTS op_confirmed_by,
  DROP COLUMN IF EXISTS owner_notify_status,
  DROP COLUMN IF EXISTS customer_notify_status,
  DROP COLUMN IF EXISTS notify_attempts,
  DROP COLUMN IF EXISTS last_notify_error,
  DROP COLUMN IF EXISTS asset_intake,
  DROP COLUMN IF EXISTS asset_notes;

DROP TABLE IF EXISTS public.media_service_requests;

COMMIT;
