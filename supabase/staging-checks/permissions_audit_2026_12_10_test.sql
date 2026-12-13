-- seen-permissions-audit-2026-12-10-task.md, phase 0 (and phase 5): the writes
-- and functions the 10 December audit found open to any employee of the shop.
--   npx supabase db query --linked --file supabase/staging-checks/permissions_audit_2026_12_10_test.sql
--
-- One transaction that always ends in RAISE EXCEPTION, so nothing stays: a
-- throwaway shop (and a second one), one employee per role that matters here,
-- and a custom role with inventory.edit and orders.edit. No login account and
-- no password: each employee is a staff row named in request.jwt.claims, the
-- way PostgREST names the caller (as in permissions_matrix.sql).
--
-- Each probe runs in its own sub-transaction that is always rolled back. What
-- each employee should get comes from the permission the task names for the
-- write (decisions Q1 to Q4), read through app_has_permission as that
-- employee, so a role's defaults live in one place (permissionsMatrix.json):
--   never   -- refused to everyone (payments: the functions only, Q1; another
--              shop's mark_setup)
--   always  -- allowed to every employee of the shop (their own mark_setup)
--   keys    -- allowed when the employee holds any one of them (Q2, Q4)
-- Outcome: allow | deny (a permission or row-level-security refusal) | error:..
-- Result: 'PASS: n checks' or 'FAIL k of n:' and one line per wrong cell.
DO $audit$
DECLARE
  T  uuid := 'a0000000-0000-4000-8000-0000000012a1';
  T2 uuid := 'a0000000-0000-4000-8000-0000000012a2';
  B  uuid := 'a0000000-0000-4000-8000-0000000012b1';
  C  uuid := 'a0000000-0000-4000-8000-0000000012c1';
  I  uuid := 'a0000000-0000-4000-8000-0000000012d1';   -- a roll of 50 metres: the unit conversion
  I2 uuid := 'a0000000-0000-4000-8000-0000000012d2';   -- a piece with a variant
  V  uuid := 'a0000000-0000-4000-8000-0000000012d3';
  BI2 uuid := 'a0000000-0000-4000-8000-0000000012d4';
  S  uuid := 'a0000000-0000-4000-8000-0000000012e1';
  PO uuid := 'a0000000-0000-4000-8000-0000000012e2';
  PR uuid := 'a0000000-0000-4000-8000-0000000012e3';
  CUSTOM_ROLE uuid := 'a0000000-0000-4000-8000-0000000012f1';
  OWNER_UID text := 'a0000000-0000-4000-8000-00000012f000';
  OWNER_STAFF uuid := 'a0000000-0000-4000-8000-00000012e000';
  O  uuid;
  v_res jsonb;
  st record;
  p record;
  q text;
  n bigint;
  outcome text;
  expected text;
  k text;
  checks int := 0;
  wrong text[] := '{}';
  probes jsonb := jsonb_build_array(
    -- key, kind (exec: no error = allow; rows: rows touched > 0), rule, sql
    jsonb_build_object('k','payments.insert','kind','exec','rule','never','q',
      $q$INSERT INTO public.payments (tenant_id, order_id, amount, method) VALUES (:T, :O, 10, 'cash')$q$),
    jsonb_build_object('k','variants.insert','kind','exec','rule','inventory.create','q',
      $q$INSERT INTO public.inventory_variants (tenant_id, item_id, sku, name) VALUES (:T, :I2, 'AU-' || left(gen_random_uuid()::text, 8), 'متغير')$q$),
    jsonb_build_object('k','variants.update_price','kind','rows','rule','inventory.edit','q',
      $q$UPDATE public.inventory_variants SET price_override = 1 WHERE id = :V$q$),
    jsonb_build_object('k','variants.delete','kind','rows','rule','inventory.delete','q',
      $q$DELETE FROM public.inventory_variants WHERE id = :V$q$),
    jsonb_build_object('k','purchase_returns.insert','kind','exec','rule','suppliers.manage','q',
      $q$INSERT INTO public.purchase_returns (tenant_id, purchase_order_id, supplier_id, branch_id, return_number, total_amount) VALUES (:T, :PO, :S, :B, 'RET-AU-' || left(gen_random_uuid()::text, 6), 10)$q$),
    jsonb_build_object('k','purchase_returns.delete','kind','rows','rule','suppliers.manage','q',
      $q$DELETE FROM public.purchase_returns WHERE id = :PR$q$),
    jsonb_build_object('k','purchase_return_items.insert','kind','exec','rule','suppliers.manage','q',
      $q$INSERT INTO public.purchase_return_items (tenant_id, purchase_return_id, item_id, name, quantity, unit, conversion_rate, base_quantity, price_per_unit, total) VALUES (:T, :PR, :I2, 'قطعة', 1, 'piece', 1, 1, 10, 10)$q$),
    jsonb_build_object('k','stock_ledger.insert','kind','exec','rule','inventory.create,inventory.edit','q',
      $q$INSERT INTO public.stock_ledger (tenant_id, branch_id, item_id, type, previous_quantity, new_quantity, change, reference_type) VALUES (:T, :B, :I2, 'adjustment', 5, 6, 1, 'audit')$q$),
    jsonb_build_object('k','inventory_reconciliations.insert','kind','exec','rule','inventory.reconcile','q',
      $q$INSERT INTO public.inventory_reconciliations (tenant_id, branch_id, item_id, item_name, previous_quantity, actual_quantity, difference, reason) VALUES (:T, :B, :I2, 'قطعة', 5, 4, -1, 'audit')$q$),
    jsonb_build_object('k','order_history.insert','kind','exec','rule','orders.update_status,orders.edit','q',
      $q$INSERT INTO public.order_history (tenant_id, order_id, status, notes) VALUES (:T, :O, 'measurements_taken', 'audit')$q$),
    jsonb_build_object('k','branch_inventory.delete','kind','rows','rule','inventory.delete','q',
      $q$DELETE FROM public.branch_inventory WHERE id = :BI2$q$),
    jsonb_build_object('k','create_purchase_order','kind','exec','rule','suppliers.manage','q',
      $q$SELECT public.create_purchase_order(gen_random_uuid(), jsonb_build_object('supplier_id', :S, 'branch_id', :B, 'po_number', 'PO-AU'), jsonb_build_array(jsonb_build_object('item_id', :I2, 'name', 'قطعة', 'quantity', 1, 'unit', 'piece', 'conversion_rate', 1, 'base_quantity', 1, 'price_per_unit', 10, 'total', 10)))$q$),
    jsonb_build_object('k','record_uom_conversion','kind','exec','rule','inventory.edit','q',
      $q$SELECT public.record_uom_conversion('au-' || gen_random_uuid()::text, :B, :I, 'unroll', 1, NULL)$q$),
    jsonb_build_object('k','override_design_approval','kind','exec','rule','orders.edit','q',
      $q$SELECT public.override_design_approval(:O, 'سبب التجاوز في الفحص')$q$),
    jsonb_build_object('k','mark_setup.own_shop','kind','exec','rule','always','q',
      $q$SELECT public.mark_setup(:T)$q$),
    jsonb_build_object('k','mark_setup.other_shop','kind','exec','rule','never','q',
      $q$SELECT public.mark_setup(:T2)$q$)
  );
BEGIN
  -- ---------- Fixtures (as the system, triggers off) ----------
  SET LOCAL session_replication_role = replica;
  INSERT INTO public.tenants (id, name, owner_email, phone, status, owner_uid, is_test)
  VALUES (T,  'فحص الصلاحيات 10 ديسمبر', 'audit-1210-owner@example.invalid', '0500000190', 'active', NULL, true),
         (T2, 'فحص الصلاحيات — محل آخر', 'audit-1210-other@example.invalid', '0500000191', 'active', NULL, true);
  INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES (B, T, 'الرئيسي', 'الرياض', true);
  INSERT INTO public.customers (id, tenant_id, name, phone, is_test) VALUES (C, T, 'عميل الفحص', '0500000192', true);
  INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit)
  VALUES (I,  T, 'ثوب رول', 'AU-I1', 'other', 'other', 'roll', 'meter', 50, 10),
         (I2, T, 'قطعة', 'AU-I2', 'other', 'other', 'piece', 'piece', 1, 10);
  INSERT INTO public.inventory_variants (id, tenant_id, item_id, sku, name) VALUES (V, T, I2, 'AU-V1', 'مقاس كبير');
  INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES (T, B, I, 500);
  INSERT INTO public.branch_inventory (id, tenant_id, branch_id, item_id, quantity) VALUES (BI2, T, B, I2, 5);
  INSERT INTO public.suppliers (id, tenant_id, name) VALUES (S, T, 'مورد الفحص');
  INSERT INTO public.purchase_orders (id, tenant_id, branch_id, supplier_id, po_number, total_amount, status)
  VALUES (PO, T, B, S, 'PO-AU-1', 10, 'received');
  INSERT INTO public.purchase_returns (id, tenant_id, purchase_order_id, supplier_id, branch_id, return_number, total_amount)
  VALUES (PR, T, PO, S, B, 'RET-AU-1', 10);
  -- A custom role, saved the way Staff.tsx saves it (staff.role 'tailor', role_id the custom row).
  INSERT INTO public.roles (id, tenant_id, role_key, name, permissions)
  VALUES (CUSTOM_ROLE, T, 'stock_keeper', 'أمين مخزن',
          '{"inventory.view":true,"inventory.edit":true,"orders.view":true,"orders.edit":true}'::jsonb);

  CREATE TEMP TABLE _a_staff (label text, id uuid, uid text, role text, role_id uuid) ON COMMIT DROP;
  GRANT SELECT ON _a_staff TO authenticated;
  INSERT INTO _a_staff VALUES
    ('owner',             OWNER_STAFF, OWNER_UID, 'owner', NULL),
    ('branch_manager',    gen_random_uuid(), gen_random_uuid()::text, 'branch_manager', NULL),
    ('warehouse_manager', gen_random_uuid(), gen_random_uuid()::text, 'warehouse_manager', NULL),
    ('accountant',        gen_random_uuid(), gen_random_uuid()::text, 'accountant', NULL),
    ('cashier',           gen_random_uuid(), gen_random_uuid()::text, 'cashier', NULL),
    ('tailor',            gen_random_uuid(), gen_random_uuid()::text, 'tailor', NULL),
    ('custom:stock_keeper', gen_random_uuid(), gen_random_uuid()::text, 'tailor', CUSTOM_ROLE);
  INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, branch_id, status, is_test)
  SELECT id, T, uid, 'فحص ' || label, 'audit-1210-' || replace(label, ':', '-') || '@example.invalid',
         role::public.user_role, role_id, B, 'active', true
    FROM _a_staff;
  SET LOCAL session_replication_role = origin;

  -- An order to work on, made by the owner.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', OWNER_UID, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.headers', '{}', true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_res := public.create_tailoring_order(gen_random_uuid(),
    jsonb_build_object('customer_id', C, 'paid_amount', 0, 'status', 'measurements_taken', 'status_key', 'measurements_taken'),
    '[{"garment_type":"ثوب","quantity":1,"price":100}]'::jsonb);
  O := (v_res->'order'->>'id')::uuid;
  EXECUTE 'RESET ROLE';
  IF O IS NULL THEN RAISE EXCEPTION 'SETUP FAILED: no order'; END IF;

  -- ---------- The probes ----------
  FOR st IN SELECT * FROM _a_staff ORDER BY CASE label WHEN 'owner' THEN 0 ELSE 1 END, label LOOP
    PERFORM set_config('request.jwt.claims', json_build_object('sub', st.uid, 'role', 'authenticated')::text, true);
    FOR p IN SELECT * FROM jsonb_to_recordset(probes) AS x(k text, kind text, rule text, q text) LOOP
      -- What this employee should get.
      IF p.rule = 'never' THEN expected := 'deny';
      ELSIF p.rule = 'always' THEN expected := 'allow';
      ELSE
        expected := 'deny';
        EXECUTE 'SET LOCAL ROLE authenticated';
        FOREACH k IN ARRAY string_to_array(p.rule, ',') LOOP
          IF coalesce(public.app_has_permission(k), false) THEN expected := 'allow'; END IF;
        END LOOP;
        EXECUTE 'RESET ROLE';
      END IF;

      q := p.q;
      q := replace(q, ':BI2', quote_literal(BI2) || '::uuid');
      q := replace(q, ':PO', quote_literal(PO) || '::uuid');
      q := replace(q, ':PR', quote_literal(PR) || '::uuid');
      q := replace(q, ':I2', quote_literal(I2) || '::uuid');
      q := replace(q, ':I', quote_literal(I) || '::uuid');
      q := replace(q, ':O', quote_literal(O) || '::uuid');
      q := replace(q, ':V', quote_literal(V) || '::uuid');
      q := replace(q, ':S', quote_literal(S) || '::uuid');
      q := replace(q, ':T2', quote_literal(T2) || '::uuid');
      q := replace(q, ':T', quote_literal(T) || '::uuid');
      q := replace(q, ':B', quote_literal(B) || '::uuid');
      BEGIN
        EXECUTE 'SET LOCAL ROLE authenticated';
        EXECUTE q;
        IF p.kind = 'rows' THEN
          GET DIAGNOSTICS n = ROW_COUNT;
          outcome := CASE WHEN n > 0 THEN 'allow' ELSE 'deny' END;
        ELSE
          outcome := 'allow';
        END IF;
        RAISE EXCEPTION USING ERRCODE = 'P0099', MESSAGE = outcome;  -- undo the probe
      EXCEPTION
        WHEN SQLSTATE 'P0099' THEN outcome := SQLERRM;
        WHEN insufficient_privilege THEN outcome := 'deny';
        WHEN OTHERS THEN
          outcome := CASE WHEN SQLERRM ~* '(صلاحية|forbidden|permission|غير مصرح|not allowed|row-level security|للمدير فقط)'
                          THEN 'deny' ELSE 'error:' || SQLSTATE || ':' || left(SQLERRM, 90) END;
      END;
      EXECUTE 'RESET ROLE';
      checks := checks + 1;
      IF outcome IS DISTINCT FROM expected THEN
        wrong := wrong || format('%s / %s: expected %s, got %s', st.label, p.k, expected, outcome);
      END IF;
    END LOOP;
  END LOOP;

  IF cardinality(wrong) > 0 THEN
    RAISE EXCEPTION 'FAIL % of %:%', cardinality(wrong), checks, E'\n' || array_to_string(wrong, E'\n');
  END IF;
  RAISE EXCEPTION 'PASS: % checks', checks;
END
$audit$;
