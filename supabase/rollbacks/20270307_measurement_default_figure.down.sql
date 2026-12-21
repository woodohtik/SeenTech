-- Undo 20270307000000_measurement_default_figure.sql (seen-order-inline-customer-task.md, item 4).
-- The column's default goes back to «بيانات ورسم». The shops moved to «رسومي» stay on it (which ones were moved is
-- not recorded, and each shop can pick its default again from its settings). Run the previous app build first:
-- it falls back to «بيانات ورسم» in the code.

ALTER TABLE public.tenant_measurement_settings ALTER COLUMN default_view SET DEFAULT 'data_drawing';
