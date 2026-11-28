-- seen-open-verticals-task.md, wave 2 (item 6): before and after photos.
--
--   * orders.image_tags: a photo's path -> 'before' or 'after' (a sofa as it
--     came in, and as it left). set_order_image_tags sets them, for the
--     order's own photos only, with the same permission as the photos.
--   * condition_on_receipt: «حالة القطعة عند الاستلام» on the pieces brought
--     in for re-upholstery (not a curtain, which is made new).
--
-- Test: supabase/tests/order_image_tags_test.sql
-- Rollback: supabase/rollbacks/20270125_order_image_tags.down.sql

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS image_tags jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.set_order_image_tags(p_order_id uuid, p_tags jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
  v_images jsonb;
  r record;
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('orders.edit') OR public.app_has_permission('orders.create')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تعديل الطلب' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(images, '[]'::jsonb) INTO v_images FROM public.orders WHERE id = p_order_id AND tenant_id = v_tenant FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_tags IS NULL OR jsonb_typeof(p_tags) <> 'object' THEN
    RAISE EXCEPTION 'وسوم الصور غير صحيحة' USING ERRCODE = '22023';
  END IF;
  FOR r IN SELECT key, value #>> '{}' AS tag FROM jsonb_each(p_tags) LOOP
    IF NOT (v_images ? r.key) THEN
      RAISE EXCEPTION 'صورة ليست من هذا الطلب' USING ERRCODE = '22023';
    END IF;
    IF r.tag IS NULL OR r.tag NOT IN ('before', 'after') THEN
      RAISE EXCEPTION 'الوسم «قبل» أو «بعد» فقط' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  UPDATE public.orders SET image_tags = p_tags, updated_at = now() WHERE id = p_order_id;
  RETURN p_tags;
END $$;
REVOKE ALL ON FUNCTION public.set_order_image_tags(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_order_image_tags(uuid, jsonb) TO authenticated;

INSERT INTO public.vertical_field_schemas (vertical_key, applies_to, field_key, label_ar, label_en, label_ur, field_type, options, options_i18n, sort, show_for_garments)
VALUES ('furniture', 'order_item', 'condition_on_receipt', 'حالتها عند الاستلام', 'Condition when received', 'وصولی کے وقت حالت', 'text', NULL, NULL, 19,
        ARRAY['كنب', 'كرسي', 'كنب زاوية', 'مرتبة', 'مفرش', 'طاولة'])
ON CONFLICT (vertical_key, applies_to, field_key) DO UPDATE
  SET label_ar = EXCLUDED.label_ar, label_en = EXCLUDED.label_en, label_ur = EXCLUDED.label_ur, show_for_garments = EXCLUDED.show_for_garments;
