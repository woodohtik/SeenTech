-- Rollback of 20270125000000_furniture_pieces.sql.
DROP TABLE IF EXISTS public.vertical_piece_defaults;
UPDATE public.vertical_field_schemas SET show_for_garments = NULL
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item'
   AND field_key IN ('upholstery_fabric', 'wood_type', 'foam_density', 'width_cm', 'depth_cm', 'height_cm');
UPDATE public.vertical_field_schemas
   SET options = '["كنب", "كرسي", "مرتبة", "ستارة", "طاولة"]'::jsonb,
       options_i18n = '{"en": ["Sofa", "Chair", "Mattress", "Curtain", "Table"], "ur": ["صوفہ", "کرسی", "گدا", "پردہ", "میز"]}'::jsonb
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'piece_type';
UPDATE public.verticals SET name_ar = 'أثاث وتنجيد', name_en = 'Furniture & Upholstery', name_ur = 'فرنیچر اور اپہولسٹری' WHERE key = 'furniture';
