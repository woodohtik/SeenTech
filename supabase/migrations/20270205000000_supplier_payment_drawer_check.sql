-- seen-live-audit-round3-2026-12-03-task.md, finding M2 (founder question 1,
-- default taken): a cash supplier voucher may not be larger than the cash
-- the drawer is expected to hold. Redefined from
-- supabase/schema/functions/issue_supplier_payment.sql; the only change is
-- the drawer check after the shift check. Nothing is removed.

CREATE OR REPLACE FUNCTION public.issue_supplier_payment(p_operation_id uuid, p_supplier_id uuid, p_amount numeric, p_method text, p_shift_id uuid DEFAULT NULL::uuid, p_voucher_date date DEFAULT NULL::date, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant       uuid;
  v_staff        uuid;
  v_role         text;
  v_op_key       text;
  v_existing     jsonb;

  v_balance      numeric;
  v_new_balance  numeric;
  v_voucher_num  bigint;
  v_voucher_no   text;
  v_tx_id        uuid;
  v_drawer       numeric;
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'operation_id مطلوب لمنع تكرار سند الصرف' USING ERRCODE = '22023';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'قيمة السند يجب أن تكون أكبر من صفر' USING ERRCODE = '22023';
  END IF;

  IF p_method NOT IN ('cash', 'bank_transfer') THEN
    RAISE EXCEPTION 'طريقة دفع غير صالحة لسند الصرف' USING ERRCODE = '22023';
  END IF;

  v_tenant := public.app_current_tenant_id();
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_op_key := 'issue_supplier_payment:' || p_operation_id::text;
  SELECT result INTO v_existing FROM public.stock_operations
   WHERE operation_id = v_op_key AND tenant_id = v_tenant;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  v_staff := public.app_current_staff_id();
  v_role := public.app_current_role();

  -- SUP-15: nothing below the /suppliers route gate checked who may pay
  -- a supplier out of the drawer. Owner/admin/manager (operational
  -- authority) and accountant (the role this operation exists for).
  IF NOT public.app_has_permission('suppliers.manage') THEN
    RAISE EXCEPTION 'لا تملك صلاحية إصدار سند صرف للمورد' USING ERRCODE = '42501';
  END IF;

  IF p_shift_id IS NOT NULL THEN
    PERFORM 1 FROM public.shifts
     WHERE id = p_shift_id AND tenant_id = v_tenant AND status = 'open';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'الوردية المحددة غير مفتوحة أو غير صحيحة' USING ERRCODE = '22023';
    END IF;
  END IF;

  -- seen-live-audit-round3-2026-12-03-task.md M2: cash comes out of the
  -- drawer, so it cannot be more than the drawer is expected to hold. The
  -- shift row is locked so two vouchers at once cannot both pass the check.
  IF p_method = 'cash' AND p_shift_id IS NOT NULL THEN
    PERFORM 1 FROM public.shifts WHERE id = p_shift_id AND tenant_id = v_tenant FOR UPDATE;
    SELECT total INTO v_drawer FROM public.get_shift_cash_balance(p_shift_id);
    v_drawer := COALESCE(v_drawer, 0);
    IF p_amount > v_drawer THEN
      RAISE EXCEPTION 'الدرج فيه %، اختر حوالة أو قلّل المبلغ', trim_scale(v_drawer)
        USING ERRCODE = 'P0001', DETAIL = 'drawer_insufficient:' || trim_scale(v_drawer)::text;
    END IF;
  END IF;

  SELECT balance INTO v_balance FROM public.suppliers
   WHERE id = p_supplier_id AND tenant_id = v_tenant
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_new_balance := round(COALESCE(v_balance, 0) - p_amount, 2);

  v_voucher_num := public.allocate_tenant_voucher_number(v_tenant);
  v_voucher_no := 'PV-' || lpad(v_voucher_num::text, 6, '0');

  UPDATE public.suppliers SET balance = v_new_balance, updated_at = now()
   WHERE id = p_supplier_id;

  v_tx_id := gen_random_uuid();
  INSERT INTO public.supplier_transactions (
    id, tenant_id, supplier_id, type, credit, debit, running_balance,
    reference_number, date, notes, created_by
  ) VALUES (
    v_tx_id, v_tenant, p_supplier_id, 'payment', 0, p_amount, v_new_balance,
    v_voucher_no, COALESCE(p_voucher_date::timestamptz, now()), p_notes, v_staff
  );

  -- CASH-18: the cash-drawer leg used to be a third, separate,
  -- best-effort write (its own try/catch that only logged to the
  -- console) made AFTER the ledger write -- now part of the same
  -- transaction as the debit itself, so a cash voucher can never exist
  -- without its shift_entries payout row, or vice versa.
  IF p_method = 'cash' AND p_shift_id IS NOT NULL THEN
    INSERT INTO public.shift_entries (tenant_id, shift_id, entry_type, amount, reason, created_by)
    VALUES (v_tenant, p_shift_id, 'payout', p_amount,
            'سند صرف رقم ' || v_voucher_no || ' للمورد', v_staff);
  END IF;

  INSERT INTO public.stock_operations (operation_id, tenant_id, kind, result)
  VALUES (v_op_key, v_tenant, 'issue_supplier_payment', jsonb_build_object(
    'transaction_id', v_tx_id, 'voucher_number', v_voucher_no, 'new_balance', v_new_balance
  ));

  RETURN jsonb_build_object(
    'transaction_id', v_tx_id, 'voucher_number', v_voucher_no, 'new_balance', v_new_balance,
    'replayed', false
  );
END $function$;
