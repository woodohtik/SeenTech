/**
 * seen-demo-shop-task.md, phase 1: the SQL that fills «سين للخياطة (ديمو)».
 *
 * One transaction (a DO block): it checks the shop again (is_test, men's
 * tailoring) and raises before writing anything if not. The data is written
 * by the system's own functions, as the person who would do it in the shop
 * (the owner sets up, the cashier takes the money on their shift, the
 * manager moves the stages, the branch manager works their branch), so the
 * invoices, shifts, stock and commissions come out as they do for real.
 * What a function always stamps "now" (a shift of yesterday, a ready date
 * five days ago) is moved back afterwards, and only that.
 *
 * Never: an account, a password, a PIN (no pin_hash anywhere here), a user,
 * a staff row created or deleted, a setting. --reset deletes the shop's own
 * data tables only, then fills them again; ids are fixed per shop, and the
 * numbering counters go with the data, so a reset gives the same shop.
 */

export const DEMO_ROLES = ['manager', 'branch_manager', 'cashier', 'accountant', 'warehouse_manager', 'tailor'] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

/** Demo phones (Q4): staff from 0500000101 in DEMO_ROLES order; customers from 0500000001. */
export const STAFF_PHONE = (i: number) => `05000001${String(i + 1).padStart(2, '0')}`;
export const CUSTOMER_PHONE = (i: number) => `05000000${String(i + 1).padStart(2, '0')}`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function assertTenantId(id: string): string {
  if (!UUID.test(id)) throw new Error('--tenant must be the shop\'s id (a uuid)');
  return id.toLowerCase();
}

/** The shop as it is, read only: what the script needs before it writes anything. */
export function precheckSql(tenantId: string): string {
  const t = assertTenantId(tenantId);
  return `select jsonb_build_object(
  'found', t.id is not null,
  'is_test', coalesce(t.is_test, false),
  'vertical', t.vertical,
  'owner_uid', t.owner_uid,
  'owner_staff', (select count(*) from public.staff s where s.tenant_id = t.id and s.role = 'owner' and s.uid = t.owner_uid and s.status = 'active'),
  'tax_on', coalesce(t.is_tax_enabled, false),
  'has_vat', coalesce(nullif(btrim(t.vat_number), ''), '') <> '',
  'plan', t.plan_id,
  'max_staff', (select p.max_staff from public.plans p where p.id = t.plan_id),
  'branches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'main', coalesce(b.is_main, false)) order by b.created_at), '[]'::jsonb) from public.branches b where b.tenant_id = t.id),
  'staff', (select coalesce(jsonb_agg(jsonb_build_object('role', s.role, 'has_account', s.uid is not null, 'has_pin', s.pin_hash is not null,
              'branch_id', s.branch_id, 'active', s.status = 'active') order by s.created_at), '[]'::jsonb)
              from public.staff s where s.tenant_id = t.id and s.role <> 'owner'),
  'any_pin', exists (select 1 from public.staff s where s.tenant_id = t.id and s.pin_hash is not null),
  'customers', (select count(*) from public.customers c where c.tenant_id = t.id),
  'orders', (select count(*) from public.orders o where o.tenant_id = t.id)
) as shop
from (select 1) one left join public.tenants t on t.id = '${t}'::uuid;`;
}

export interface Precheck {
  found: boolean; is_test: boolean; vertical: string | null; owner_uid: string | null; owner_staff: number;
  tax_on: boolean; has_vat: boolean; plan: string | null; max_staff: number | null;
  branches: Array<{ id: string; main: boolean }>;
  staff: Array<{ role: string; has_account: boolean; has_pin: boolean; branch_id: string | null; active: boolean }>;
  any_pin: boolean; customers: number; orders: number;
}

