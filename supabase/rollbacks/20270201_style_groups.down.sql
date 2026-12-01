-- Rollback of 20270201000000_style_groups.sql: the table goes, and with it the
-- shops' hidden groups -- every group is shown again. Nothing stored on a
-- customer or an order line depends on it.
DROP TABLE IF EXISTS public.tenant_style_groups;
