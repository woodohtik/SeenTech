-- seen-open-verticals-task.md, phase 5: a starter kit per vertical.
--
--   * vertical_starter_items: each vertical's sample fabrics and materials
--     (in its own categories) and services (the urgent fee for women's
--     tailoring), with a starting price the shop changes.
--   * vertical_starter_components: each piece's default components (a sofa:
--     foam and springs), the shared components engine's defaults.
--   * apply_vertical_starter: adds the kit to the caller's shop -- what it
--     does not have by name, at zero stock, the components linked -- never
--     twice. Optional at sign-up, or from settings (settings.edit or
--     inventory.create). Men's tailoring has no kit (its shops as before).
--
-- Test: supabase/tests/vertical_starter_test.sql
-- Rollback: supabase/rollbacks/20270127_vertical_starter.down.sql

CREATE TABLE IF NOT EXISTS public.vertical_starter_items (
  vertical_key   text NOT NULL REFERENCES public.verticals(key) ON DELETE CASCADE,
  name           text NOT NULL,
  category_key   text NOT NULL,
  by_length      boolean NOT NULL DEFAULT false,
  price          numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  is_service     boolean NOT NULL DEFAULT false,
  adds_to_urgent boolean NOT NULL DEFAULT false,
  sort           integer NOT NULL DEFAULT 0,
  PRIMARY KEY (vertical_key, name)
);
CREATE TABLE IF NOT EXISTS public.vertical_starter_components (
  vertical_key text NOT NULL REFERENCES public.verticals(key) ON DELETE CASCADE,
  garment_type text NOT NULL,
  item_name    text NOT NULL,
  quantity     numeric NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (vertical_key, garment_type, item_name)
);
ALTER TABLE public.vertical_starter_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vertical_starter_components ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vertical_starter_items_read ON public.vertical_starter_items;
CREATE POLICY vertical_starter_items_read ON public.vertical_starter_items FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS vertical_starter_components_read ON public.vertical_starter_components;
CREATE POLICY vertical_starter_components_read ON public.vertical_starter_components FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.vertical_starter_items, public.vertical_starter_components TO authenticated;

INSERT INTO public.vertical_starter_items (vertical_key, name, category_key, by_length, price, is_service, adds_to_urgent, sort) VALUES
  -- Women's tailoring
  ('womens_tailoring', 'كريب', 'fabric', true, 35, false, false, 1),
  ('womens_tailoring', 'شيفون', 'fabric', true, 30, false, false, 2),
  ('womens_tailoring', 'ساتان', 'fabric', true, 40, false, false, 3),
  ('womens_tailoring', 'بطانة', 'lining', true, 15, false, false, 4),
  ('womens_tailoring', 'دانتيل', 'lace', true, 60, false, false, 5),
  ('womens_tailoring', 'خرز كريستال', 'accessories', false, 0.25, false, false, 6),
  ('womens_tailoring', 'أزرار', 'button', false, 1, false, false, 7),
  ('womens_tailoring', 'سحاب', 'accessories', false, 5, false, false, 8),
  ('womens_tailoring', 'تقصير عباية', 'other', false, 25, true, false, 9),
  ('womens_tailoring', 'تضييق فستان', 'other', false, 40, true, false, 10),
  ('womens_tailoring', 'رسوم استعجال', 'other', false, 50, true, true, 11),
  -- Fabric stores
  ('fabric_store', 'قطن', 'cotton', true, 20, false, false, 1),
  ('fabric_store', 'كتان', 'linen', true, 30, false, false, 2),
  ('fabric_store', 'حرير', 'silk', true, 60, false, false, 3),
  ('fabric_store', 'بوليستر', 'synthetic', true, 15, false, false, 4),
  ('fabric_store', 'دانتيل', 'lace', true, 45, false, false, 5),
  ('fabric_store', 'خيط خياطة', 'accessories', false, 5, false, false, 6),
  ('fabric_store', 'أزرار', 'accessories', false, 1, false, false, 7),
  ('fabric_store', 'توصيل', 'other', false, 25, true, false, 8),
  -- Furniture, upholstery and curtains
  ('furniture', 'مخمل', 'upholstery_fabric', true, 45, false, false, 1),
  ('furniture', 'جلد صناعي', 'upholstery_fabric', true, 55, false, false, 2),
  ('furniture', 'كتان تنجيد', 'upholstery_fabric', true, 40, false, false, 3),
  ('furniture', 'بلاك أوت', 'upholstery_fabric', true, 35, false, false, 4),
  ('furniture', 'شيفون ستائر', 'upholstery_fabric', true, 25, false, false, 5),
  ('furniture', 'إسفنج عالي الكثافة (لوح)', 'foam', false, 120, false, false, 6),
  ('furniture', 'سوست', 'springs', false, 8, false, false, 7),
  ('furniture', 'خشب زان (لوح)', 'wood', false, 90, false, false, 8),
  ('furniture', 'سكة ستارة', 'accessories', false, 30, false, false, 9),
  ('furniture', 'موتور ستارة', 'accessories', false, 450, false, false, 10),
  ('furniture', 'توصيل وتركيب', 'other', false, 150, true, false, 11),
  ('furniture', 'فك وتركيب القديم', 'other', false, 80, true, false, 12),
  -- Specialty clothing
  ('specialty_clothing', 'قطن مدرسي', 'fabric', true, 18, false, false, 1),
  ('specialty_clothing', 'بوليستر طبي', 'fabric', true, 22, false, false, 2),
  ('specialty_clothing', 'تريكو رياضي', 'fabric', true, 20, false, false, 3),
  ('specialty_clothing', 'خيط', 'thread', false, 5, false, false, 4),
  ('specialty_clothing', 'أزرار', 'buttons', false, 0.5, false, false, 5),
  ('specialty_clothing', 'سحاب', 'zippers', false, 3, false, false, 6),
  ('specialty_clothing', 'شعار مطرز', 'logos_patches', false, 5, false, false, 7),
  ('specialty_clothing', 'تطريز اسم', 'other', false, 5, true, false, 8),
  ('specialty_clothing', 'طباعة شعار', 'other', false, 8, true, false, 9)