/** Why the script will not write, in the founder's words; empty = it may. */
export function refusals(p: Precheck, { reset }: { reset: boolean }): string[] {
  if (!p.found) return ['ما لقيت محل بهذا الرقم.'];
  if (!p.is_test) return ['المحل مو «تجربة» (is_test): السكربت ما يكتب فيه شي. علّمه «تجربة» من لوحة السوبر أدمن أول.'];
  const out: string[] = [];
  if (p.vertical !== 'mens_tailoring') out.push(`نشاط المحل «${p.vertical ?? '-'}»: الديمو للخياطة الرجالية بس (ق1).`);
  if (!p.owner_uid || p.owner_staff < 1) out.push('ما لقيت المالك كموظف نشط في المحل.');
  if (!p.branches.length) out.push('المحل ما فيه فرع.');
  if (!p.tax_on || !p.has_vat) out.push('الضريبة مو مفعّلة برقم ضريبي (ق2): فعّلها من الإعدادات برقم تجريبي.');
  if (p.any_pin) out.push('فيه موظف عنده PIN: الديمو بدون PIN أبداً (ق4). شيله من «طاقم الموظفين».');
  if (!reset && (p.customers > 0 || p.orders > 0)) out.push(`المحل فيه بيانات (${p.customers} عميل، ${p.orders} طلب): شغّله بـ --reset.`);
  return out;
}

/**
 * What is missing for the seven roles to be tried (Q4), not a refusal: until
 * the six are added the owner does their part, and a --reset afterwards gives
 * each their own.
 */
export function notes(p: Precheck): string[] {
  if (!p.found || !p.is_test) return [];
  const out: string[] = [];
  for (const role of DEMO_ROLES) {
    const s = p.staff.find((x) => x.role === role && x.active);
    if (!s) out.push(`ما فيه موظف بوظيفة ${role} بعد: المالك يسوي شغله الحين. أضفه من «طاقم الموظفين ← إضافة موظف» بإيميل وكلمة مرور، بدون PIN، ثم --reset.`);
    else if (!s.has_account) out.push(`موظف ${role} ما له حساب دخول: المالك يسوي شغله.`);
  }
  if (p.branches.length < 2) out.push('المحل فيه فرع واحد: أضف فرع ثاني لمدير الفرع (عشان «فروع ثانية» تتجرّب).');
  const bm = p.staff.find((x) => x.role === 'branch_manager' && x.active);
  const cashier = p.staff.find((x) => x.role === 'cashier' && x.active);
  if (bm && cashier && (!bm.branch_id || bm.branch_id === cashier.branch_id)) {
    out.push('مدير الفرع على نفس فرع الكاشير: خلّه على الفرع الثاني (عشان «فروع ثانية» تتجرّب).');
  }
  if (p.max_staff !== null && p.max_staff < DEMO_ROLES.length + 1) {
    out.push(`باقة المحل تسمح بـ ${p.max_staff} موظفين نشطين بس (مع المالك): السبعة ما يدخلون كلهم.`);
  }
  return out;
}

/** The fixed id of a demo row: the same after every reset. */
const id = (key: string) => `md5(v_t::text || ':demo:' || ${key})::uuid`;

/** Act as this person: their token's claims, the role a signed-in user has. */
const as = (uid: string) => `
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ${uid}, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', ${uid}::text, true);
  SET LOCAL ROLE authenticated;`;

/**
 * The shop's own data, in the order it is deleted (children first). Never:
 * tenants, users, staff, branches, roles, the settings and templates, the
 * subscription, ZATCA, the logs.
 */
