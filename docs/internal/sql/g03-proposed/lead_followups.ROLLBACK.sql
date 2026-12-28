-- Rollback for 20261204120000_lead_followups.sql (not applied). Data in lead_followups is lost.
BEGIN;
DROP TABLE IF EXISTS public.lead_followups;
COMMIT;
