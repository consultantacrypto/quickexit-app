# Quick Exit GA4 Events

## Scop

Evenimentele GA4 din Quick Exit sunt folosite pentru:
- analiză de funnel (seller, buyer, ofertare, distribuție),
- analiză de produs (ce acțiuni folosesc utilizatorii în flow-uri),
- analiză de distribuție (share/copy behavior),
- integrare ulterioară în HQ Copilot pentru insight-uri operaționale și prioritizare.

## Reguli Privacy

În tracking-ul GA4 respectăm reguli stricte de minimizare date:
- nu trimitem `email`
- nu trimitem `telefon`
- nu trimitem `full_name`
- nu trimitem `access token`
- nu trimitem date KYC
- nu trimitem texte libere introduse de user
- `listing_id` și `demand_id` sunt permise ca identificatori operaționali **doar pe evenimentele legacy**
- Evenimentele din helper-ul `lib/funnelAnalytics.ts` **nu** trimit email, telefon, titlu, descriere, user id, listing id, texte libere, `purchase` sau valoare/monedă neverificată
- Excepție PF1.2: `listing_pending_reused`, `listing_checkout_resumed`, `listing_checkout_cancelled` **nu** trimit `listing_id`, titlu, descriere, email, telefon sau preț

## Publish draft (browser-only)

Ciorna de publicare este doar în browser. Nu există draft în baza de date.

| Cheie | Storage | Rol |
|---|---|---|
| `quickExitListingDraft` | sessionStorage | schema v2 a formularului |
| `quickExitListingAuthResume` | sessionStorage | flag resume after auth (same tab) |
| `quickExitListingDraftAuthHandoff` | localStorage | magic-link handoff, TTL 45 min |

- Schema: `LISTING_DRAFT_VERSION = 2` (V1 este migrat la citire; versiuni necunoscute eșuează închis).
- Expirare: **24 de ore** de la `timestamp` (`LISTING_DRAFT_TTL_MS`). Ciornele expirate, JSON invalid sau câmpuri necunoscute sunt șterse și tratate ca vizită nouă (pasul 1).
- Restore: nu este silențios. Utilizatorul alege „Continuă ciorna” sau „Șterge ciorna și începe un anunț nou”. Continuarea validează pașii 1–3 și revine la cel mai devreme pas incomplet; checkout-ul nu pornește dintr-o ciornă invalidă.
- Ștergerea ciornei elimină datele din formular. Contul utilizatorului nu este afectat. Nu există un al doilea confirm nested.

### Câmpuri exacte

`quickExitListingDraft` (sessionStorage): `version`, `timestamp`, `step`, `category`, `adTitle`, `description`, `exitPrice`, `pricingMode`, `isExitPriceManuallyEdited`, `manualMarketPrice`, `marketPrice`, `analyzedItems`, `saleStrategy`, `selectedPackage`, `saleMethod`, `formData` (`make`, `model`, `year`, `km`, `fuel`, `engine`, `transmission`, `bodyType`, `status`, `tva`, `propType`, `surface`, `rooms`, `buildYear`, `floor`, `parking`, `landSurface`, `location`, `brand`, `refModel`, `purchaseYear`, `mechanism`, `material`, `boxPapers`, `businessDomain`, `businessAge`, `revenue`, `profit`, `employees`, `includes`, `specs`, `warranty`), `evaluationConfidenceScore?`, `evaluationPrefillActive`, `evaluationHandoffActive`, `pendingListingId?`, `pendingListingCreatedAt?`.

`quickExitListingAuthResume` (sessionStorage): valoarea `"1"` (flag same-tab). Fără email, telefon, token.

`quickExitListingDraftAuthHandoff` (localStorage, 45 min): `version`, `timestamp`, `expiresAt`, `reason: "auth_required"`, `draft` (același obiect ca draft-ul de sesiune). Handoff expirat/invalid este șters. Nu conține email/telefon (auth-ul existent nu le cere în această cheie).

Nu se persistă: File, imagini base64, blob/object URL, token Supabase, Stripe session/client secret. `pendingListingId` este UUID pentru resume checkout, nu este trimis în helper-ul de funnel.

## Consent (Advanced Consent Mode v2, fail-closed)

Cheia: `quickexit_consent_preferences` (obiect versionat). Migrare din `quickexit_analytics_consent`:
- `granted` → `analytics: true`, `marketing: false` (marketing nu se activează automat);
- `denied` → ambele false;
- absent/invalid → fără consimțământ opțional (banner).

