-- Undo 20270302000000_admin_tenant_page.sql. Run the previous app build first (it calls none of
-- these). The notes written meanwhile go with the table.
-- The `sales` value stays in saas_user_role: Postgres cannot drop an enum value, and the team page
-- offered it before this migration; a row holding it would only lose its page access.
DROP FUNCTION IF EXISTS public.admin_update_tenant_profile(uuid, jsonb);
DROP FUNCTION IF EXISTS public.admin_tenant_timeline(uuid, text[], timestamptz, integer);
DROP FUNCTION IF EXISTS public.admin_tenant_section(uuid, text);
DROP FUNCTION IF EXISTS public.admin_get_tenant_page(uuid);
DROP TABLE IF EXISTS public.saas_tenant_notes;
DROP FUNCTION IF EXISTS public.saas_tenant_notes_author();
DROP FUNCTION IF EXISTS public.app_platform_tenant_fields(text);
DROP FUNCTION IF EXISTS public.app_platform_role();
