-- seen-open-verticals-task.md, wave 1 (women's tailoring item 2): the garment
-- types of a women's shop and the options of each -- shown for that garment
-- only (an abaya's «نوع العباية» on an abaya).
--
--   * vertical_field_schemas.show_for_garments: the garment_type values a
--     field belongs to; NULL = every garment (all existing fields).
--   * Women's tailoring: garments عباية / جلابية / فستان سهرة / تنورة / طقم;
--     the abaya's style (رأس، كتف، مغلقة، مفتوحة) and its «طرحة»; the sleeve
--     (واسع، فراشة، ضيّق، كلوش، بدون); the cut; the neck where it applies.
--     The length, lining and embroidery fields stay for every garment.
--
-- Test: supabase/tests/womens_garment_fields_test.sql
-- Rollback: supabase/rollbacks/20270124_womens_garment_fields.down.sql

ALTER TABLE public.vertical_field_schemas ADD COLUMN IF NOT EXISTS show_for_garments text[];

UPDATE public.vertical_field_schemas
   SET options = '["عباية", "جلابية", "فستان سهرة", "تنورة", "طقم"]'::jsonb,
       options_i18n = '{"en": ["Abaya", "Jalabiya", "Evening dress", "Skirt", "Set"], "ur": ["عبایا", "جلابیہ", "شام کا لباس", "اسکرٹ", "سوٹ"]}'::jsonb
 WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key = 'garment_type';

UPDATE public.vertical_field_schemas
   SET options = '["واسع", "فراشة", "ضيّق", "كلوش", "بدون"]'::jsonb,
       options_i18n = '{"en": ["Wide", "Butterfly", "Fitted", "Flared", "Sleeveless"], "ur": ["کھلی", "تتلی", "تنگ", "گھیر دار", "بغیر آستین"]}'::jsonb,
       show_for_garments = ARRAY['عباية', 'جلابية', 'فستان سهرة', 'طقم']
 WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key = 'sleeve_style';

UPDATE public.vertical_field_schemas
   SET show_for_garments = ARRAY['جلابية', 'فستان سهرة', 'طقم']
 WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key = 'neck_shape';

INSERT INTO public.vertical_field_schemas (vertical_key, applies_to, field_key, label_ar, label_en, label_ur, field_type, options, options_i18n, sort, show_for_garments) VALUES
  ('womens_tailoring', 'order_item', 'abaya_style', 'نوع العباية', 'Abaya style', 'عبایا کی قسم', 'select',
   '["رأس", "كتف", "مغلقة", "مفتوحة"]'::jsonb,
   '{"en": ["Head", "Shoulder", "Closed", "Open"], "ur": ["سر", "کندھا", "بند", "کھلی"]}'::jsonb, 2, ARRAY['عباية']),
  ('womens_tailoring', 'order_item', 'tarha', 'الطرحة', 'Tarha (veil)', 'طرحہ', 'select',
   '["مع طرحة", "بدون طرحة"]'::jsonb,
   '{"en": ["With a tarha", "Without"], "ur": ["طرحے کے ساتھ", "بغیر طرحے"]}'::jsonb, 3, ARRAY['عباية']),
  ('womens_tailoring', 'order_item', 'cut', 'القصّة', 'Cut', 'کٹ', 'select',
   '["مستقيمة", "واسعة", "كلوش", "بليسيه"]'::jsonb,
   '{"en": ["Straight", "Wide", "Flared", "Pleated"], "ur": ["سیدھی", "کھلی", "گھیر دار", "پلیٹڈ"]}'::jsonb, 4, ARRAY['عباية', 'فستان سهرة', 'تنورة'])
ON CONFLICT (vertical_key, applies_to, field_key) DO UPDATE
  SET label_ar = EXCLUDED.label_ar, label_en = EXCLUDED.label_en, label_ur = EXCLUDED.label_ur,
      options = EXCLUDED.options, options_i18n = EXCLUDED.options_i18n, show_for_garments = EXCLUDED.show_for_garments;