| Categorie | Ce include | Implicit |
|---|---|---|
| necessary | auth, limbă, ciorne, securitate, continuitate checkout, preferințe esențiale | mereu true |
| analytics | cookie-uri GA4, funnel complet, UTM sanitizat | false până la acord |
| marketing | TikTok Pixel; `ad_storage` / `ad_user_data` granted pentru măsurarea conversiilor Google Ads **prin GA4** (fără tag AW-). `ad_personalization` rămâne denied | false până la acord |

Ordine garantată: `gtag('consent', 'default', denied…)` înainte de orice `config` sau `event`. `gtag.js` se poate încărca **o singură dată** pentru ping-uri cookieless (modelare). Nu pretindem că Advanced Consent Mode transformă toate clickurile în sesiuni GA4. TikTok se încarcă **doar** după marketing granted. Nu există GTM, AW-*, enhanced conversions sau advanced matching.

| Stare | gtag.js | Consent | Funnel | UTM persistat | TikTok | Cookie-uri Google/TikTok |
|---|---|---|---|---|---|---|
| absent | max 1 load | default denied | cookieless, fără PII | 0 | 0 | 0 |
| respinge opționale | max 1 load | denied | cookieless | 0 | 0 | 0 |
| doar analiză | 1 | analytics granted, ad_* denied | complet + UTM | da | 0 | doar analiză, după grant |
| doar marketing | 1 | analytics denied; ad_storage/ad_user_data granted; ad_personalization denied | cookieless | 0 | da | fără analytics cookies |
| acceptă toate | 1 | analytics + ad_storage/ad_user_data granted; ad_personalization denied | complet + UTM, fără dubluri | da | da | după grant |
| retrage tot | rămâne încărcat | denied | doar cookieless | șters | 0 (reload dacă era încărcat) | first-party Google/TikTok șterse |

Namespace UTM canonic în payload: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` (fără `attribution_utm_*`, fără `source`/`medium`/`campaign`/`campaign_id`/`term`/`content`/`gclid`/`dclid` custom). Parametrul de funnel este `funnel_source`. Evenimentele legacy și TrackedLink folosesc `interaction_source`. Protecția centrală din `lib/analyticsParams.ts` elimină cheile rezervate chiar dacă un call site le trimite accidental.

Formularul de publicare rămâne funcțional fără consimțământ opțional. Revoke nu șterge ciorne, auth sau limbă.

Nu se marchează Key events în GA4 din acest sprint — doar documentare. Nu activăm enhanced conversions / advanced matching.

## Funnel events (canonical helper)

Pasul 2 al produsului: fotografiile și descrierea sunt **opționale**. `listing_step_2_complete` se emite doar pe calea existentă de părăsire a pasului 2 (continue către preț, sau `generateAiPricing` după validarea pasului 1 + Turnstile dacă e activ). Nu s-au inventat reguli noi de validare pentru analytics.

`begin_checkout` se emite imediat înainte de `fetch("/api/stripe/checkout")`. Un checkout eșuat poate fi reîncercat (`skipOnce: true`); nu este `purchase`.

`offer_submitted` se emite doar după insert-ul existent reușit. Deschiderea/închiderea modalului nu îl fabrică.

`publish_page_view` și `listing_view` sunt gated once (module once-gate + ref pe listing) ca React Strict Mode să nu dubleze.

Nu există eveniment `purchase` până când succesul de plată este verificat server-side (webhook). URL `payment=success` nu fabrică purchase.

## Canonical ↔ legacy mapping

Ambele evenimente pot încă porni la aceeași acțiune (HQ Copilot / istoric). **Nu importa ambele ca conversii Google Ads.**

| Canonical | Boundary | Legacy equivalent | GA4 Key event (recomandare, nu marcat acum) | Counting |
|---|---|---|---|---|
| `publish_page_view` | mount real `/pune-anunt` | `gtag('config')` page_view only — nu este a doua conversie Ads | nu | once per real page load |
| `listing_started` | first successful step 1, or continue draft | `start_post_listing` | nu | once per page load |
| `listing_step_1_complete` | after existing step 1 validation | `listing_step_completed` (`step=1`) | **da** | once per successful transition / page load |
| `listing_step_2_complete` | after existing leave-step-2 path | `listing_step_completed` (`step=2`) | nu | once per successful transition / page load |
| `listing_step_3_complete` | after existing step 3 pricing validation | `listing_step_completed` (`step=3`) | **da** | once per successful transition / page load |
| `begin_checkout` | immediately before existing checkout request | `checkout_listing_started`, later `checkout_created` | **da** | retry allowed on failed checkout |
| `listing_view` | after valid **active** listing is loaded | `view_listing` | nu | once per listing load (Strict Mode safe) |
| `request_details_click` | listing inquiry CTA | `click_listing_offer` and FM `click_request_personalized_offer` | nu | once per page load |
| `offer_started` | offer modal opens (`interaction_source=deep_link` from `?oferta=1` or `#oferta`) | none | nu | once per page load |
| `offer_submitted` | successful listing offer insert | `submit_listing_offer` | **da** | once per successful insert |

