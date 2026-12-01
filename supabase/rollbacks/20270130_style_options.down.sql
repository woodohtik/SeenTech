-- Rollback of 20270130000001_style_options.sql: the table goes. The 'snaps' value stays in
-- closure_type (Postgres cannot drop an enum value); a line saved with it keeps it.
DROP TABLE IF EXISTS public.tenant_style_options;
DROP FUNCTION IF EXISTS public.tenant_style_options_limit();
