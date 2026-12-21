# Servicii Media — non-destructive production recovery

**Local destructive rollback** (`docs/internal/sql/media-service-rc-v21.ROLLBACK.sql`) drops `media_service_requests`. It is **local-only** and is **not** a production rollback plan.

## Production recovery (no data loss)

1. Keep `NEXT_PUBLIC_MEDIA_CHECKOUT_ENABLED=false`.
2. Pause `/api/cron/media-service-notify-retry` in `vercel.json` if notifications must stop.
3. Revert application code to the previous reviewed commit. Additive tables/columns stay in place and remain readable.
4. Do **not** DROP `media_service_requests`, `media_service_webhook_events`, `media_service_conversion_events`, or `media_service_listing_entitlements`.
5. Do **not** alter `public.media_orders` or `public.listings`.
6. HQ can still read historical orders, payments, entitlements, and conversion events.

## Staging proof

Populate staging, snapshot counts, apply the recovery steps (flag off, no DROP), and confirm row counts are unchanged.