Key events recomandate pentru funnel-ul inițial (document only): `listing_step_1_complete`, `listing_step_3_complete`, `begin_checkout`, `offer_submitted`.

## Funnel events (canonical helper) — params

| event_name | boundary | params (enums only) |
|---|---|---|
| `publish_page_view` | mount `/pune-anunt` | `locale`, `funnel_source=publish_form` |
| `listing_started` | first successful step 1, or continue draft | `locale`, `category`, `funnel_source`, `sale_strategy` |
| `listing_step_1_complete` | after step 1 validation | `locale`, `category`, `step=1`, `funnel_source`, `sale_strategy` |
| `listing_step_2_complete` | after leaving step 2 via existing validation path | `locale`, `category`, `step=2`, `funnel_source`, `sale_strategy` |
| `listing_step_3_complete` | after step 3 pricing validation | `locale`, `category`, `step=3`, `funnel_source`, `sale_strategy` |
| `begin_checkout` | immediately before existing `/api/stripe/checkout` request | `locale`, `category`, `funnel_source`, `sale_strategy` |
| `listing_view` | active listing detail load | `locale`, `category`, `funnel_source=listing_detail`, `sale_strategy` |
| `request_details_click` | listing inquiry CTA | `locale`, `category`, `funnel_source`, `sale_strategy` |
| `offer_started` | offer modal opens | `locale`, `category`, `funnel_source`, `sale_strategy`, `interaction_source=deep_link` when opened from `?oferta=1` or `#oferta` |
| `offer_submitted` | successful listing offer insert | `locale`, `category`, `funnel_source`, `sale_strategy` |

Helper-ul `lib/funnelAnalytics.ts` **nu** trimite email, telefon, titlu, descriere, user id, listing id, image URL, click IDs, texte libere, `purchase` sau valoare/monedă neverificată.

Evenimentele legacy rămân pentru HQ Copilot. Nu au fost șterse.

## Lista Evenimentelor

