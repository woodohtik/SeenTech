-- Undo 20270309000000_tenant_milestones.sql (seen-first-time-celebrations-task.md). Run the previous app
-- build first: it calls neither function. Drops which «مبروك» each shop has seen; nothing else.
DROP FUNCTION IF EXISTS public.claim_milestone(text);
DROP FUNCTION IF EXISTS public.app_milestone_reached(uuid, text);
DROP TABLE IF EXISTS public.tenant_milestones;
