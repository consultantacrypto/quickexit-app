-- Recorded SLA alerts (the cron writes one row and never emails or messages anyone):
--   select * from lead_followups where event_type='sla_alert' order by created_at desc
--
-- READ-ONLY. Leads still `new` with no follow-up, older than 2h (Europe/Bucharest report).
-- Works today WITHOUT the lead_followups table (interim for the 09:00 / 21:00 report):
select 'listing_offer' as lead_kind, o.id, o.listing_id, o.offer_price as amount, o.created_at,
       round(extract(epoch from (now() - o.created_at)) / 3600, 1) as age_h,
       o.heard_from
from public.listing_offers o
where o.status = 'new' and o.created_at < now() - interval '2 hours'
union all
select 'listing_inquiry', i.id, i.listing_id, null, i.created_at,
       round(extract(epoch from (now() - i.created_at)) / 3600, 1), i.heard_from
from public.listing_inquiries i
where i.status = 'new' and i.created_at < now() - interval '2 hours'
order by created_at;

-- AFTER the migration (adds the follow-up anti-join):
-- ... and not exists (
--   select 1 from public.lead_followups f
--   where f.lead_kind = 'listing_offer' and f.lead_id = o.id
--     and f.event_type in ('contacted', 'outcome'))