ON CONFLICT (vertical_key, name) DO NOTHING;

INSERT INTO public.vertical_starter_components (vertical_key, garment_type, item_name, quantity) VALUES
  ('womens_tailoring', 'فستان سهرة', 'سحاب', 1),
  ('womens_tailoring', 'جلابية', 'أزرار', 4),
  ('furniture', 'كنب', 'إسفنج عالي الكثافة (لوح)', 4),
  ('furniture', 'كنب', 'سوست', 20),
  ('furniture', 'كرسي', 'إسفنج عالي الكثافة (لوح)', 1),
  ('furniture', 'كرسي', 'سوست', 4),
  ('furniture', 'كنب زاوية', 'إسفنج عالي الكثافة (لوح)', 6),
  ('furniture', 'كنب زاوية', 'سوست', 30),
  ('furniture', 'ستارة', 'سكة ستارة', 1),
  ('specialty_clothing', 'قميص', 'أزرار', 7),
  ('specialty_clothing', 'قميص', 'شعار مطرز', 1)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.apply_vertical_starter()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_vertical text;
  v_items int := 0;
  v_components int := 0;
  r record;
  n int;
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('settings.edit') OR public.app_has_permission('inventory.create')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية إضافة الأصناف' USING ERRCODE = '42501';
  END IF;
  SELECT vertical INTO v_vertical FROM public.tenants WHERE id = v_tenant;
  FOR r IN SELECT * FROM public.vertical_starter_items WHERE vertical_key = v_vertical ORDER BY sort LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.inventory_items WHERE tenant_id = v_tenant AND name = r.name);
    INSERT INTO public.inventory_items (
      tenant_id, name, category, category_key, unit, base_unit, conversion_rate, sku, barcode,
      price_per_unit, is_service, adds_to_urgent, quantity, min_threshold
    ) VALUES (
      v_tenant, r.name,
      CASE WHEN r.category_key IN ('fabric', 'thread', 'button', 'lining', 'accessories', 'ready_made', 'other') THEN r.category_key
           WHEN r.by_length THEN 'fabric' ELSE 'other' END::inventory_category,
      r.category_key,
      (CASE WHEN r.by_length THEN 'meter' ELSE 'piece' END)::inventory_unit,
      (CASE WHEN r.by_length THEN 'meter' ELSE 'piece' END)::inventory_base_unit, 1,
      'START-' || upper(substr(md5(random()::text || r.name), 1, 8)),
      CASE WHEN r.is_service THEN NULL ELSE public.app_internal_ean13() END,
      r.price, r.is_service, r.adds_to_urgent, 0, 0
    );
    v_items := v_items + 1;
  END LOOP;
  FOR r IN
    SELECT c.garment_type, i.id AS item_id, c.quantity
      FROM public.vertical_starter_components c
      JOIN public.inventory_items i ON i.tenant_id = v_tenant AND i.name = c.item_name
     WHERE c.vertical_key = v_vertical
  LOOP
    INSERT INTO public.garment_components (tenant_id, garment_type, item_id, quantity)
    VALUES (v_tenant, r.garment_type, r.item_id, r.quantity)
    ON CONFLICT (tenant_id, garment_type, item_id) DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    v_components := v_components + n;
  END LOOP;
  RETURN jsonb_build_object('items', v_items, 'components', v_components);
END $$;
REVOKE ALL ON FUNCTION public.apply_vertical_starter() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_vertical_starter() TO authenticated;
