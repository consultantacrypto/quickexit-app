# Lead SLA alerts

`GET /api/cron/lead-sla` runs hourly. It writes one `lead_followups` row with `event_type = 'sla_alert'` per overdue lead and then stops. It does not email or message anyone. The Ceo reads the recorded alerts with:

```sql
select * from lead_followups where event_type='sla_alert' order by created_at desc
```

Leads that are still `new` are listed in [lead_sla_report.sql](./lead_sla_report.sql).
