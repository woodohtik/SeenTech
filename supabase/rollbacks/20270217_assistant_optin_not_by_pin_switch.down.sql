-- Rollback of supabase/migrations/20270217000003_assistant_optin_not_by_pin_switch.sql
-- (seen-legal-final-decisions-2026-12-07.md, phase 2 item 1).
--
-- Puts set_assistant_opt_in() back as 20270217000002 made it: the owner's
-- account only, with no check of a PIN session. After this, an employee who
-- unlocked the owner's device by PIN could turn the assistant on again.
CREATE OR REPLACE FUNCTION public.set_assistant_opt_in(p_on boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tenant   uuid := public.app_current_tenant_id();
  v_uid      text := public.app_current_uid();
  v_provider text;
BEGIN
  IF p_on IS NULL OR v_tenant IS NULL OR v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = v_tenant AND t.owner_uid = v_uid) THEN
    RAISE EXCEPTION 'تفعيل المساعد الذكي وإيقافه لصاحب المحل فقط' USING ERRCODE = '42501';
  END IF;
  SELECT active_provider INTO v_provider FROM public.assistant_settings WHERE id = 'global';
  IF COALESCE(btrim(v_provider), '') = '' THEN
    RAISE EXCEPTION 'المساعد الذكي غير متاح الآن' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.assistant_opt_in_events (tenant_id, enabled, provider, by_uid)
  VALUES (v_tenant, p_on, v_provider, v_uid);
  RETURN jsonb_build_object('enabled', p_on, 'provider', v_provider, 'at', now());
END $function$;
REVOKE ALL ON FUNCTION public.set_assistant_opt_in(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_assistant_opt_in(boolean) TO authenticated;
