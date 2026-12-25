# Servicii Media — reconciliere comercială (WP1)

**Status:** local / preview only. Nu aplica migrarea pe producție din acest PR.

## Rută și model canonic

| Rol | Rută | Tabel | Produs |
|---|---|---|---|
| **Canonic comercial (WP1)** | `/ro/servicii-media` | `public.media_service_requests` | Pachete independente: Esențial 1.000 RON, Accelerare 2.000 RON, Custom |
| Legacy listing-combined | `/ro/media` | `public.media_orders` | Stories / Featured legate de publicarea anunțului |

Clienții, comenzile, rutele și datele istorice `media_orders` rămân neschimbate. `/ro/media` păstrează prețurile și checkout-ul combinat existente. Un pointer pe `/ro/media` trimite pachetele independente către `/ro/servicii-media`.

## Intake active

1. **Primar:** link public (QuickExit, imobiliare.ro, olx.ro, anuntul.ro sau alt URL http/https).
2. **Fallback manual documentat:** dacă nu există link public, clientul bifează fallback-ul și descrie activul (minim 20 caractere): tip, locație, preț, ce trebuie filmat. Nu există portal nou de upload.

## Plată

- `NEXT_PUBLIC_MEDIA_CHECKOUT_ENABLED` rămâne `false` implicit. Lead capture + OP până la autorizarea plății end-to-end.
- Stripe `media_service` este tratat în `/api/stripe/webhook` cu verificare de semnătură, idempotency pe `event.id`, reconciliere pe `media_service_requests`, validare sumă/monedă RON, plată întârziată și anulare.
- **Ordin de plată (OP):** `payment_method=bank_transfer`, `payment_status=awaiting_bank_transfer`, `fulfillment_status=blocked`. Producția pornește numai după `confirm_bank_transfer` HQ, cu operator identificat. Dovada clientului nu este suficientă.

## Notificări

După insert: alertă owner (Resend) + confirmare client dacă există email. Eșecul nu anulează lead-ul; statusul rămâne `failed` pentru retry (`retryFailedMediaServiceNotifications`).

## Evenimente funnel

`view_service`, `select_package`, `begin_checkout`, `generate_lead`, `payment_confirmed`, `order_delivered`.

- Respectă consimțământul analytics/marketing.
- Dedup în `sessionStorage`.
- Fără PII către platformele de advertising.

## Conversii

`payment_confirmed` nu se declanșează din `?checkout=success`. Clientul cere starea server-side cu `requestId` + `conversionToken`. Un URL arbitrar nu poate confirma plata.

## Notificări retry

Cron autentificat: `GET /api/cron/media-service-notify-retry` (`CRON_SECRET`), programat la 5 minute. Backoff: 5 / 15 / 60 minute. Owner și customer se reîncearcă independent. HQ vede eșecurile la `GET /api/hq/media-service-requests`.

## Canale de distribuție

Config structurat în `MEDIA_SERVICE_CHANNEL_CAPABILITIES`:
- garantate: YouTube, Instagram, Facebook — doar conturi corporate QuickExit
- opționale / pending verification: TikTok, LinkedIn, X corporate
- contul personal X al lui Daniel nu se folosește niciodată

Copy-ul public și prețurile rămân neschimbate până la decizia CEO (Option B/C = flip de config).

## SLA operațional (documentar)

Pe zilele cu maximum 5 comenzi, livrarea se face în maximum 24 de ore din momentul în care toate materialele clientului și confirmarea plății au fost primite. Această notă nu modifică prețurile și nu schimbă scope-ul publicat al pachetelor.

## Migrare

Aplicare staging, în ordine:
1. `20261220160000_media_service_requests.sql`
2. `20261221143000_media_service_commercial_readiness.sql`
3. `20261221160000_media_service_rc_v21.sql`

Toate sunt aditive și **NOT APPLIED** pe producție. Rollback staging: `docs/internal/sql/media-service-rc-v21.ROLLBACK.sql` (nu atinge `media_orders`).