| event_name | pagină | moment declanșare | parametri | scop business |
|---|---|---|---|---|
| `click_evaluate` | `app/page.tsx` | click CTA către `/evaluare` | `interaction_source` | măsoară intrarea în funnel-ul de evaluare |
| `click_post_listing` | `app/page.tsx` | click CTA către `/pune-anunt` | `interaction_source` | măsoară intenția directă de publicare anunț |
| `click_capital_available` | `app/page.tsx` | click CTA către `/capital-disponibil` | `interaction_source` | măsoară interesul pentru cereri active |
| `start_evaluation` | `app/[locale]/evaluare/EvaluareClient.tsx` | la pornirea evaluării | `category` | măsoară începutul evaluării pe categorii |
| `evaluation_success` | `app/[locale]/evaluare/EvaluareClient.tsx` | la evaluare reușită | `category`, `data_quality_label`, `confidence_score` | măsoară calitatea și finalizarea evaluării |
| `evaluation_failed` | `app/[locale]/evaluare/EvaluareClient.tsx` | API error / timeout / 429 / 400 | `category`, `status_code`, `reason` | măsoară eșecul evaluării |
| `selected_price_strategy` | `app/[locale]/evaluare/EvaluareClient.tsx` | la alegerea uneia dintre cele 4 strategii | `category`, `selected_price_type`, `data_quality_label`, `confidence_score` | distribuție strategii preț |
| `click_evaluation_to_listing` | `app/[locale]/evaluare/EvaluareClient.tsx` | CTA listare după evaluare | `category`, `selected_price_type`, `data_quality_label`, `confidence_score`, `interaction_source` | conversie evaluare → listare |
| `listing_prefilled_from_evaluation` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | la prefill din draft/query | `category`, `has_exit_price`, `selected_price_type`, `prefill_level` | handoff reușit evaluator → formular |
| `listing_step_completed` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | la finalizarea pașilor 1–4 | `step`, `category`, `interaction_source`, `selected_price_type`, `prefill_level` | abandon pe pași formular |
| `listing_submit_attempt` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | înainte/după submit listing | `category`, `package_id`, `status`, `reason`, `interaction_source`, `selected_price_type` | fricțiune auth/upload/save |
| `listing_draft_saved` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | autosave / auth gate | `step`, `category`, `package`, `draft_version`, `reason` | persist draft (fără PII text) |
| `listing_draft_restored` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | la mount dacă există draft | `step`, `category`, `package`, `draft_version`, `reason`, `interaction_source` (`session` \| `auth_handoff`) | restore după refresh/auth |
| `listing_auth_opened` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | AuthModal la auth_required | `step`, `category`, `package`, `draft_version`, `reason` | intent auth din publish |
| `listing_auth_resumed` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | după callback auth + draft | `step`, `category`, `package`, `draft_version`, `reason`, `interaction_source` | resume funnel |
| `listing_draft_cleared` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx`, `dashboard` | abandon sau `payment=success` | `step`, `category`, `package`, `draft_version`, `reason` (`user_discard` \| `payment_success`) | cleanup draft |
| `listing_pending_reused` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | submit reutilizează listing `pending_payment` existent | `interaction_source=publish_form`, `category`, `package`, `reason` | evita INSERT duplicat |
| `listing_checkout_resumed` | `app/[locale]/dashboard/page.tsx` | CTA „Finalizează plata” (card sau banner cancel) | `interaction_source` (`dashboard` \| `cancel_banner`), `category`, `package`, `reason` | resume checkout fără listing nou |
| `listing_checkout_cancelled` | `app/[locale]/dashboard/page.tsx` | return Stripe `payment=cancel` pentru listing propriu | `interaction_source=cancel_banner`, `category`, `package`, `reason` | abandon plată cu listing salvat |
| `start_post_listing` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | step 1 → 2 | `category`, `interaction_source`, `selected_price_type`, `prefill_level` | început funnel listare |
| `checkout_listing_started` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | înainte de Stripe redirect | `category`, `package_id`, `amount`, `checkout_type`, `interaction_source`, `selected_price_type`, `prefill_level` | intenție plată |
| `checkout_created` | `app/[locale]/pune-anunt/PuneAnuntClient.tsx` | sesiune Stripe creată | `checkout_type`, `listing_id`, `package_id`, `amount`, `status`, `interaction_source`, `selected_price_type` | confirmare creare checkout |
| `start_post_demand` | `app/[locale]/posteaza-cerere/page.tsx` | la intrarea în flow-ul de cerere | `category` | măsoară începutul funnel-ului buyer |
| `checkout_demand_started` | `app/[locale]/posteaza-cerere/page.tsx` | înainte de pornirea checkout demand | `category`, `price` | măsoară intenția de plată buyer |
| `view_capital_disponibil` | `app/capital-disponibil/page.tsx` | la încărcare pagină (client-side) | `page_path` | măsoară trafic pe zona de cereri active |
| `click_send_demand_offer` | `app/capital-disponibil/page.tsx` | click pe „Trimite ofertă” | `demand_id`, `category` | măsoară trecerea spre funnel ofertare |
| `view_listing` | `app/anunt/[id]/page.tsx` | la încărcare anunț activ | `listing_id`, `category`, `status` | măsoară view-uri pe anunțuri active |
| `click_listing_offer` | `app/anunt/[id]/page.tsx` | click CTA ofertă pe pagina anunțului | `listing_id`, `category` | măsoară intenția de ofertare pe listing |
| `click_listing_inquiry` | `app/[locale]/anunt/[id]/AnuntClient.tsx` | click CTA „solicită detalii” (nu ofertă) | `listing_id`, `category` | măsoară deschiderea fluxului de solicitare detalii |
| `submit_listing_inquiry` | `app/[locale]/anunt/[id]/AnuntClient.tsx` | după persist reușit al solicitării (`status=recorded`) | `listing_id`, `category`, `status` | măsoară conversia de solicitare; **nu** trimite telefon, mesaj, email, `notified` sau status de provider |
| `copy_social_share` | `app/anunt/[id]/page.tsx` | la copy în Social Distribution Kit | `listing_id`, `channel` | măsoară distribuția organică per canal |
| `submit_demand_offer` | `app/trimite-oferta/[id]/page.tsx` | după submit ofertă cu succes | `demand_id`, `category` | măsoară conversia în funnel-ul de ofertare |
| `click_pricing_package` | `app/tarife/page.tsx` | click pe CTA pachet | `package_id`, `price` | măsoară interesul pe pachete și prețuri |
| `hq_copilot_run` | `app/hq-admin/page.tsx` | la rulare HQ Copilot | `mode` | măsoară utilizarea funcției admin/copilot |

## Future Mobility events (Sprint 1A)

| event_name | pagină | moment declanșare | parametri | scop business |
|---|---|---|---|---|
| `view_future_mobility` | `app/[locale]/future-mobility/page.tsx` | la încărcare hub | `page_path` | măsoară trafic pe colecția Future Mobility |
| `click_future_mobility_model` | `app/[locale]/future-mobility/FutureMobilityListingGrid.tsx` | click card model | `listing_id`, `model_slug`, `availability_type` | măsoară interes pe modele din colecție |
| `click_request_personalized_offer` | `app/[locale]/anunt/[id]/AnuntClient.tsx` | CTA FM la comandă | `listing_id`, `category`, `collection`, `model_slug`, `availability_type` | măsoară intenția de ofertă personalizată |

`view_listing` poate include opțional: `collection`, `model_slug`, `availability_type` pentru listări FM.

## Acquisition CTA events

| event_name | pagină | destination | scop business |
|---|---|---|---|
| `click_investor_below_market_guide` | `app/pentru-investitori/page.tsx` | `/ghid/active-sub-pretul-pietei` | măsoară interesul buyer pentru ghidul de analiză oportunități |
| `click_investor_view_assets` | `app/pentru-investitori/page.tsx` | `/capital-disponibil` | măsoară trecerea investitorilor în zona activelor/cererilor active |
| `click_investor_post_demand` | `app/pentru-investitori/page.tsx` | `/posteaza-cerere` | măsoară intenția de publicare cerere cumpărare din pagina investitori |
| `click_seller_exit_price_guide` | `app/pentru-vanzatori/page.tsx` | `/ghid/exit-price` | măsoară interesul seller pentru ghidul de pricing |
| `click_seller_evaluate_asset` | `app/pentru-vanzatori/page.tsx` | `/evaluare` | măsoară intrarea seller în funnel-ul de evaluare din pagina dedicată |
| `click_seller_post_listing` | `app/pentru-vanzatori/page.tsx` | `/pune-anunt` | măsoară intenția directă de publicare anunț din pagina seller |
| `click_seller_view_pricing` | `app/pentru-vanzatori/page.tsx` | `/tarife` | măsoară interesul seller pentru pachete/tarife |
| `click_guide_exit_price_evaluate` | `app/ghid/exit-price/page.tsx` | `/evaluare` | măsoară progresul din ghid în funnel-ul de evaluare |
| `click_guide_exit_price_post_listing` | `app/ghid/exit-price/page.tsx` | `/pune-anunt` | măsoară progresul din ghid în funnel-ul de publicare |
| `click_guide_exit_price_view_assets` | `app/ghid/exit-price/page.tsx` | `/` | măsoară revenirea din ghid către zona de active |
| `click_guide_below_market_investors` | `app/ghid/active-sub-pretul-pietei/page.tsx` | `/pentru-investitori` | măsoară progresul din ghid către pagina de investitori |
| `click_guide_below_market_view_assets` | `app/ghid/active-sub-pretul-pietei/page.tsx` | `/` | măsoară revenirea din ghid către marketplace |
| `click_guide_below_market_post_demand` | `app/ghid/active-sub-pretul-pietei/page.tsx` | `/posteaza-cerere` | măsoară intenția buyer de a publica cerere din ghid |

## Checkout outcome events

| event_name | când se trimite | params | flow | notes |
|---|---|---|---|---|
| `checkout_listing_success` | la redirect în `dashboard` după checkout listing cu `payment=success` | `interaction_source`, `checkout_type`, `status`, `listing_id`, `session_id`, `payment` | listing | tracking client-side pe redirect; webhook rămâne sursa finală pentru activare |
| `checkout_listing_cancel` | la redirect în `dashboard` după anulare checkout listing cu `payment=cancel` | `interaction_source`, `checkout_type`, `status`, `listing_id`, `session_id`, `payment` | listing | tracking client-side pe redirect; webhook nu activează listing-ul la cancel |
| `payment_success_from_evaluation` | dashboard success când `listings.details.acquisition_source === "evaluation"` | `checkout_type`, `status`, `category`, `selected_price_type`, `prefill_level`, `listing_id`, `interaction_source=evaluation` | listing | conversie finală din funnel evaluator |
| `payment_cancel_from_evaluation` | dashboard cancel când listing vine din evaluator | `checkout_type`, `status`, `category`, `selected_price_type`, `prefill_level`, `listing_id`, `interaction_source=evaluation` | listing | abandon plată din funnel evaluator |
| `checkout_demand_success` | la redirect în `dashboard` după checkout demand cu `payment=success` | `interaction_source`, `checkout_type`, `status`, `demand_id`, `session_id`, `payment` | demand | tracking client-side pe redirect; webhook rămâne sursa finală pentru activare |
| `checkout_demand_cancel` | la redirect în `dashboard` după anulare checkout demand cu `payment=cancel` | `interaction_source`, `checkout_type`, `status`, `demand_id`, `session_id`, `payment` | demand | tracking client-side pe redirect; webhook nu activează demand-ul la cancel |

## Tech catalog events

Evenimentele de mai jos trec prin `trackEvent` din `lib/analytics.ts` și respectă consimțământul. Nu folosesc cheile rezervate `source`, `medium`, `campaign`, `content`.

| event_name | când se trimite | params | PII note | scop business |
|---|---|---|---|---|
| `tech_catalog_view` | la deschiderea `/ro/tech-recomandat` | `locale` | fără date personale | măsoară vizitele catalogului Tech |
| `affiliate_click` | click pe un CTA de produs cu `affiliate_url` aprobat | `product_id`, `product_slug`, `brand`, `affiliate_network`, `placement` (`catalog` \| `gadgets` \| `home`) | fără URL de afiliere, fără comision | măsoară click-urile spre magazinele partenere |

## Offer intent events

| event_name | când se trimite | params | PII note | scop business |
|---|---|---|---|---|
| `submit_listing_offer` | după insert reușit în `listing_offers` din `app/anunt/[id]/AnuntClient.tsx` (ofertă custom) | `interaction_source`, `listing_id`, `category`, `offer_type`, `amount`, `status` | nu trimite `buyer_phone`, `buyer_email`, `message` | măsoară conversia de ofertare pe listing activ |
| `click_listing_inquiry` | click CTA solicitare detalii | `listing_id`, `category` | nu trimite telefon/mesaj | intent de contact, nu ofertă |
| `submit_listing_inquiry` | după răspuns 200 de la `POST /api/listings/[id]/inquiry` (înregistrare reușită) | `listing_id`, `category`, `status=recorded` | nu trimite telefon, mesaj, email, `notification_status` | conversie solicitare; eșecurile nu trimit eveniment (doar copy în UI), ca să nu duplicăm convenția `evaluation_failed` pe un flux fără reason enum stabilit |
| `submit_accept_exit_price` | după insert reușit în `listing_offers` din `app/anunt/[id]/AnuntClient.tsx` (accept preț exit) | `interaction_source`, `listing_id`, `category`, `offer_type`, `amount`, `status` | nu trimite `acceptPhone`, `acceptEmail`, text liber | măsoară intenția fermă de cumpărare la prețul afișat |
| `dashboard_offer_accept` | după update reușit al statusului ofertei în `app/dashboard/page.tsx` | `interaction_source`, `offer_id`, `listing_id`, `demand_id`, `offer_context`, `status` | nu trimite date de contact din ofertă | măsoară deciziile de acceptare în camera de negociere |
| `dashboard_offer_reject` | după update reușit al statusului ofertei în `app/dashboard/page.tsx` | `interaction_source`, `offer_id`, `listing_id`, `demand_id`, `offer_context`, `status` | nu trimite date de contact din ofertă | măsoară deciziile de respingere în camera de negociere |

## Attribution fields

- Capturăm first-touch **doar după consimțământ `granted`**, și **doar** UTM: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`.
- Nu se stochează `referrer`, `landing_path`, `first_seen_at`, click IDs (`gclid`, `fbclid`, `ttclid`, …), email, telefon, listing id.
- Fiecare valoare este sanitizată (`[a-zA-Z0-9._- ]`) și limitată la 120 caractere. Valori cu `@`, `://` sau click-id sunt respinse.
- Persistența este în `localStorage` pe cheia `quickexit_attribution`. Fără cookies și fără sessionStorage pentru acest helper.
- Strategia este **first-touch only** (nu suprascriem UTM existent).
- Câmpurile se atașează în `trackEvent` ca `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` când consimțământul de analiză este acordat.
- Revoke șterge `quickexit_attribution` și oprește dispatch-urile viitoare.
- Nu colectăm PII. Nu persistăm attribution în DB. Helper-ul nu creează advertising identifiers.

