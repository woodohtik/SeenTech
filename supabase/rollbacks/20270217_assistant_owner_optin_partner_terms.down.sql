-- Rollback of supabase/migrations/20270217000002_assistant_owner_optin_partner_terms.sql
-- (seen-legal-final-decisions-2026-12-07.md, phase 2 item 1).
--
-- READ BEFORE RUNNING: roll the app back first. The server of this version
-- reads assistant_opt_in_events and answers no question without it.
-- The record of who turned the assistant on, and when, is dropped with the
-- table, and so are the versions the partners agreed to: copy them out first
-- if they are needed.
DROP FUNCTION IF EXISTS public.set_assistant_opt_in(boolean);
DROP TABLE IF EXISTS public.assistant_opt_in_events;
DROP FUNCTION IF EXISTS public.accept_partner_legal_terms(text, text);
ALTER TABLE public.referral_partners
  DROP COLUMN IF EXISTS terms_version,
  DROP COLUMN IF EXISTS privacy_version,
  DROP COLUMN IF EXISTS legal_accepted_at;
