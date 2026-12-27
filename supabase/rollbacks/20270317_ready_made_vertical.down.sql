-- Rollback of 20270317000000_ready_made_vertical.sql (seen-ready-made-vertical-task.md, phase 1).
-- Stops if a shop is on ready_made (move it to another activity first): its rows would lose their activity.
-- app_starting_modules and apply_vertical_starter go back to their snapshots before the migration.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenants WHERE vertical = 'ready_made') THEN
    RAISE EXCEPTION 'a shop is on ready_made: move it to another activity before this rollback';
  END IF;
END $$;

-- app_starting_modules(p_vertical text)
CREATE OR REPLACE FUNCTION public.app_starting_modules(p_vertical text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN COALESCE(p_vertical, 'mens_tailoring') = 'mens_tailoring'
              THEN '["orders","inventory","invoicing","customers"]'::jsonb
              ELSE '["pos","orders","inventory","invoicing","customers"]'::jsonb END;
$function$;

-- apply_vertical_starter()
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
END $function$;

DROP FUNCTION IF EXISTS public.app_legacy_inventory_category(text, boolean);

DELETE FROM public.vertical_starter_items WHERE vertical_key = 'ready_made';
DELETE FROM public.vertical_workflow_stages WHERE vertical_key = 'ready_made';
DELETE FROM public.vertical_inventory_categories WHERE vertical_key = 'ready_made';
DELETE FROM public.verticals WHERE key = 'ready_made';

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20270317000000';
