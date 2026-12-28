# Schedule-viewing leads — owner approval

The yellow „Programează o vizionare” button writes `public.listing_inquiries` through `POST /api/listings/[id]/viewing-request`.

| Field | Value |
| --- | --- |
| `inquiry_kind` | `viewing` |
| `inquiry_channel` | `form` |
| `approval_status` | `pending_dani` |
| `preferred_slot` | `today`, `tomorrow`, or `this_week` |
| `preferred_date` / `preferred_time` | exact day and time, nullable |
| `ref_code` | `QE-XXXXXX` shown to the visitor |

The classic „sau lasă-ne un număr” form and `/api/listings/[id]/inquiry` are unchanged. They do not set `approval_status` (it stays NULL). The WhatsApp viewing route is unchanged.

## Who can see a row

Authenticated seller and buyer reads hide `pending_dani` and `rejected` (restrictive RLS). NULL legacy rows and `approved` rows stay visible to the people who could already read them.

`service_role` bypasses RLS. HQ can read the owner queue, including the phone. HQ is not the ANG dashboard.

No seller email is sent for this route. `notification_status` is set to `skipped_disabled`. An owner alert exists only when `QUICKEXIT_ENABLE_LEAD_ALERT=1`, and it goes only to `QUICKEXIT_LEAD_ALERT_EMAIL`. The flag is off unless that env var is set. Do not set it on Vercel production from this change. The alert does not include the phone or the name, and it never addresses the agency.

## Future ANG dashboard sync

Do not import a `listing_inquiries` row into the ANG CRM, and do not show it to an agent, unless `approval_status = 'approved'`.

- `pending_dani` — waiting for Dani. Hidden.
- `rejected` — hidden.
- `NULL` — legacy contact, WhatsApp viewing, or the older leave-a-number form. Not an approval. Do not treat NULL as approved.

`lead_followups` rows with kind `listing_inquiry` must use the same rule: join `listing_inquiries` and skip the follow-up unless that inquiry is `approved`.

Approval itself is not implemented here. A later owner action should set `approval_status`, `approved_by`, `approved_at`, and optional `approval_note` with the service role. There is no public approve endpoint.
