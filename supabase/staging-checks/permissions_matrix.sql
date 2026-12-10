-- seen-permissions-fix-task.md Phase 0: the permissions matrix, measured on
-- the server (the database the app calls), not through the UI.
--   npx supabase db query --linked --file supabase/staging-checks/permissions_matrix.sql
-- (scripts/permissions/verify-matrix.ts runs it and writes the markdown.)
--
-- Everything happens inside one transaction that ends in RAISE EXCEPTION, so
-- nothing stays: a throwaway shop, one employee per role (the eight roles), a
-- custom role, and an employee with a personal exception. No login account
-- and no password is created (this project's rule) -- each employee is a
-- staff row whose uid is put in request.jwt.claims, the way PostgREST does.
--
-- Two modes, per the task:
--   a) the employee calls with their own identity;
--   b) the shop owner's device, the employee switched in by PIN -- the JWT is
--      the owner's, the employee is named only by the acting-staff header
--      (x-seen-acting-staff). Before Phase 2 nothing reads that header.
--
-- Each action runs in its own sub-transaction that is always rolled back,
-- so one action never changes the next one's starting point. Outcomes:
--   allow | deny (refused by a permission/RLS check) | error:<code>:<message>
-- Kind 'gate' (seen-permissions-audit-2026-12-10-task.md, phase 4): the
-- action is measured at its permission check. Getting past it is 'allow' even
-- when the business rules after it refuse (an order not ready, a quote not
-- approved); a permission refusal is 'deny'. Every fixture it needs is real,
-- so a missing row never reads as a refusal.
-- The result is raised as 'MATRIX:<json>'.
DO $matrix$
DECLARE
  T  uuid := 'a0000000-0000-4000-8000-0000000000a1';
  T2 uuid := 'a0000000-0000-4000-8000-0000000000a2';
  B  uuid := 'a0000000-0000-4000-8000-0000000000b1';
  B2 uuid := 'a0000000-0000-4000-8000-0000000000b2';
  OWNER_UID text := 'a0000000-0000-4000-8000-00000000f000';
  OWNER_STAFF uuid := 'a0000000-0000-4000-8000-00000000e000';
  C  uuid := 'a0000000-0000-4000-8000-0000000000c1';
  C2 uuid := 'a0000000-0000-4000-8000-0000000000c2';
  I  uuid := 'a0000000-0000-4000-8000-0000000000d1';
  I2 uuid := 'a0000000-0000-4000-8000-0000000000d2';
  S  uuid := 'a0000000-0000-4000-8000-0000000000e1';
  CUSTOM_ROLE uuid := 'a0000000-0000-4000-8000-0000000000f1';
  -- seen-permissions-audit-2026-12-10-task.md, phase 4: the fixtures of the new actions.
  V   uuid := 'a0000000-0000-4000-8000-0000000001d3';  -- a variant of I2
  BI2 uuid := 'a0000000-0000-4000-8000-0000000001d4';  -- I2's stock row
  IC  uuid := 'a0000000-0000-4000-8000-0000000001d5';  -- a cloth by the metre
  IR  uuid := 'a0000000-0000-4000-8000-0000000001d6';  -- a roll of 50 metres
  PO  uuid := 'a0000000-0000-4000-8000-0000000001e2';  -- a received purchase order
  PR  uuid := 'a0000000-0000-4000-8000-0000000001e3';  -- its supplier return
  PD  uuid := 'a0000000-0000-4000-8000-0000000001e4';  -- a draft purchase order
  QT  uuid := 'a0000000-0000-4000-8000-0000000001e5';  -- a quote
  INV uuid;                                           -- O2's tax invoice
  TR  uuid := 'a0000000-0000-4000-8000-0000000001e7';  -- a pending stock transfer
  ALT uuid := 'a0000000-0000-4000-8000-0000000001e8';  -- an alteration on O2
  OSHIFT uuid;                                        -- the owner's shift: another employee's
  O1 uuid;
  O2 uuid;
  ITEM2 uuid;
  v_res jsonb;
  st record;
  a record;
  q text;
  n bigint;
  v_bool boolean;
  v_json jsonb;
  outcome text;
  mode text;
  token text;
  row_a jsonb;
  row_b jsonb;
  result jsonb := '{}'::jsonb;
  has_sessions boolean := to_regclass('public.staff_acting_sessions') IS NOT NULL;
  actions jsonb := jsonb_build_array(
    -- key, kind (exec: no error = allow; rows: rows touched > 0; value: query returns true), sql
    jsonb_build_object('k','orders.create','kind','exec','q',
      $q$SELECT public.create_tailoring_order(gen_random_uuid(), jsonb_build_object('customer_id', :C, 'paid_amount', 0, 'status', 'measurements_taken', 'status_key', 'measurements_taken'), '[{"garment_type":"ثوب","quantity":1,"price":100}]'::jsonb)$q$),
    jsonb_build_object('k','orders.edit','kind','rows','q',
      $q$UPDATE public.orders SET notes = coalesce(notes, '') || ' ' WHERE id = :O1$q$),
    jsonb_build_object('k','orders.update_status','kind','exec','q',
      $q$SELECT public.update_order_status(:O1, 'cutting', 'cutting', NULL, gen_random_uuid(), NULL)$q$),
    jsonb_build_object('k','order.payment','kind','exec','q',
      $q$SELECT public.record_order_payment(gen_random_uuid(), :O1, 10, 'cash', :SHIFT, NULL, NULL, NULL)$q$),
    jsonb_build_object('k','pos.sale','kind','exec','q',
      $q$SELECT public.create_pos_sale(gen_random_uuid(), jsonb_build_object('shift_id', :SHIFT, 'customer_name', 'Walk-in', 'status', 'ready', 'payment_method', 'cash', 'paid_amount', 100, 'delivery_date', now()::text), '[{"type":"custom","price":100,"quantity":1}]'::jsonb, '{}'::jsonb)$q$),
    jsonb_build_object('k','pos.discount','kind','exec','q',
      $q$SELECT public.create_pos_sale(gen_random_uuid(), jsonb_build_object('shift_id', :SHIFT, 'customer_name', 'Walk-in', 'status', 'ready', 'payment_method', 'cash', 'paid_amount', 90, 'delivery_date', now()::text), '[{"type":"custom","price":100,"quantity":1}]'::jsonb, '{"discount_type":"percent","discount_value":10}'::jsonb)$q$),
    -- attr: the call returns the sale; its order's created_by must be the acting employee.
    jsonb_build_object('k','pos.sale_attributed_to_actor','kind','attr','q',
      $q$SELECT public.create_pos_sale(gen_random_uuid(), jsonb_build_object('shift_id', :SHIFT, 'customer_name', 'Walk-in', 'status', 'ready', 'payment_method', 'cash', 'paid_amount', 100, 'delivery_date', now()::text), '[{"type":"custom","price":100,"quantity":1}]'::jsonb, '{}'::jsonb)$q$),
    jsonb_build_object('k','action.refund','kind','exec','q',
      $q$SELECT public.process_sales_return(gen_random_uuid(), :O2, :SHIFT, jsonb_build_array(jsonb_build_object('order_item_id', :ITEM2, 'quantity', 1)))$q$),
    jsonb_build_object('k','orders.delete','kind','rows','q',
      $q$DELETE FROM public.orders WHERE id = :O1$q$),
    jsonb_build_object('k','customers.delete','kind','rows','q',
      $q$DELETE FROM public.customers WHERE id = :C2$q$),
    jsonb_build_object('k','inventory.delete','kind','rows','q',
      $q$DELETE FROM public.inventory_items WHERE id = :I2$q$),
    jsonb_build_object('k','customers.create','kind','exec','q',
      $q$INSERT INTO public.customers (tenant_id, name, phone) VALUES (:T, 'عميل مصفوفة', '0500000099')$q$),
    jsonb_build_object('k','customers.edit','kind','rows','q',
      $q$UPDATE public.customers SET name = name WHERE id = :C$q$),
    jsonb_build_object('k','inventory.create','kind','exec','q',
      $q$INSERT INTO public.inventory_items (tenant_id, name, sku, category, unit, conversion_rate) VALUES (:T, 'صنف مصفوفة', 'PM-' || left(gen_random_uuid()::text, 8), 'other', 'piece', 1)$q$),
    jsonb_build_object('k','inventory.edit','kind','rows','q',
      $q$UPDATE public.inventory_items SET name = name WHERE id = :I$q$),
    jsonb_build_object('k','inventory.reconcile','kind','exec','q',
      $q$SELECT public.approve_stock_take(gen_random_uuid(), :B, 'Physical Count', NULL, jsonb_build_array(jsonb_build_object('item_id', :I, 'physical_qty', 90)), 'Approved')$q$),
    -- A transfer as the screen writes it (transfer_ship_item is closed to the client since 20270112000001, S-45).
    jsonb_build_object('k','inventory.transfer','kind','exec','q',
      $q$INSERT INTO public.stock_transfers (tenant_id, from_branch_id, to_branch_id, status) VALUES (:T, :B, :B2, 'pending')$q$),
    jsonb_build_object('k','shifts.close','kind','exec','q',
      $q$SELECT public.close_shift(gen_random_uuid(), :SHIFT, 0, 'matrix')$q$),
    jsonb_build_object('k','read.financial_summary','kind','value','q',
      $q$SELECT (public.get_tenant_financial_summary(:T, current_date - 30, current_date)->>'revenue') IS NOT NULL$q$),
    jsonb_build_object('k','read.dashboard_money','kind','value','q',
      $q$SELECT (public.get_dashboard_stats(:T)->'filtered'->>'paid') IS NOT NULL$q$),
    jsonb_build_object('k','read.customers_page','kind','value','q',
      $q$SELECT public.get_tenant_customers_page(:T, 1, 10) IS NOT NULL$q$),
    jsonb_build_object('k','staff.create','kind','exec','q',
      $q$INSERT INTO public.staff (tenant_id, uid, name, email, role, status) VALUES (:T, gen_random_uuid()::text, 'موظف مصفوفة', 'matrix-new@example.invalid', 'cashier', 'active')$q$),
    jsonb_build_object('k','staff.permissions','kind','exec','q',
      $q$INSERT INTO public.roles (tenant_id, role_key, name, permissions) VALUES (:T, 'matrix_role_' || left(gen_random_uuid()::text, 6), 'دور مصفوفة', '{}'::jsonb)$q$),
    jsonb_build_object('k','suppliers.manage','kind','exec','q',
      $q$INSERT INTO public.suppliers (tenant_id, name) VALUES (:T, 'مورد مصفوفة')$q$),
    jsonb_build_object('k','supplier.payment','kind','exec','q',
      $q$SELECT public.issue_supplier_payment(gen_random_uuid(), :S, 10, 'cash', :SHIFT)$q$),
    jsonb_build_object('k','settings.billing','kind','exec','q',
      $q$SELECT public.create_subscription_request(:T, (SELECT id FROM public.plans WHERE is_active ORDER BY price DESC LIMIT 1), 'bank_transfer')$q$),
    jsonb_build_object('k','settings.direct_edit','kind','rows','q',
      $q$UPDATE public.tenants SET name = name WHERE id = :T$q$),
    jsonb_build_object('k','settings.direct_tax','kind','rows','q',
      $q$UPDATE public.tenants SET vat_number = '300000000000003' WHERE id = :T$q$),
    jsonb_build_object('k','customers.save_measurements','kind','exec','q',
      $q$SELECT public.save_customer_measurements(:C, '{"length": 150}'::jsonb)$q$),
    jsonb_build_object('k','isolation.other_shop_customer_edit','kind','rows','q',
      $q$UPDATE public.customers SET name = name WHERE tenant_id = :T2$q$),
    -- ---- seen-permissions-audit-2026-12-10-task.md, phase 4 ----
    -- Direct writes (phase 1, decisions Q1 and Q2).
    jsonb_build_object('k','payments.insert_direct','kind','exec','q',
      $q$INSERT INTO public.payments (tenant_id, order_id, amount, method) VALUES (:T, :O1, 10, 'cash')$q$),
    jsonb_build_object('k','variants.insert','kind','exec','q',
      $q$INSERT INTO public.inventory_variants (tenant_id, item_id, sku, name) VALUES (:T, :I2, 'PMV-' || left(gen_random_uuid()::text, 8), 'متغير')$q$),
    jsonb_build_object('k','variants.update_price','kind','rows','q',
      $q$UPDATE public.inventory_variants SET price_override = 1 WHERE id = :V$q$),
    jsonb_build_object('k','variants.delete','kind','rows','q',
      $q$DELETE FROM public.inventory_variants WHERE id = :V$q$),
    jsonb_build_object('k','purchase_returns.insert','kind','exec','q',
      $q$INSERT INTO public.purchase_returns (tenant_id, purchase_order_id, supplier_id, branch_id, return_number, total_amount) VALUES (:T, :PO, :S, :B, 'RET-PM-' || left(gen_random_uuid()::text, 6), 10)$q$),
    jsonb_build_object('k','purchase_return_items.insert','kind','exec','q',
      $q$INSERT INTO public.purchase_return_items (tenant_id, purchase_return_id, item_id, name, quantity, unit, conversion_rate, base_quantity, price_per_unit, total) VALUES (:T, :PR, :I2, 'قطعة', 1, 'piece', 1, 1, 10, 10)$q$),
    jsonb_build_object('k','stock_ledger.insert','kind','exec','q',
      $q$INSERT INTO public.stock_ledger (tenant_id, branch_id, item_id, type, previous_quantity, new_quantity, change, reference_type) VALUES (:T, :B, :I2, 'adjustment', 5, 6, 1, 'matrix')$q$),
    jsonb_build_object('k','inventory_reconciliations.insert','kind','exec','q',
      $q$INSERT INTO public.inventory_reconciliations (tenant_id, branch_id, item_id, item_name, previous_quantity, actual_quantity, difference, reason) VALUES (:T, :B, :I2, 'قطعة', 5, 4, -1, 'matrix')$q$),
    jsonb_build_object('k','order_history.insert','kind','exec','q',
      $q$INSERT INTO public.order_history (tenant_id, order_id, status, notes) VALUES (:T, :O1, 'measurements_taken', 'matrix')$q$),
    jsonb_build_object('k','branch_inventory.delete','kind','rows','q',
      $q$DELETE FROM public.branch_inventory WHERE id = :BI2$q$),
    -- The functions added since 21 November.
    jsonb_build_object('k','cancel_order','kind','exec','q',
      $q$SELECT public.cancel_order(gen_random_uuid(), :O1, 'إلغاء المصفوفة', 'cash')$q$),
    jsonb_build_object('k','record_partial_delivery','kind','gate','q',
      $q$SELECT public.record_partial_delivery(:O1, '[]'::jsonb, 'مصفوفة', NULL)$q$),
    jsonb_build_object('k','record_delivery_receipt','kind','gate','q',
      $q$SELECT public.record_delivery_receipt(:O1, 'data:image/png;base64,AAAA', 'مصفوفة')$q$),
    jsonb_build_object('k','record_order_alteration','kind','gate','q',
      $q$SELECT public.record_order_alteration(:O2, 'تعديل المصفوفة')$q$),
    jsonb_build_object('k','finish_order_alteration','kind','gate','q',
      $q$SELECT public.finish_order_alteration(:ALT)$q$),
    jsonb_build_object('k','request_design_approval','kind','gate','q',
      $q$SELECT public.request_design_approval(:O1, '[]'::jsonb)$q$),
    jsonb_build_object('k','override_design_approval','kind','exec','q',
      $q$SELECT public.override_design_approval(:O1, 'تجاوز المصفوفة')$q$),
    jsonb_build_object('k','set_order_images','kind','gate','q',
      $q$SELECT public.set_order_images(:O1, '[]'::jsonb)$q$),
    jsonb_build_object('k','set_order_image_tags','kind','gate','q',
      $q$SELECT public.set_order_image_tags(:O1, '{}'::jsonb)$q$),
    jsonb_build_object('k','issue_measurements_link','kind','gate','q',
      $q$SELECT public.issue_measurements_link(:C)$q$),
    jsonb_build_object('k','revoke_measurements_link','kind','gate','q',
      $q$SELECT public.revoke_measurements_link(:C)$q$),
    jsonb_build_object('k','convert_quote_to_order','kind','gate','q',
      $q$SELECT public.convert_quote_to_order(:QT, gen_random_uuid(), 0, now() + interval '7 days', 'cash')$q$),
    jsonb_build_object('k','update_tailoring_order','kind','gate','q',
      $q$SELECT public.update_tailoring_order(gen_random_uuid(), :O1, '{}'::jsonb, NULL, 'تعديل المصفوفة')$q$),
    jsonb_build_object('k','issue_tax_invoice_for_order','kind','gate','q',
      $q$SELECT public.issue_tax_invoice_for_order(gen_random_uuid(), :O2)$q$),
    jsonb_build_object('k','issue_credit_note','kind','gate','q',
      $q$SELECT public.issue_credit_note(gen_random_uuid(), :INV, 1, 'إشعار المصفوفة', 'cash')$q$),
    jsonb_build_object('k','record_cash_movement','kind','exec','q',
      $q$SELECT public.record_cash_movement(gen_random_uuid(), :OSHIFT, 'deposit', 10, 'مصفوفة')$q$),
    jsonb_build_object('k','create_purchase_order','kind','exec','q',
      $q$SELECT public.create_purchase_order(gen_random_uuid(), jsonb_build_object('supplier_id', :S, 'branch_id', :B, 'po_number', 'PO-PM'), jsonb_build_array(jsonb_build_object('item_id', :I2, 'name', 'قطعة', 'quantity', 1, 'unit', 'piece', 'conversion_rate', 1, 'base_quantity', 1, 'price_per_unit', 10, 'total', 10)))$q$),
    jsonb_build_object('k','confirm_purchase_order','kind','gate','q',
      $q$SELECT public.confirm_purchase_order(:PD)$q$),
    jsonb_build_object('k','record_opening_balance','kind','gate','q',
      $q$SELECT public.record_opening_balance(:I2, :B2, 1, NULL)$q$),
    jsonb_build_object('k','convert_to_remnant','kind','gate','q',
      $q$SELECT public.convert_to_remnant(:IC, NULL, 1, 5)$q$),
    jsonb_build_object('k','add_stock_roll','kind','gate','q',
      $q$SELECT public.add_stock_roll(:IC, NULL, 10)$q$),
    jsonb_build_object('k','record_uom_conversion','kind','exec','q',
      $q$SELECT public.record_uom_conversion('pm-' || gen_random_uuid()::text, :B, :IR, 'unroll', 1, NULL)$q$),
    jsonb_build_object('k','ship_stock_transfer','kind','gate','q',
      $q$SELECT public.ship_stock_transfer(:TR)$q$),
    jsonb_build_object('k','receive_stock_transfer','kind','gate','q',
      $q$SELECT public.receive_stock_transfer(:TR, '{}'::jsonb, NULL)$q$),
    jsonb_build_object('k','reject_stock_transfer','kind','gate','q',
      $q$SELECT public.reject_stock_transfer(:TR, 'رفض المصفوفة')$q$),
    jsonb_build_object('k','save_whatsapp_settings','kind','gate','q',
      $q$SELECT public.save_whatsapp_settings(false, NULL)$q$),
    jsonb_build_object('k','save_whatsapp_templates','kind','gate','q',
      $q$SELECT public.save_whatsapp_templates(false, '{}'::jsonb)$q$),
    jsonb_build_object('k','report_money_readings','kind','gate','q',
      $q$SELECT public.report_money_readings(current_date - 7, current_date, NULL, now())$q$),
    jsonb_build_object('k','report_open_order_readings','kind','gate','q',
      $q$SELECT public.report_open_order_readings(NULL, now(), 3)$q$),
    jsonb_build_object('k','report_attention','kind','gate','q',
      $q$SELECT public.report_attention(current_date - 7, current_date, NULL, now())$q$),
    jsonb_build_object('k','mark_setup.other_shop','kind','exec','q',
      $q$SELECT public.mark_setup(:T2)$q$)
  );
