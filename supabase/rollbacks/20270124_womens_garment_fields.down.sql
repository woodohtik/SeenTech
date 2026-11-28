-- Rollback of 20270124000007_womens_garment_fields.sql: the women's fields as before.
DELETE FROM public.vertical_field_schemas WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key IN ('abaya_style', 'tarha', 'cut');
UPDATE public.vertical_field_schemas
   SET options = '["عباية", "فستان", "جلابية", "تنورة"]'::jsonb,
       options_i18n = '{"en": ["Abaya", "Dress", "Jalabiya", "Skirt"], "ur": ["عبایا", "فراک", "جلابیہ", "اسکرٹ"]}'::jsonb
 WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key = 'garment_type';
UPDATE public.vertical_field_schemas
   SET options = '["واسع", "ضيّق", "كلوش", "بدون"]'::jsonb,
       options_i18n = '{"en": ["Wide", "Fitted", "Flared", "Sleeveless"], "ur": ["کھلی", "تنگ", "گھیر دار", "بغیر آستین"]}'::jsonb
 WHERE vertical_key = 'womens_tailoring' AND applies_to = 'order_item' AND field_key = 'sleeve_style';
ALTER TABLE public.vertical_field_schemas DROP COLUMN IF EXISTS show_for_garments;