export const RESET_TABLES = [
  'marketplace_orders', 'order_alterations', 'order_deliveries', 'order_people', 'order_history', 'shift_entries', 'payments',
  'tax_invoices', 'tax_document_archive', 'sales_return_items', 'sales_returns', 'quote_lines', 'quotes',
  'order_items', 'orders', 'fabric_shortages', 'appointments', 'customer_measurement_changes', 'customers',
  'shifts', 'adjustment_items', 'inventory_adjustments', 'inventory_reconciliations',
  'purchase_return_items', 'purchase_returns', 'purchase_order_items', 'purchase_orders',
  'supplier_transactions', 'supplier_order_items', 'supplier_orders', 'suppliers', 'stock_transfer_items', 'stock_transfers',
  'stock_ledger', 'stock_rolls', 'branch_inventory', 'garment_components', 'garment_fabric_defaults',
  'item_uom_conversions', 'listings', 'inventory_variants', 'inventory_items', 'offers', 'notifications', 'stock_operations',
  'document_counters', 'tenant_order_counters', 'tenant_voucher_counters', 'offline_number_blocks',
] as const;

/** Tables that say whose a row is otherwise: through their order, or the shop's id kept as text. */
const OWNED_THROUGH: Partial<Record<(typeof RESET_TABLES)[number], string>> = {
  supplier_order_items: 'supplier_order_id IN (SELECT id FROM public.supplier_orders WHERE tenant_id = v_t)',
  adjustment_items: 'tenant_id = v_t::text',
  inventory_adjustments: 'tenant_id = v_t::text',
  item_uom_conversions: 'tenant_id = v_t::text',
};

function resetSql(): string {
  return `
  -- --reset: the shop's data only, children first. Triggers set aside for this
  -- transaction only (an invoice or a paid order refuses a delete by design).
  -- A table this database lacks is skipped (CI's is built from the migrations only).
  RESET ROLE;
  SET LOCAL session_replication_role = replica;
${RESET_TABLES.map((t) => `  IF to_regclass('public.${t}') IS NOT NULL THEN EXECUTE 'DELETE FROM public.${t} WHERE ${(OWNED_THROUGH[t] ?? 'tenant_id = v_t').replace(/v_t/g, '$1')}' USING v_t; END IF;`).join('\n')}
  SET LOCAL session_replication_role = origin;`;
}

/** The customers: 20, 10 with full measurements, 5 with preferences, 1 with a measurement that does not look right. */
const CUSTOMER_NAMES = [
  'سعد الديمو', 'فهد التجريبي', 'خالد المثال', 'ناصر الديمو', 'عبدالله التجربة', 'تركي الديمو', 'ماجد المثال', 'سلطان التجريبي',
  'بندر الديمو', 'فيصل المثال', 'راشد التجربة', 'نايف الديمو', 'مشعل المثال', 'يزيد التجريبي', 'عمر الديمو', 'زياد المثال',
  'حمد التجربة', 'سامي الديمو', 'وليد المثال', 'هشام التجريبي',
];

