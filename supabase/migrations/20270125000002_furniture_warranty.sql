-- seen-open-verticals-task.md, wave 2 (item 8): a warranty on a furniture
-- line («مدة الضمان (شهر)»), for every piece. It is one of the line's specs,
-- so it shows on the order, the work card and the invoice (lineSpecsText).
--
-- Test: supabase/tests/furniture_warranty_test.sql
-- Rollback: supabase/rollbacks/20270125_furniture_warranty.down.sql

INSERT INTO public.vertical_field_schemas (vertical_key, applies_to, field_key, label_ar, label_en, label_ur, field_type, options, options_i18n, sort, show_for_garments)
VALUES ('furniture', 'order_item', 'warranty_months', 'مدة الضمان (شهر)', 'Warranty (months)', 'وارنٹی (مہینے)', 'number', NULL, NULL, 20, NULL)
ON CONFLICT (vertical_key, applies_to, field_key) DO UPDATE
  SET label_ar = EXCLUDED.label_ar, label_en = EXCLUDED.label_en, label_ur = EXCLUDED.label_ur,
      field_type = EXCLUDED.field_type, sort = EXCLUDED.sort, show_for_garments = NULL;
