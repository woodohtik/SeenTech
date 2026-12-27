-- =============================================================================
-- seen-ready-made-vertical-task.md, phase 1: a new activity «ملابس جاهزة» (ready_made) for a shop that sells
-- ready-made thobes, abayas, dresses and men's accessories with no made-to-measure work. It sells from the POS
-- from day one: no orders, body measurements, stages of work or fabric by the metre.
--
--  1. The vertical, «قريباً» (coming_soon) until its golden path passes; third at sign-up (sort 3: after men's
--     and women's tailoring; furniture, also 3, is not offered to new shops).
--  2. Its nine stock categories, each counted by the piece, in Arabic, English and Urdu.
--     app_legacy_inventory_category() ties each category key to an inventory_category value (the enum column
--     the old reports read): the clothes to ready_made, the iqal and accessories to accessories. The other
--     activities' keys map as before (apply_vertical_starter's own CASE, moved here).
--  3. Its stages, as a fabric store's (it takes no orders either), without cutting.
--  4. app_starting_modules('ready_made'): the POS, stock, invoices and customers -- no orders.
--  5. Its starter kit at zero stock: six pieces, and «تقصير» and «تضييق» as services sold at the POS.
-- No row of another activity or of any shop changes.
-- Rollback: supabase/rollbacks/20270317_ready_made_vertical.down.sql.
-- =============================================================================

-- 1. The vertical.
INSERT INTO public.verticals (key, name_ar, name_en, name_ur, is_active, sort, readiness, capabilities)
VALUES ('ready_made', 'ملابس جاهزة', 'Ready-made Clothing', 'ریڈی میڈ کپڑے', true, 3, 'coming_soon',
        '{"body_measurements": null, "fabric_consumption": false, "sells_by_length": false, "order_dimensions": false, "orders_module": false, "workshop_term": "technician", "item_term": "piece"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Its categories.
INSERT INTO public.vertical_inventory_categories (vertical_key, category_key, label_ar, label_en, label_ur, sort, measure_kind)
SELECT 'ready_made', d.category_key, d.label_ar, d.label_en, d.label_ur, d.sort, 'count'
  FROM (VALUES
    ('thobes', 'ثياب جاهزة', 'Ready-made thobes', 'ریڈی میڈ تھوب', 1),
    ('abayas', 'عبايات', 'Abayas', 'عبایا', 2),
    ('dresses', 'فساتين', 'Dresses', 'فراک', 3),
    ('shemagh', 'شماغ وغتر', 'Shemaghs & ghutras', 'شماغ اور غترہ', 4),
    ('iqal', 'عقال', 'Iqals', 'عقال', 5),
    ('underwear', 'ملابس داخلية', 'Underwear', 'زیر جامہ', 6),
    ('shoes', 'أحذية', 'Shoes', 'جوتے', 7),
    ('accessories', 'إكسسوارات', 'Accessories', 'لوازمات', 8),
    ('other', 'أخرى', 'Other', 'دیگر', 9)
  ) AS d(category_key, label_ar, label_en, label_ur, sort)
 WHERE NOT EXISTS (SELECT 1 FROM public.vertical_inventory_categories c WHERE c.vertical_key = 'ready_made' AND c.category_key = d.category_key);

CREATE OR REPLACE FUNCTION public.app_legacy_inventory_category(p_category_key text, p_by_length boolean DEFAULT false)
 RETURNS inventory_category
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT (CASE
    WHEN p_category_key IN ('fabric', 'thread', 'button', 'lining', 'accessories', 'ready_made', 'other') THEN p_category_key
    WHEN p_category_key IN ('thobes', 'abayas', 'dresses', 'shemagh', 'underwear', 'shoes') THEN 'ready_made'
    WHEN p_category_key = 'iqal' THEN 'accessories'
    WHEN p_by_length THEN 'fabric'
    ELSE 'other' END)::inventory_category;
$function$;

-- 3. Its stages.
INSERT INTO public.vertical_workflow_stages (vertical_key, stage_key, label_ar, label_en, label_ur, sort, is_terminal, phase, legacy_status, consumes_materials)
SELECT 'ready_made', d.stage_key, d.label_ar, d.label_en, d.label_ur, d.sort, d.terminal, d.phase, d.legacy::order_status, false
  FROM (VALUES
    ('order_received', 'استلام الطلب', 'Order received', 'آرڈر موصول ہوا', 1, false, 'received', 'measurements_taken'),
    ('ready_pickup', 'جاهز للاستلام', 'Ready for pickup', 'وصولی کے لیے تیار', 2, false, 'ready', 'ready'),
    ('delivered', 'تم التسليم', 'Delivered', 'حوالے کر دیا گیا', 3, true, 'delivered', 'delivered'),
    ('cancelled', 'ملغي', 'Cancelled', 'منسوخ', 4, true, 'cancelled', 'cancelled')
  ) AS d(stage_key, label_ar, label_en, label_ur, sort, terminal, phase, legacy)
 WHERE NOT EXISTS (SELECT 1 FROM public.vertical_workflow_stages s WHERE s.vertical_key = 'ready_made' AND s.stage_key = d.stage_key);

-- 4. Its modules (from supabase/schema/functions/app_starting_modules.sql).
CREATE OR REPLACE FUNCTION public.app_starting_modules(p_vertical text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN COALESCE(p_vertical, 'mens_tailoring') = 'mens_tailoring'
              THEN '["orders","inventory","invoicing","customers"]'::jsonb
              WHEN p_vertical = 'ready_made'
              THEN '["pos","inventory","invoicing","customers"]'::jsonb
              ELSE '["pos","orders","inventory","invoicing","customers"]'::jsonb END;
$function$;

-- 5. Its starter kit.
INSERT INTO public.vertical_starter_items (vertical_key, name, category_key, by_length, price, is_service, adds_to_urgent, sort) VALUES
  ('ready_made', 'ثوب جاهز', 'thobes', false, 120, false, false, 1),
  ('ready_made', 'عباية', 'abayas', false, 250, false, false, 2),
  ('ready_made', 'فستان', 'dresses', false, 300, false, false, 3),
  ('ready_made', 'شماغ', 'shemagh', false, 150, false, false, 4),
  ('ready_made', 'غترة', 'shemagh', false, 60, false, false, 5),
  ('ready_made', 'عقال', 'iqal', false, 50, false, false, 6),
  ('ready_made', 'تقصير', 'other', false, 15, true, false, 7),
  ('ready_made', 'تضييق', 'other', false, 25, true, false, 8)
ON CONFLICT (vertical_key, name) DO NOTHING;

-- apply_vertical_starter (from supabase/schema/functions/apply_vertical_starter.sql): the item's inventory_category
-- now comes from app_legacy_inventory_category -- the same values as its old CASE for every other activity.
CREATE OR REPLACE FUNCTION public.apply_vertical_starter()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      public.app_legacy_inventory_category(r.category_key, r.by_length),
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
END $function$;