export function seedSql(tenantId: string, { reset }: { reset: boolean }): string {
  const t = assertTenantId(tenantId);
  const customers = CUSTOMER_NAMES.map((n, i) => `('${n}', '${CUSTOMER_PHONE(i)}')`).join(', ');
  return `DO $demo$
DECLARE
  v_t uuid := '${t}'::uuid;
  v_shop record;
  u_owner uuid; u_mgr uuid; u_bm uuid; u_cash uuid; u_acc uuid; u_wh uuid; u_tail uuid;
  s_tail uuid; s_cash uuid; b_main uuid; b_two uuid;
  f_white uuid; f_grey uuid; f_navy uuid; v_supplier uuid; v_po jsonb; v_res jsonb;
  v_shift_y uuid; v_shift_t uuid; v_expected numeric; v_order uuid; v_rem numeric;
  c uuid[] := '{}'; i int; n int; v_stage text; v_due timestamptz; v_paid numeric; v_who uuid; v_line jsonb;
  v_today date := (now() AT TIME ZONE 'Asia/Riyadh')::date;
BEGIN
  -- The shop again, inside the transaction: nothing is written if it is not a test shop.
  SELECT id, is_test, vertical, owner_uid INTO v_shop FROM public.tenants WHERE id = v_t FOR UPDATE;
  IF v_shop.id IS NULL OR v_shop.is_test IS NOT TRUE THEN
    RAISE EXCEPTION 'demo: not a test shop -- nothing written' USING ERRCODE = '42501';
  END IF;
  IF v_shop.vertical IS DISTINCT FROM 'mens_tailoring' THEN
    RAISE EXCEPTION 'demo: men''s tailoring only -- nothing written' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.staff WHERE tenant_id = v_t AND pin_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'demo: a staff member has a PIN (Q4: none) -- nothing written' USING ERRCODE = '22023';
  END IF;
  u_owner := v_shop.owner_uid;
  SELECT uid INTO u_mgr  FROM public.staff WHERE tenant_id = v_t AND role = 'manager' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid, branch_id INTO u_bm, b_two FROM public.staff WHERE tenant_id = v_t AND role = 'branch_manager' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid, id, branch_id INTO u_cash, s_cash, b_main FROM public.staff WHERE tenant_id = v_t AND role = 'cashier' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid INTO u_acc  FROM public.staff WHERE tenant_id = v_t AND role = 'accountant' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid INTO u_wh   FROM public.staff WHERE tenant_id = v_t AND role = 'warehouse_manager' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid, id INTO u_tail, s_tail FROM public.staff WHERE tenant_id = v_t AND role = 'tailor' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  -- Before the founder adds the six (Q4) the owner does their part, at the main
  -- branch, and no tailor is assigned; a --reset once they are added gives each
  -- their own work.
  u_mgr := coalesce(u_mgr, u_owner); u_bm := coalesce(u_bm, u_owner); u_cash := coalesce(u_cash, u_owner);
  u_acc := coalesce(u_acc, u_owner); u_wh := coalesce(u_wh, u_owner);
  b_main := coalesce(b_main, (SELECT id FROM public.branches WHERE tenant_id = v_t ORDER BY is_main DESC, created_at LIMIT 1));
  IF u_owner IS NULL OR b_main IS NULL THEN
    RAISE EXCEPTION 'demo: the owner and a branch are needed -- nothing written' USING ERRCODE = '22023';
  END IF;
${reset ? resetSql() : ''}

  -- The six as the founder added them; only what is empty is filled (Q4's phones,
  -- the tailor's cutting and commission). Never a PIN, an account or a role.
  RESET ROLE;
${DEMO_ROLES.map((r, k) => `  UPDATE public.staff SET phone = '${STAFF_PHONE(k)}' WHERE tenant_id = v_t AND role = '${r}' AND status = 'active' AND coalesce(btrim(phone), '') = '';`).join('\n')}
  UPDATE public.staff SET can_cut = true WHERE id = s_tail AND can_cut IS NOT TRUE;
  UPDATE public.staff SET commission_type = 'percentage', commission_value = 10
   WHERE id = s_tail AND coalesce(commission_value, 0) = 0;

  -- The owner sets up: three cloths, a supplier, the customers.
  ${as('u_owner')}
  f_white := ${id("'fabric-white'")}; f_grey := ${id("'fabric-grey'")}; f_navy := ${id("'fabric-navy'")};
  INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit, quantity, min_threshold) VALUES
    (f_white, v_t, 'قماش ياباني أبيض (ديمو)', 'DEMO-WHITE', 'fabric', 'fabric', 'meter', 'meter', 1, 45, 0, 20),
    (f_grey,  v_t, 'قماش كوري رمادي (ديمو)',  'DEMO-GREY',  'fabric', 'fabric', 'meter', 'meter', 1, 38, 0, 20),
    (f_navy,  v_t, 'قماش شتوي كحلي (ديمو)',   'DEMO-NAVY',  'fabric', 'fabric', 'meter', 'meter', 1, 52, 0, 40);
  v_supplier := ${id("'supplier'")};
  INSERT INTO public.suppliers (id, tenant_id, name, phone) VALUES (v_supplier, v_t, 'مورد الأقمشة (ديمو)', '0500000099');

  i := 0;
  FOR v_line IN SELECT jsonb_build_object('name', x.n, 'phone', x.p) FROM (VALUES ${customers}) AS x(n, p) LOOP
    i := i + 1;
    c := c || ${id("'customer-' || i")};
    INSERT INTO public.customers (id, tenant_id, name, phone) VALUES (c[i], v_t, v_line->>'name', v_line->>'phone');
  END LOOP;
  -- Full measurements for 1-10; preferences for 1-5 (with them, through the same function).
  FOR i IN 1..10 LOOP
    PERFORM public.save_customer_measurements(c[i], jsonb_build_object(
      'length', 140 + i, 'shoulder', 44 + (i % 4), 'sleeve', 58 + (i % 5), 'chest', 100 + 2 * i, 'neck', 38 + (i % 4),
      'handWidth', 16 + (i % 3), 'midSleeveWidth', 20 + (i % 3), 'cuffLength', 6 + (i % 2), 'bottomWidth', 120 + 2 * i)
      || CASE WHEN i <= 5 THEN jsonb_build_object(
           'collarType', (ARRAY['classic','mandarin','mandarin2','classic','mandarin'])[i],
           'cuffType', (ARRAY['square','round','angled','round','square'])[i],
           'pocketType', (ARRAY['hidden','visible','hidden','none','visible'])[i],
           'chestStyle', (ARRAY['plain','pleated','plain','plain','pleated'])[i],
           'cuttingType', (ARRAY['saudi','kuwaiti','qatari','saudi','emirati'])[i]) ELSE '{}'::jsonb END);
  END LOOP;
  -- 11: a length that does not look right (445 for 144.5), saved after the warning was confirmed.
  PERFORM public.save_customer_measurements(c[11], jsonb_build_object(
    'length', 445, 'shoulder', 46, 'sleeve', 60, 'chest', 108, 'neck', 40, 'handWidth', 17, 'midSleeveWidth', 21, 'cuffLength', 7, 'bottomWidth', 126));
  -- 12: a measurements link the customer fills in himself.
  PERFORM public.issue_measurements_link(c[12]);

  -- Stock: PO-0001 received (the cloth on hand), PO-0002 waiting for its goods.
  v_po := public.create_purchase_order(${id("'po-1'")}, jsonb_build_object('supplier_id', v_supplier, 'branch_id', b_main, 'notes', 'أول توريد (ديمو)'),
    jsonb_build_array(
      jsonb_build_object('item_id', f_white, 'name', 'قماش ياباني أبيض (ديمو)', 'quantity', 120, 'unit', 'meter', 'conversion_rate', 1, 'base_quantity', 120, 'price_per_unit', 30, 'total', 3600),
      jsonb_build_object('item_id', f_grey,  'name', 'قماش كوري رمادي (ديمو)',  'quantity', 150, 'unit', 'meter', 'conversion_rate', 1, 'base_quantity', 150, 'price_per_unit', 25, 'total', 3750),
      jsonb_build_object('item_id', f_navy,  'name', 'قماش شتوي كحلي (ديمو)',   'quantity', 25,  'unit', 'meter', 'conversion_rate', 1, 'base_quantity', 25,  'price_per_unit', 35, 'total', 875)));
  PERFORM public.confirm_purchase_order((v_po->>'purchase_order_id')::uuid);
  PERFORM public.create_purchase_order(${id("'po-2'")}, jsonb_build_object('supplier_id', v_supplier, 'branch_id', b_main, 'notes', 'الكحلي ناقص (ديمو)'),
    jsonb_build_array(jsonb_build_object('item_id', f_navy, 'name', 'قماش شتوي كحلي (ديمو)', 'quantity', 60, 'unit', 'meter', 'conversion_rate', 1, 'base_quantity', 60, 'price_per_unit', 35, 'total', 2100)));

  -- The keeper's count: the grey cloth counted 2 metres short.
  ${as('u_wh')}
  PERFORM public.approve_stock_take(${id("'stocktake-1'")}, b_main, 'Physical Count', 'جرد الأسبوع (ديمو)',
    jsonb_build_array(jsonb_build_object('item_id', f_grey, 'physical_qty', 148, 'unit_cost', 25, 'reason', 'فرق جرد')), 'Approved');

  -- Yesterday's shift (the cashier): three orders delivered and paid, closed 5 riyals short.
  ${as('u_cash')}
  v_shift_y := (public.open_shift(${id("'shift-yesterday'")}, 500, b_main)->>'shift_id')::uuid;
  FOR i IN 1..3 LOOP
    v_order := ${id("'order-delivered-' || i")};
    PERFORM public.create_tailoring_order(v_order, jsonb_build_object(
      'customer_id', c[i], 'delivery_date', (now() - interval '1 day')::text, 'assigned_tailor_id', s_tail,
      'status', 'measurements_taken', 'status_key', 'measurements_taken', 'payment_method', 'cash', 'paid_amount', 100,
      'history_note', 'طلب ديمو', 'deposit_note', 'عربون'),
      jsonb_build_array(jsonb_build_object('garment_type', 'ثوب', 'fabric', 'قماش ياباني أبيض (ديمو)', 'fabric_id', f_white,
        'quantity', 2, 'price', 180, 'consumed_meters', 7)));
    ${as('u_mgr')}
    PERFORM public.update_order_status(v_order, 'ready', 'ready', NULL, ${id("'ready-delivered-' || i")}, NULL);
    ${as('u_cash')}
    SELECT remaining_amount INTO v_rem FROM public.orders WHERE id = v_order;
    PERFORM public.record_order_payment(${id("'pay-delivered-' || i")}, v_order, v_rem, (ARRAY['cash','network','cash']::payment_method[])[i], v_shift_y,
      'الباقي عند التسليم', 'delivered', 'delivered');
  END LOOP;
  SELECT total INTO v_expected FROM public.get_shift_cash_balance(v_shift_y);
  PERFORM public.close_shift(${id("'shift-yesterday-close'")}, v_shift_y, v_expected - 5, 'فرق بسيط في الدرج (ديمو)');

  -- Today's shift, open.
  v_shift_t := (public.open_shift(${id("'shift-today'")}, 300, b_main)->>'shift_id')::uuid;

  -- 3 pieces with their own preferences (before the offer).
  v_order := ${id("'order-three-pieces'")};
  PERFORM public.create_tailoring_order(v_order, jsonb_build_object(
    'customer_id', c[4], 'delivery_date', (now() + interval '6 days')::text, 'assigned_tailor_id', s_tail,
    'status', 'measurements_taken', 'status_key', 'measurements_taken', 'payment_method', 'cash', 'paid_amount', 200,
    'history_note', 'طلب ديمو: 3 قطع', 'deposit_note', 'عربون'),
    jsonb_build_array(
      jsonb_build_object('garment_type', 'ثوب', 'fabric', 'قماش ياباني أبيض (ديمو)', 'fabric_id', f_white, 'quantity', 1, 'price', 180, 'consumed_meters', 3.5,
        'collar_type', 'classic', 'cuff_type', 'square', 'pocket_type', 'hidden'),
      jsonb_build_object('garment_type', 'ثوب', 'fabric', 'قماش كوري رمادي (ديمو)', 'fabric_id', f_grey, 'quantity', 1, 'price', 160, 'consumed_meters', 3.5,
        'collar_type', 'mandarin', 'cuff_type', 'round', 'pocket_type', 'visible'),
      jsonb_build_object('garment_type', 'ثوب', 'fabric', 'قماش شتوي كحلي (ديمو)', 'fabric_id', f_navy, 'quantity', 1, 'price', 220, 'consumed_meters', 3.5,
        'collar_type', 'mandarin2', 'cuff_type', 'angled', 'pocket_type', 'none')));

  -- The offer, set by the owner, and an order that takes it.
  ${as('u_owner')}
  INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on, is_active)
  VALUES (${id("'offer'")}, v_t, 'فصّل ثوبين والثالث مجاني', 'buy_x_get_y',
          '{"buyQty": 2, "getQty": 1, "getPercent": 100, "scope": {"kind": "tailoring"}}'::jsonb, v_today - 7, true);
  ${as('u_cash')}
  PERFORM public.create_tailoring_order(${id("'order-offer'")}, jsonb_build_object(
    'customer_id', c[5], 'delivery_date', (now() + interval '8 days')::text, 'assigned_tailor_id', s_tail,
    'status', 'measurements_taken', 'status_key', 'measurements_taken', 'payment_method', 'network', 'paid_amount', 150,
    'history_note', 'طلب ديمو: العرض', 'deposit_note', 'عربون'),
    jsonb_build_array(jsonb_build_object('garment_type', 'ثوب', 'fabric', 'قماش ياباني أبيض (ديمو)', 'fabric_id', f_white,
      'quantity', 3, 'price', 180, 'consumed_meters', 10.5)));

  -- The other 25 of the 30: at the main branch (the cashier), the last 4 at the second (its manager);
  -- stage, days to delivery (negative = late), deposit (0 = at delivery, -1 = paid in full).
  FOR i IN 1..25 LOOP
    v_stage := (ARRAY['measurements_taken','measurements_taken','measurements_taken','measurements_taken','cutting','cutting','cutting',
                      'sewing','sewing','sewing','sewing','embroidery','embroidery','embroidery','ironing_packaging','ironing_packaging',
                      'ready','ready','ready','ready','cancelled','cutting','sewing','embroidery','measurements_taken'])[i];
    n := (ARRAY[5,7,9,10, -3,4,6, -2,5,8,3, 4,6,2, 2,3, 0,1,-1,-2, 9, -4,6,7,12])[i];
    v_paid := (ARRAY[100,0,-1,150, 100,0,-1, 100,0,200,100, 0,-1,100, 100,0, 100,150,0,100, 0, 0,0,0,0])[i];
    v_who := CASE WHEN i >= 22 THEN u_bm ELSE u_cash END;
    v_order := ${id("'order-' || i")};
    ${as('v_who')}
    v_res := public.create_tailoring_order(v_order, jsonb_build_object(
      'customer_id', c[CASE WHEN i = 7 THEN 11 ELSE 6 + (i % 14) END],
      'delivery_date', (now() + make_interval(days => n))::text,
      'assigned_tailor_id', CASE WHEN v_stage = 'measurements_taken' AND i % 2 = 0 THEN NULL ELSE s_tail END,
      'status', 'measurements_taken', 'status_key', 'measurements_taken',
      'payment_method', CASE WHEN i % 3 = 0 THEN 'network' ELSE 'cash' END,
      'paid_amount', GREATEST(v_paid, 0), 'is_urgent', i IN (5, 8),
      'history_note', 'طلب ديمو', 'deposit_note', 'عربون'),
      jsonb_build_array(jsonb_build_object('garment_type', 'ثوب',
        'fabric', (ARRAY['قماش ياباني أبيض (ديمو)','قماش كوري رمادي (ديمو)'])[1 + i % 2],
        'fabric_id', CASE WHEN i % 2 = 0 THEN f_white ELSE f_grey END,
        'quantity', 1 + (i % 2), 'price', 180, 'consumed_meters', 3.5 * (1 + (i % 2)))));
    IF v_paid < 0 AND v_who = u_cash THEN
      SELECT remaining_amount INTO v_rem FROM public.orders WHERE id = v_order;
      PERFORM public.record_order_payment(${id("'pay-full-' || i")}, v_order, v_rem, 'network', v_shift_t, 'مدفوع كامل', NULL, NULL);
    END IF;
    IF v_stage = 'cancelled' THEN
      ${as('u_mgr')}
      PERFORM public.cancel_order(${id("'cancel-' || i")}, v_order, 'العميل غيّر رأيه (ديمو)', 'cash');
    ELSIF v_stage <> 'measurements_taken' THEN
      ${as('CASE WHEN i >= 22 THEN u_bm ELSE u_mgr END')}
      PERFORM public.update_order_status(v_order, v_stage, v_stage, NULL, ${id("'stage-' || i")}, NULL);
    END IF;
  END LOOP;

  -- What the functions stamp "now", moved back: yesterday's shift and what was paid in it,
  -- the delivered orders' days, two ready orders waiting for more than 3 days.
  RESET ROLE;
  SET LOCAL session_replication_role = replica;
  UPDATE public.shifts SET start_time = now() - interval '1 day' - interval '8 hours', end_time = now() - interval '1 day',
         created_at = now() - interval '1 day' - interval '8 hours' WHERE id = v_shift_y;
  UPDATE public.payments SET received_at = now() - interval '1 day' - interval '2 hours' WHERE shift_id = v_shift_y;
  UPDATE public.shift_entries SET occurred_at = now() - interval '1 day' - interval '2 hours', created_at = now() - interval '1 day' - interval '2 hours' WHERE shift_id = v_shift_y;
  FOR i IN 1..3 LOOP
    UPDATE public.orders SET order_date = now() - make_interval(days => 6 + i), created_at = now() - make_interval(days => 6 + i)
     WHERE id = ${id("'order-delivered-' || i")};
  END LOOP;
  UPDATE public.order_history SET updated_at = now() - interval '5 days'
   WHERE status = 'ready' AND order_id IN (${id("'order-17'")}, ${id("'order-18'")});
  UPDATE public.orders SET order_date = now() - make_interval(days => 2 + (abs(hashtext(id::text)) % 12))
   WHERE tenant_id = v_t AND id NOT IN (${id("'order-delivered-1'")}, ${id("'order-delivered-2'")}, ${id("'order-delivered-3'")});
  -- The customers came weeks ago, so the link every new customer gets (7 days) has
  -- run out -- except the one just sent to customer 12.
  UPDATE public.customers SET created_at = now() - make_interval(days => 10 + (abs(hashtext(id::text)) % 50))
   WHERE tenant_id = v_t;
  UPDATE public.customers SET measurements_token_expires_at = created_at + interval '7 days'
   WHERE tenant_id = v_t AND id <> c[12];
  SET LOCAL session_replication_role = origin;
END $demo$;`;
}

