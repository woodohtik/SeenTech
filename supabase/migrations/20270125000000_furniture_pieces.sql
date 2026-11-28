-- seen-open-verticals-task.md, wave 2 (items 1-2, question 3's default):
-- furniture, upholstery and curtains in one vertical.
--
--   * verticals: «أثاث وتنجيد وستائر» (en, ur).
--   * piece_type: كنب، كرسي، كنب زاوية، مرتبة، مفرش، ستارة، طاولة; each
--     field shows for its own pieces (no foam on a curtain); the curtain's
--     own fields come with its calculator.
--   * vertical_piece_defaults: the reference fabric per piece (a sofa 18
--     yards, a chair 4…), suggested on the order and changed by the shop
--     (garment_fabric_defaults) or on the line. Stored in metres.
--
-- Test: supabase/tests/furniture_pieces_test.sql
-- Rollback: supabase/rollbacks/20270125_furniture_pieces.down.sql

UPDATE public.verticals
   SET name_ar = 'أثاث وتنجيد وستائر', name_en = 'Furniture, Upholstery & Curtains', name_ur = 'فرنیچر، اپہولسٹری اور پردے'
 WHERE key = 'furniture';

UPDATE public.vertical_field_schemas
   SET options = '["كنب", "كرسي", "كنب زاوية", "مرتبة", "مفرش", "ستارة", "طاولة"]'::jsonb,
       options_i18n = '{"en": ["Sofa", "Chair", "Corner sofa", "Mattress", "Cover", "Curtain", "Table"], "ur": ["صوفہ", "کرسی", "کارنر صوفہ", "گدا", "کور", "پردہ", "میز"]}'::jsonb
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'piece_type';

UPDATE public.vertical_field_schemas SET show_for_garments = ARRAY['كنب', 'كرسي', 'كنب زاوية', 'مرتبة', 'مفرش']
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'upholstery_fabric';
UPDATE public.vertical_field_schemas SET show_for_garments = ARRAY['كنب', 'كرسي', 'كنب زاوية', 'طاولة']
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'wood_type';
UPDATE public.vertical_field_schemas SET show_for_garments = ARRAY['كنب', 'كرسي', 'كنب زاوية', 'مرتبة']
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key = 'foam_density';
UPDATE public.vertical_field_schemas SET show_for_garments = ARRAY['كنب', 'كرسي', 'كنب زاوية', 'مرتبة', 'مفرش', 'طاولة']
 WHERE vertical_key = 'furniture' AND applies_to = 'order_item' AND field_key IN ('width_cm', 'depth_cm', 'height_cm');

CREATE TABLE IF NOT EXISTS public.vertical_piece_defaults (
  vertical_key text NOT NULL REFERENCES public.verticals(key) ON DELETE CASCADE,
  piece_type   text NOT NULL,
  meters       numeric NOT NULL CHECK (meters > 0 AND meters <= 100),
  PRIMARY KEY (vertical_key, piece_type)
);
ALTER TABLE public.vertical_piece_defaults ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vertical_piece_defaults_read ON public.vertical_piece_defaults;
CREATE POLICY vertical_piece_defaults_read ON public.vertical_piece_defaults FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.vertical_piece_defaults TO authenticated;

-- Yards x 0.9144: sofa 18, chair 4, corner sofa 26, mattress 6, cover 5.
INSERT INTO public.vertical_piece_defaults (vertical_key, piece_type, meters) VALUES
  ('furniture', 'كنب', 16.46), ('furniture', 'كرسي', 3.66), ('furniture', 'كنب زاوية', 23.77),
  ('furniture', 'مرتبة', 5.49), ('furniture', 'مفرش', 4.57)
ON CONFLICT (vertical_key, piece_type) DO UPDATE SET meters = EXCLUDED.meters;
