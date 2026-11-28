-- seen-open-verticals-task.md, wave 2 (item 8): a warranty on a furniture
-- line, for every piece, shown on the invoice with the line's specs.
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/furniture_warranty_test.sql
BEGIN;
SELECT plan(2);
SELECT is((SELECT field_type::text FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'warranty_months'),
  'number', 'a furniture line has «مدة الضمان (شهر)»');
SELECT ok((SELECT show_for_garments IS NULL FROM public.vertical_field_schemas WHERE vertical_key = 'furniture' AND field_key = 'warranty_months'),
  'for every piece');
SELECT * FROM finish();
ROLLBACK;