BEGIN
  -- ---------- Fixtures (as the system, triggers off) ----------
  SET LOCAL session_replication_role = replica;
  INSERT INTO public.tenants (id, name, owner_email, phone, status, owner_uid, is_test)
  -- owner_uid stays NULL: it references a real user (the owner is the 'owner' staff row below).
  VALUES (T,  'مصفوفة الصلاحيات', 'matrix-owner@example.invalid', '0500000090', 'active', NULL, true),
         (T2, 'مصفوفة — محل آخر', 'matrix-other@example.invalid', '0500000091', 'active', NULL, true);
  INSERT INTO public.branches (id, tenant_id, name, location, is_main)
  VALUES (B, T, 'الرئيسي', 'الرياض', true), (B2, T, 'الثاني', 'جدة', false);
  INSERT INTO public.customers (id, tenant_id, name, phone, is_test)
  VALUES (C, T, 'عميل مصفوفة', '0500000092', true), (C2, T, 'عميل للحذف', '0500000093', true),
         (gen_random_uuid(), T2, 'عميل محل آخر', '0500000094', true);
  INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit)
  VALUES (I,  T, 'صنف مصفوفة', 'PM-I1', 'other', 'other', 'piece', 'piece', 1, 10),
         (I2, T, 'صنف للحذف', 'PM-I2', 'other', 'other', 'piece', 'piece', 1, 10);
  INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES (T, B, I, 100);
  INSERT INTO public.suppliers (id, tenant_id, name) VALUES (S, T, 'مورد مصفوفة');
  -- seen-permissions-audit-2026-12-10-task.md, phase 4.
  -- IC tracks its rolls (add_stock_roll takes only such a cloth).
  INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit, track_rolls)
  VALUES (IC, T, 'قماش بالمتر', 'PM-IC', 'fabric', 'fabric', 'meter', 'meter', 1, 20, true),
         (IR, T, 'قماش رول', 'PM-IR', 'fabric', 'fabric', 'roll', 'meter', 50, 20, false);
  INSERT INTO public.inventory_variants (id, tenant_id, item_id, sku, name) VALUES (V, T, I2, 'PM-V1', 'مقاس كبير');
  INSERT INTO public.branch_inventory (id, tenant_id, branch_id, item_id, quantity) VALUES (BI2, T, B, I2, 5);
  INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES (T, B, IC, 50), (T, B, IR, 500);
  INSERT INTO public.purchase_orders (id, tenant_id, branch_id, supplier_id, po_number, total_amount, status)
  VALUES (PO, T, B, S, 'PO-PM-1', 10, 'received'), (PD, T, B, S, 'PO-PM-2', 10, 'draft');
  INSERT INTO public.purchase_order_items (tenant_id, purchase_order_id, item_id, name, quantity, unit, conversion_rate, base_quantity, price_per_unit, total)
  VALUES (T, PD, I2, 'قطعة', 1, 'piece', 1, 1, 10, 10);
  INSERT INTO public.purchase_returns (id, tenant_id, purchase_order_id, supplier_id, branch_id, return_number, total_amount)
  VALUES (PR, T, PO, S, B, 'RET-PM-1', 10);
  INSERT INTO public.quotes (id, tenant_id, customer_id, customer_name, status) VALUES (QT, T, C, 'عميل مصفوفة', 'sent');
  INSERT INTO public.stock_transfers (id, tenant_id, from_branch_id, to_branch_id, status) VALUES (TR, T, B, B2, 'pending');
  INSERT INTO public.stock_transfer_items (tenant_id, transfer_id, item_id, item_name, requested_quantity) VALUES (T, TR, I, 'صنف مصفوفة', 1);
  -- A custom role, saved the way Staff.tsx saves it today (staff.role 'tailor', role_id the custom row).
  INSERT INTO public.roles (id, tenant_id, role_key, name, permissions)
  VALUES (CUSTOM_ROLE, T, 'senior_cashier', 'كاشير أول',
          '{"orders.view":true,"orders.create":true,"orders.update_status":true,"payments.collect":true,"action.discount":true,"action.refund":true,"shifts.manage":true,"customers.view":true,"customers.create":true,"customers.edit":true}'::jsonb);

  CREATE TEMP TABLE _m_staff (label text, id uuid, uid text, role text, role_id uuid, shift uuid) ON COMMIT DROP;
  GRANT SELECT ON _m_staff TO authenticated;
  INSERT INTO _m_staff VALUES
    ('owner',             OWNER_STAFF, OWNER_UID, 'owner', NULL, gen_random_uuid()),
    ('admin',             gen_random_uuid(), gen_random_uuid()::text, 'admin', NULL, gen_random_uuid()),
    ('manager',           gen_random_uuid(), gen_random_uuid()::text, 'manager', NULL, gen_random_uuid()),
    ('branch_manager',    gen_random_uuid(), gen_random_uuid()::text, 'branch_manager', NULL, gen_random_uuid()),
    ('accountant',        gen_random_uuid(), gen_random_uuid()::text, 'accountant', NULL, gen_random_uuid()),
    ('warehouse_manager', gen_random_uuid(), gen_random_uuid()::text, 'warehouse_manager', NULL, gen_random_uuid()),
    ('cashier',           gen_random_uuid(), gen_random_uuid()::text, 'cashier', NULL, gen_random_uuid()),
    ('tailor',            gen_random_uuid(), gen_random_uuid()::text, 'tailor', NULL, gen_random_uuid()),
    ('custom:senior_cashier', gen_random_uuid(), gen_random_uuid()::text, 'tailor', CUSTOM_ROLE, gen_random_uuid()),
    ('cashier+override',  gen_random_uuid(), gen_random_uuid()::text, 'cashier', NULL, gen_random_uuid());
  INSERT INTO public.staff (id, tenant_id, uid, name, email, role, role_id, branch_id, status, is_test)
  SELECT id, T, uid, 'مصفوفة ' || label, 'matrix-' || replace(replace(label, ':', '-'), '+', '-') || '@example.invalid',
         role::public.user_role, role_id, B, 'active', true
    FROM _m_staff;
  -- The personal exception: this cashier may refund, may not discount.
  INSERT INTO public.user_permission_overrides (tenant_id, staff_id, overrides)
  SELECT T, id, '{"action.refund": true, "action.discount": false}'::jsonb FROM _m_staff WHERE label = 'cashier+override';
  INSERT INTO public.shifts (id, tenant_id, branch_id, staff_id, staff_name, opening_balance, status, start_time)
  -- 1000 in each drawer: a supplier payment in cash needs cash in the drawer.
  SELECT shift, T, B, id, 'مصفوفة ' || label, 1000, 'open', now() FROM _m_staff;
  SET LOCAL session_replication_role = origin;

  -- An order to work on (O1) and a paid POS sale to refund (O2), made by the owner.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', OWNER_UID, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_res := public.create_tailoring_order(gen_random_uuid(),
    jsonb_build_object('customer_id', C, 'paid_amount', 0, 'status', 'measurements_taken', 'status_key', 'measurements_taken'),
    '[{"garment_type":"ثوب","quantity":1,"price":100}]'::jsonb);
  O1 := (v_res->'order'->>'id')::uuid;
  v_res := public.create_pos_sale(gen_random_uuid(),
    jsonb_build_object('shift_id', (SELECT shift FROM _m_staff WHERE label = 'owner'), 'customer_name', 'Walk-in', 'status', 'delivered',
                       'payment_method', 'cash', 'paid_amount', 200, 'delivery_date', now()::text),
    '[{"type":"custom","name":"قطعة","price":100,"quantity":2}]'::jsonb, '{}'::jsonb);
  O2 := (v_res->>'order_id')::uuid;
  EXECUTE 'RESET ROLE';
  SELECT id INTO ITEM2 FROM public.order_items WHERE order_id = O2 LIMIT 1;
  IF O1 IS NULL OR O2 IS NULL OR ITEM2 IS NULL THEN RAISE EXCEPTION 'SETUP FAILED: O1 % O2 % ITEM2 %', O1, O2, ITEM2; END IF;
  OSHIFT := (SELECT shift FROM _m_staff WHERE label = 'owner');
  SET LOCAL session_replication_role = replica;
  -- The sale's own tax invoice (issued with it when the shop has tax), or one made here.
  INV := (SELECT id FROM public.tax_invoices WHERE order_id = O2);
  IF INV IS NULL THEN
    INV := gen_random_uuid();
    INSERT INTO public.tax_invoices (id, tenant_id, order_id, invoice_number, subtotal, total_amount, paid_amount)
    VALUES (INV, T, O2, 'PM-INV-1', 174, 200, 200);
  END IF;
  INSERT INTO public.order_alterations (id, tenant_id, order_id, reason) VALUES (ALT, T, O2, 'تعديل مصفوفة');
  SET LOCAL session_replication_role = origin;

  -- ---------- The matrix ----------
  FOREACH mode IN ARRAY ARRAY['a', 'b'] LOOP
    FOR st IN SELECT * FROM _m_staff ORDER BY CASE label WHEN 'owner' THEN 0 ELSE 1 END, label LOOP
      IF mode = 'a' THEN
        PERFORM set_config('request.jwt.claims', json_build_object('sub', st.uid, 'role', 'authenticated')::text, true);
        PERFORM set_config('request.headers', '{}', true);
      ELSE
        -- The owner's device; the employee is named by a PIN session token.
        token := encode(gen_random_bytes(32), 'hex');
        IF has_sessions THEN
          EXECUTE 'INSERT INTO public.staff_acting_sessions (token_hash, tenant_id, auth_uid, staff_id, expires_at)
                   VALUES ($1, $2, $3, $4, now() + interval ''1 hour'')'
            USING encode(sha256(convert_to(token, 'UTF8')), 'hex'), T, OWNER_UID, st.id;
        END IF;
        PERFORM set_config('request.jwt.claims', json_build_object('sub', OWNER_UID, 'role', 'authenticated')::text, true);
        PERFORM set_config('request.headers', json_build_object('x-seen-acting-staff', token)::text, true);
      END IF;

      row_a := '{}'::jsonb;
      FOR a IN SELECT * FROM jsonb_to_recordset(actions) AS x(k text, kind text, q text) LOOP
        q := a.q;
        q := replace(q, ':OSHIFT', quote_literal(OSHIFT) || '::uuid');
        q := replace(q, ':BI2', quote_literal(BI2) || '::uuid');
        q := replace(q, ':INV', quote_literal(INV) || '::uuid');
        q := replace(q, ':ALT', quote_literal(ALT) || '::uuid');
        q := replace(q, ':TR', quote_literal(TR) || '::uuid');
        q := replace(q, ':PD', quote_literal(PD) || '::uuid');
        q := replace(q, ':PO', quote_literal(PO) || '::uuid');
        q := replace(q, ':PR', quote_literal(PR) || '::uuid');
        q := replace(q, ':IC', quote_literal(IC) || '::uuid');
        q := replace(q, ':IR', quote_literal(IR) || '::uuid');
        q := replace(q, ':QT', quote_literal(QT) || '::uuid');
        q := replace(q, ':V', quote_literal(V) || '::uuid');
        q := replace(q, ':B2', quote_literal(B2) || '::uuid');
        q := replace(q, ':SHIFT', quote_literal(st.shift) || '::uuid');
        q := replace(q, ':STAFF', quote_literal(st.id) || '::uuid');
        q := replace(q, ':ITEM2', quote_literal(ITEM2) || '::uuid');
        q := replace(q, ':O1', quote_literal(O1) || '::uuid');
        q := replace(q, ':O2', quote_literal(O2) || '::uuid');
        q := replace(q, ':C2', quote_literal(C2) || '::uuid');
        q := replace(q, ':C', quote_literal(C) || '::uuid');
        q := replace(q, ':I2', quote_literal(I2) || '::uuid');
        q := replace(q, ':I', quote_literal(I) || '::uuid');
        q := replace(q, ':S', quote_literal(S) || '::uuid');
        q := replace(q, ':T2', quote_literal(T2) || '::uuid');
        q := replace(q, ':T', quote_literal(T) || '::uuid');
        q := replace(q, ':B', quote_literal(B) || '::uuid');
        BEGIN
          EXECUTE 'SET LOCAL ROLE authenticated';
          IF a.kind IN ('exec', 'gate') THEN
            EXECUTE q;
            outcome := 'allow';
          ELSIF a.kind = 'rows' THEN
            EXECUTE q;
            GET DIAGNOSTICS n = ROW_COUNT;
            outcome := CASE WHEN n > 0 THEN 'allow' ELSE 'deny' END;
          ELSIF a.kind = 'attr' THEN
            EXECUTE q INTO v_json;
            outcome := CASE WHEN (SELECT o.created_by FROM public.orders o WHERE o.id = (v_json->>'order_id')::uuid) = st.id
                            THEN 'allow' ELSE 'deny' END;
          ELSE
            EXECUTE q INTO v_bool;
            outcome := CASE WHEN v_bool THEN 'allow' ELSE 'deny' END;
          END IF;
          RAISE EXCEPTION USING ERRCODE = 'P0099', MESSAGE = outcome;  -- undo the action
        EXCEPTION
          WHEN SQLSTATE 'P0099' THEN outcome := SQLERRM;
          WHEN insufficient_privilege THEN outcome := 'deny';
          WHEN OTHERS THEN
            outcome := CASE WHEN SQLERRM ~* '(صلاحية|forbidden|permission|غير مصرح|not allowed|row-level security)'
                              OR SQLSTATE = '42501' THEN 'deny'
                            WHEN a.kind = 'gate' THEN 'allow'
                            ELSE 'error:' || SQLSTATE || ':' || left(SQLERRM, 90) END;
        END;
        row_a := row_a || jsonb_build_object(a.k, outcome);
      END LOOP;
      result := jsonb_set(result, ARRAY[mode], coalesce(result->mode, '{}'::jsonb) || jsonb_build_object(st.label, row_a));
    END LOOP;
  END LOOP;

  RAISE EXCEPTION 'MATRIX:%', result::text;
END
$matrix$;