### Stripe checkout metadata attribution

- Attribution first-touch este trimis din client către checkout API pentru flow-urile:
  - listing checkout (`/api/checkout`)
  - demand checkout (`/api/checkout-demand`)
- Câmpurile acceptate sunt whitelist-only: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `referrer`, `landing_path`, `first_seen_at`.
- Server-side se aplică sanitizare defensivă: doar stringuri, `trim()`, max 120 caractere, ignorare completă pentru câmpuri nepermise.
- În Stripe Session metadata câmpurile sunt mapate cu prefix `attr_*`:
  - `attr_utm_source`, `attr_utm_medium`, `attr_utm_campaign`, `attr_utm_content`, `attr_utm_term`
  - `attr_referrer`, `attr_landing_path`, `attr_first_seen_at`
- Nu se trimit PII în metadata Stripe.
- Dacă attribution lipsește sau e invalid, checkout continuă normal.
- Logica de activare webhook rămâne neschimbată și nu depinde de `attr_*`.
- Persistența în DB pentru attribution încă nu există.

## Funnel-uri Urmărite

- **Funnel evaluator → checkout:** `click_evaluate` → `start_evaluation` → `evaluation_success` → `selected_price_strategy` → `click_evaluation_to_listing` → `listing_prefilled_from_evaluation` → `listing_step_completed` → `checkout_listing_started` → `checkout_created` → `checkout_listing_success` → `payment_success_from_evaluation`
- **Funnel vânzător (legacy):** `home` → `evaluare` → `pune-anunt` → `checkout listing`
- **Funnel cumpărător:** `home/capital` → `posteaza-cerere` → `checkout demand`
- **Funnel ofertare:** `capital-disponibil` → `trimite-oferta` → `submit_demand_offer`
- **Funnel distribuție:** `view_listing` → `copy_social_share` → trafic UTM ulterior
- **Funnel admin:** `hq_copilot_run`