/** What the founder reads after a run. */
export function summarySql(tenantId: string): string {
  const t = assertTenantId(tenantId);
  return `select jsonb_build_object(
  'customers', (select count(*) from public.customers where tenant_id = '${t}'),
  'with_measurements', (select count(*) from public.customers where tenant_id = '${t}' and coalesce(measurements ? 'length', false)),
  'orders', (select count(*) from public.orders where tenant_id = '${t}'),
  'by_stage', (select jsonb_object_agg(s, n) from (select coalesce(status_key, status::text) s, count(*) n from public.orders where tenant_id = '${t}' group by 1) x),
  'late', (select count(*) from public.orders where tenant_id = '${t}' and delivery_date < now() and status not in ('ready', 'delivered', 'cancelled')),
  'invoices', (select count(*) from public.tax_invoices where tenant_id = '${t}'),
  'shifts', (select jsonb_agg(jsonb_build_object('status', status, 'difference', discrepancy) order by start_time) from public.shifts where tenant_id = '${t}'),
  'purchase_orders', (select jsonb_agg(jsonb_build_object('number', po_number, 'status', status) order by po_number) from public.purchase_orders where tenant_id = '${t}'),
  'low_stock', (select count(*) from public.inventory_items where tenant_id = '${t}' and not coalesce(is_service, false) and quantity < min_threshold),
  'staff_with_pin', (select count(*) from public.staff where tenant_id = '${t}' and pin_hash is not null)
) as demo;`;
}
