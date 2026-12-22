-- seen-order-inline-customer-task.md, item 4: measurements open on «رسومي» (figure) by default.
--
-- The column's default becomes 'figure' (a shop that saves its settings for the first time without picking a view).
-- Shops whose row says «بيانات ورسم» and that show «رسومي» move to it: the settings page saves the default with any
-- other change (the sheet's language), so a shop that picked «بيانات ورسم» cannot be told from one that never
-- touched it (the founder's decision, question 19). A shop on «بيانات» (data), or one that hides «رسومي», keeps its
-- choice. Any shop can pick «بيانات ورسم» again from its settings or «اجعله الافتراضي».
-- No function changes. Undo: supabase/rollbacks/20270307_measurement_default_figure.down.sql (the column's default only).

ALTER TABLE public.tenant_measurement_settings ALTER COLUMN default_view SET DEFAULT 'figure';

UPDATE public.tenant_measurement_settings
   SET default_view = 'figure', updated_at = now()
 WHERE default_view = 'data_drawing'
   AND 'figure' = ANY (enabled_views);
