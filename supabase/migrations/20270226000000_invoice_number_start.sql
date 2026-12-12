-- seen-quickstart-settings-invoice-numbers-task.md, phase 3: the owner sets the
-- number of the next invoice («الإعدادات ← تخطيط الفاتورة ← ترقيم الفواتير»),
-- e.g. to carry on from an old system. Never at or below an invoice already
-- issued, nor inside a block of numbers reserved for a device selling offline,
-- so a number is never used twice. The prefix «INV-» stays (Q4); orders keep
-- their own numbering (Q3). Only settings.tax may change it (Q5), and every
-- change is written in the shop's activity log.
--
-- New functions only: allocate_tenant_invoice_number, allocate_tenant_sale_numbers
-- and reserve_offline_numbers are not touched; they keep taking
-- tenant_order_counters.next_invoice_number as they do.
-- Rollback: supabase/rollbacks/20270226_invoice_number_start.down.sql

-- The shop's numbering as it stands: the last invoice issued, the end of the
-- numbers reserved for offline devices, the next number, and the lowest start
-- allowed. Internal: called by the two functions below only.
CREATE OR REPLACE FUNCTION public.app_invoice_numbering(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH issued AS (
    -- Every invoice number is «INV-<n>» (create_pos_sale, issue_tax_invoice_for_order).
    SELECT max(substring(invoice_number FROM '^INV-([0-9]{1,18})$')::bigint) AS n
      FROM public.tax_invoices WHERE tenant_id = p_tenant
  ), reserved AS (
    SELECT max(invoice_from + size - 1) AS n
      FROM public.offline_number_blocks WHERE tenant_id = p_tenant
  )
  SELECT jsonb_build_object(
    'last_issued', i.n,
    'reserved_to', r.n,
    'next', COALESCE((SELECT next_invoice_number FROM public.tenant_order_counters WHERE tenant_id = p_tenant), 1),
    'min_allowed', GREATEST(COALESCE(i.n, 0), COALESCE(r.n, 0)) + 1)
  FROM issued i, reserved r;
$function$;

REVOKE ALL ON FUNCTION public.app_invoice_numbering(uuid) FROM PUBLIC, anon, authenticated;

-- What «ترقيم الفواتير» shows: anyone who may open the settings, or change the
-- numbering (an accountant has settings.tax without settings.view).
CREATE OR REPLACE FUNCTION public.get_invoice_numbering()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant uuid := public.app_current_tenant_id();
BEGIN
  IF v_tenant IS NULL OR NOT (public.app_has_permission('settings.view') OR public.app_has_permission('settings.tax')) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN public.app_invoice_numbering(v_tenant)
    || jsonb_build_object('can_change', public.app_has_permission('settings.tax'));
END;
$function$;

REVOKE ALL ON FUNCTION public.get_invoice_numbering() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_invoice_numbering() TO authenticated;

-- Sets the next invoice's number. The counter's row is locked first: a sale
-- taking a number holds the same row until it commits, so the invoices read
-- after the lock include every number already given.
CREATE OR REPLACE FUNCTION public.set_invoice_number_start(p_start bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant   uuid := public.app_current_tenant_id();
  v_staff    uuid := public.app_actor_staff_id();
  v_name     text;
  v_previous bigint;
  v_info     jsonb;
  v_min      bigint;
BEGIN
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT public.app_has_permission('settings.tax') THEN
    RAISE EXCEPTION 'لا تملك صلاحية تغيير ترقيم الفواتير' USING ERRCODE = '42501';
  END IF;
  IF p_start IS NULL OR p_start < 1 OR p_start > 999999999 THEN
    RAISE EXCEPTION 'رقم البداية من 1 إلى 999999999' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.tenant_order_counters (tenant_id) VALUES (v_tenant) ON CONFLICT (tenant_id) DO NOTHING;
  SELECT next_invoice_number INTO v_previous
    FROM public.tenant_order_counters WHERE tenant_id = v_tenant FOR UPDATE;

  v_info := public.app_invoice_numbering(v_tenant);
  v_min := (v_info->>'min_allowed')::bigint;
  IF p_start < v_min THEN
    IF (v_info->>'reserved_to') IS NOT NULL AND p_start <= (v_info->>'reserved_to')::bigint
       AND p_start > COALESCE((v_info->>'last_issued')::bigint, 0) THEN
      RAISE EXCEPTION 'الرقم داخل أرقام محجوزة لجهاز يبيع بدون إنترنت (حتى %)', v_info->>'reserved_to' USING ERRCODE = '22023';
    END IF;
    RAISE EXCEPTION 'لازم يكون أكبر من آخر فاتورة صدرت (%)', v_min - 1 USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenant_order_counters SET next_invoice_number = p_start WHERE tenant_id = v_tenant;

  SELECT name INTO v_name FROM public.staff WHERE id = v_staff;
  INSERT INTO public.employee_activity_logs (tenant_id, staff_id, staff_name, action, details, occurred_at)
  VALUES (v_tenant, v_staff, COALESCE(v_name, 'System'), 'set_invoice_number_start',
          format('ترقيم الفواتير: الفاتورة الجاية كانت INV-%s وصارت INV-%s', v_previous, p_start), now());

  RETURN jsonb_build_object('previous', v_previous, 'next', p_start, 'min_allowed', v_min);
END;
$function$;

REVOKE ALL ON FUNCTION public.set_invoice_number_start(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_invoice_number_start(bigint) TO authenticated;
