-- Rollback of 20270202000001_complete_onboarding.sql
-- The setup screen of the release before it writes its steps from the
-- browser and does not call this function.
DROP FUNCTION IF EXISTS public.complete_onboarding(jsonb);
