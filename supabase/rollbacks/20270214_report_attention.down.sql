-- Rollback of supabase/migrations/20270214000000_report_attention.sql (seen-reports-by-role-study.md, phase 6a).
DROP FUNCTION IF EXISTS public.report_attention(date, date, uuid, timestamptz);