### Parametri evaluator (safe)

Permise în GA4: `category`, `interaction_source`, `funnel_source`, `selected_price_type`, `prefill_level`, `package_id`, `amount` (doar preț pachet RON), `checkout_type`, `status`, `data_quality_label`, `confidence_score`, `has_exit_price`, `has_market_reference`, `step`, `reason`.

**Nu trimite niciodată:** brand, model, km, titlu anunț, description, email, telefon, nume, texte libere, preț exact al activului.

### Metadata listing (JSON `details`, fără schema change)

Când listingul este creat din flow-ul evaluator (query `source=evaluation` pe `/pune-anunt`, draft sau query prefill):
- `acquisition_source: "evaluation"`
- `evaluation_handoff: true`
- `selected_price_type` (enum valid: `market`, `quick_exit`, `fast_sale`, `liquidation`, `manual`)
- `prefill_level` (enum valid: `price_only`, `partial_details`, `full_details`)

Nu depinde de existența `referenceMarketPrice`. Listings directe (fără evaluator) nu primesc aceste câmpuri.

Folosit pentru atribuire checkout și evenimente `payment_*_from_evaluation`.

## Recomandări Viitoare (Sprint 3B+)

- protecția centrală rămâne fail-closed pe cheile rezervate GA4; nu reintroduce `source`/`medium`/`campaign` în payloaduri
- integrare Google Analytics Data API în HQ Copilot pentru insight-uri automate
- evaluare `page_view` custom doar dacă apare nevoie reală (evităm dublări inutile)
- tracking conversii reale din webhook, separat, server-side, într-un sprint viitor

