-- Rollback of 20270130000000_measurement_templates.sql: the tables go (the values stay in
-- customers.measurements, custom included), save_public_measurements as it was.
DROP TABLE IF EXISTS public.tenant_measurement_settings;
DROP TABLE IF EXISTS public.tenant_measurement_fields;
DROP FUNCTION IF EXISTS public.tenant_measurement_fields_limit();

CREATE OR REPLACE FUNCTION public.save_public_measurements(p_token uuid, p_measurements jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_c   record;
  v_new jsonb;
BEGIN
  SELECT id, tenant_id, name, measurements, measurements_token_expires_at INTO v_c
    FROM public.customers WHERE measurements_token = public.measurements_token_digest(p_token) FOR UPDATE;
  IF NOT FOUND OR v_c.measurements_token_expires_at IS NULL OR v_c.measurements_token_expires_at <= now() THEN
    RETURN NULL;
  END IF;
  -- The customer's link never writes the tailor's notes, and never erases
  -- them: whatever notes are stored stay, any sent are dropped.
  v_new := COALESCE(p_measurements, '{}'::jsonb) - 'fieldNotes';
  IF jsonb_typeof(v_c.measurements -> 'fieldNotes') = 'object' THEN
    v_new := v_new || jsonb_build_object('fieldNotes', v_c.measurements -> 'fieldNotes');
  END IF;
  INSERT INTO public.customer_measurement_changes (tenant_id, customer_id, previous, new)
  VALUES (v_c.tenant_id, v_c.id, v_c.measurements, v_new);
  UPDATE public.customers SET measurements = v_new WHERE id = v_c.id;
  INSERT INTO public.notifications (tenant_id, title, message, type, status, metadata)
  VALUES (v_c.tenant_id, 'تحديث مقاسات',
          'سجّل العميل ' || COALESCE(v_c.name, '') || ' مقاساته عبر الرابط.',
          'order', 'unread', jsonb_build_object('customer_id', v_c.id, 'kind', 'measurements_from_link'));
  RETURN jsonb_build_object('customer_id', v_c.id);
END;
$function$;
