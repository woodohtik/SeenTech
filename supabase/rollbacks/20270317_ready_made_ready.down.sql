-- Rollback of 20270317000002_ready_made_ready.sql: «ملابس جاهزة» back to «قريباً». A shop already on it keeps
-- working (the readiness gate runs only when a shop's vertical changes). Roll the site's card and page back too.
UPDATE public.verticals SET readiness = 'coming_soon' WHERE key = 'ready_made';
DELETE FROM supabase_migrations.schema_migrations WHERE version = '20270317000002';
