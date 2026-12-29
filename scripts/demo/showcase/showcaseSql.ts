/**
 * seen-showcase-shop-task.md, phase 2: the SQL that fills «سين للخياطة», the shop shown to customers.
 *
 * One transaction (a DO block). It checks the shop again -- a test shop marked «محل عرض» (is_showcase), of
 * men's tailoring -- and raises before writing anything if not. Then it plays the 90 days of plan.ts, the
 * oldest first, through the system's own functions, as the person who would do each thing (the cashier
 * at the main branch, the branch manager at «فرع النسيم», the manager moving the stages): the order
 * numbers, invoices, tills, stock and history come out as they do for real.
 *
 * Everything inside one transaction is stamped with the same now(), so after each event whatever was
 * stamped now() is moved to that event's own time (showcaseChecks.ts STAMPS), the invoice's QR with it.
 * At the end the order notes the dashboard reads the turnaround from are written, the invoice chain is
 * worked out again over the new times, and phase 3's checks run: one wrong and nothing is kept.
 *
 * Never: an account, a password, a PIN, a staff row, a setting. --reset deletes the shop's own data tables
 * only, then fills them again: the same shop, with today's dates.
 */
import { assertTenantId } from '../demoSql';
import { allPlans, loadData, type ShowcaseData } from './plan';
import { checksSql, SHOWCASE_RESET_TABLES, sweepSetupSql } from './showcaseChecks';

export { SHOWCASE_RESET_TABLES };

/** The shop as it is, read only: what the script needs before it writes anything. */
export function showcasePrecheckSql(tenantId: string): string {
  const t = assertTenantId(tenantId);
  return `select jsonb_build_object(
  'found', t.id is not null,
  'is_test', coalesce(t.is_test, false),
  'is_showcase', coalesce(t.is_showcase, false),
  'vertical', t.vertical,
  'owner_staff', (select count(*) from public.staff s where s.tenant_id = t.id and s.role = 'owner' and s.uid = t.owner_uid and s.status = 'active'),
  'tax_on', coalesce(t.is_tax_enabled, false),
  'has_vat', coalesce(nullif(btrim(t.vat_number), ''), '') <> '',
  'tax_type', (select r.tax_type from public.tenant_tax_rules(t.id) r),
  'strategy', coalesce(t.inventory_strategy::text, 'centralized'),
  'branches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'main', coalesce(b.is_main, false)) order by b.created_at), '[]'::jsonb) from public.branches b where b.tenant_id = t.id),
  'staff', (select coalesce(jsonb_agg(jsonb_build_object('role', s.role, 'has_account', s.uid is not null, 'branch_id', s.branch_id, 'active', s.status = 'active') order by s.created_at), '[]'::jsonb)
              from public.staff s where s.tenant_id = t.id and s.role <> 'owner'),
  'any_pin', exists (select 1 from public.staff s where s.tenant_id = t.id and s.pin_hash is not null),
  'customers', (select count(*) from public.customers c where c.tenant_id = t.id),
  'orders', (select count(*) from public.orders o where o.tenant_id = t.id)
) as shop
from (select 1) one left join public.tenants t on t.id = '${t}'::uuid;`;
}

export interface ShowcasePrecheck {
  found: boolean; is_test: boolean; is_showcase: boolean; vertical: string | null; owner_staff: number;
  tax_on: boolean; has_vat: boolean; tax_type: string | null; strategy: string;
  branches: Array<{ id: string; main: boolean }>;
  staff: Array<{ role: string; has_account: boolean; branch_id: string | null; active: boolean }>;
  any_pin: boolean; customers: number; orders: number;
}

/** After the seed, read only: what the founder checks, and the hero order's tracking link (the site's address before it). */
export function showcaseSummarySql(tenantId: string): string {
  const t = assertTenantId(tenantId);
  return `select jsonb_build_object(
  'customers', (select count(*) from public.customers where tenant_id = '${t}'),
  'orders', (select count(*) from public.orders where tenant_id = '${t}'),
  'active', (select jsonb_object_agg(status_key, n) from (select status_key, count(*) n from public.orders
               where tenant_id = '${t}' and status_key not in ('delivered', 'cancelled') group by status_key) s),
  'invoices', (select count(*) from public.tax_invoices where tenant_id = '${t}'),
  'hero_order', (select order_number from public.orders where tenant_id = '${t}' and order_number = 133),
  'hero_tracking_path', (select '/track/' || tracking_token from public.orders where tenant_id = '${t}' and order_number = 133)
) as showcase;`;
}

export const SHOWCASE_ROLES = ['manager', 'branch_manager', 'cashier', 'accountant', 'warehouse_manager', 'tailor'] as const;

/** Why the script will not write, in the founder's words; empty = it may. */
export function showcaseRefusals(p: ShowcasePrecheck, { reset }: { reset: boolean }): string[] {
  if (!p.found) return ['ما لقيت محل بهذا الرقم.'];
  if (!p.is_test || !p.is_showcase) {
    return ['المحل مو «محل عرض»: السكربت ما يكتب فيه شي. من السوبر أدمن علّمه «محل تجريبي» ثم «محل عرض» أول.'];
  }
  const out: string[] = [];
  if (p.vertical !== 'mens_tailoring') out.push(`نشاط المحل «${p.vertical ?? '-'}»: محل العرض للخياطة الرجالية بس.`);
  if (p.owner_staff < 1) out.push('ما لقيت المالك كموظف نشط في المحل.');
  if (!p.branches.length) out.push('المحل ما فيه فرع.');
  if (!p.tax_on || !p.has_vat) out.push('الضريبة مو مفعّلة برقم ضريبي: فعّلها من الإعدادات بالرقم الوهمي.');
  else if (p.tax_type !== 'inclusive') out.push('أسعار الملف شاملة الضريبة: خلّ ضريبة التفصيل «شامل الضريبة» من إعدادات الضريبة.');
  if (p.strategy !== 'centralized') out.push('المخزون مو «مركزي»: القماش ينشرى للفرع الرئيسي وينصرف منه للفرعين.');
  if (p.any_pin) out.push('فيه موظف عنده PIN: محل العرض بدون PIN. شيله من «طاقم الموظفين».');
  if (!reset && (p.customers > 0 || p.orders > 0)) out.push(`المحل فيه بيانات (${p.customers} عميل، ${p.orders} طلب): شغّله بـ --reset.`);
  return out;
}

/** What is missing, not a refusal: the owner does the part of whoever is not there yet. */
export function showcaseNotes(p: ShowcasePrecheck): string[] {
  if (!p.found || !p.is_showcase) return [];
  const out: string[] = [];
  for (const role of SHOWCASE_ROLES) {
    const s = p.staff.find((x) => x.role === role && x.active && x.has_account);
    if (!s) out.push(`ما فيه موظف بوظيفة ${role} بحساب دخول: المالك يسوي شغله. أضفه بدون PIN ثم --reset.`);
  }
  if (p.branches.length < 2) out.push('المحل فيه فرع واحد: طلبات «فرع النسيم» تنحسب على الفرع الرئيسي لين تضيفه.');
  return out;
}

const json = (v: unknown) => `$json$${JSON.stringify(v)}$json$::jsonb`;
/** The fixed id of a showcase row: the same after every reset. */
const id = (key: string) => `md5(v_t::text || ':showcase:' || ${key})::uuid`;

/** Act as this person: their token's claims, the role a signed-in user has. */
const as = (uid: string) => `
      RESET ROLE;
      PERFORM set_config('request.jwt.claims', json_build_object('sub', ${uid}, 'role', 'authenticated')::text, true);
      PERFORM set_config('request.jwt.claim.sub', ${uid}::text, true);
      SET LOCAL ROLE authenticated;`;

function resetSql(): string {
  return `
  RESET ROLE;
  SET LOCAL session_replication_role = replica;
${SHOWCASE_RESET_TABLES.map((t) => {
    const where = ['adjustment_items', 'inventory_adjustments', 'item_uom_conversions'].includes(t) ? 'tenant_id = $1::text'
      : t === 'supplier_order_items' ? 'supplier_order_id IN (SELECT id FROM public.supplier_orders WHERE tenant_id = $1)' : 'tenant_id = $1';
    return `  IF to_regclass('public.${t}') IS NOT NULL THEN EXECUTE 'DELETE FROM public.${t} WHERE ${where}' USING v_t; END IF;`;
  }).join('\n')}
  DELETE FROM public.zatca_invoice_chain_state WHERE tenant_id = v_t;
  SET LOCAL session_replication_role = origin;`;
}

/** What goes into the SQL from data.json: no image bytes, only their paths. */
function dataForSql(d: ShowcaseData) {
  return {
    fabrics: d.fabrics.map((f) => ({ sku: f.sku, name: f.name, image: `/assets/showcase/${f.image.replace(/^fabrics\//, '')}`, sell: f.sell, cost: f.cost, min: f.min, purchases: f.purchases, left: f.left })),
    customers: d.customers.map((c) => ({ name: c.name, phone: c.phone, m: { ...c.measurements, ...c.preferences }, note: c.note ?? null })),
    orders: Object.fromEntries(d.orders.map((o) => [String(o.n), o])),
    suppliers: d.suppliers,
    pending_po: d.pending_po,
    offer: d.offer,
  };
}

/** The hero order's pieces, one line a piece, each its own preferences (phase 2, item 7). */
export const HERO_STYLES = [
  { collar_type: 'classic', cuff_type: 'angled', pocket_type: 'visible', chest_style: 'plain', cutting_type: 'saudi' },
  { collar_type: 'mandarin', cuff_type: 'round', pocket_type: 'hidden', chest_style: 'pleated', cutting_type: 'saudi' },
  { collar_type: 'mandarin2', cuff_type: 'square', pocket_type: 'hidden', chest_style: 'plain', cutting_type: 'kuwaiti' },
];

export function showcaseSeedSql(tenantId: string, { reset, data = loadData() }: { reset: boolean; data?: ShowcaseData }): string {
  const t = assertTenantId(tenantId);
  return `DO $showcase$
DECLARE
  v_t uuid := '${t}'::uuid;
  v_data jsonb := ${json(dataForSql(data))};
  v_plans jsonb := ${json(allPlans(data))};
  v_hero_styles jsonb := ${json(HERO_STYLES)};
  v_plan jsonb; v_e jsonb; v_i int := 0; v_n int; v_kind text; v_sql text; v_d int; v_at timestamptz; v_stamps text[];
  v_shop record; v_today date := (now() AT TIME ZONE 'Asia/Riyadh')::date;
  u_owner uuid; u_mgr uuid; u_bm uuid; u_cash uuid; u_wh uuid; s_tail uuid; b_main uuid; b_two uuid;
  v_who uuid; v_o jsonb; v_c jsonb; v_cust uuid; v_order uuid; v_items jsonb; v_p jsonb; v_res jsonb; v_rem numeric;
  v_end timestamptz; v_open timestamptz; v_shift_c uuid; v_shift_b uuid; v_shift_m uuid; v_shift uuid; v_expected numeric; v_offer uuid; k int; j int;
BEGIN
  -- The shop again, inside the transaction: nothing is written unless it is a showcase shop.
  SELECT id, is_test, is_showcase, vertical, owner_uid INTO v_shop FROM public.tenants WHERE id = v_t FOR UPDATE;
  IF v_shop.id IS NULL OR v_shop.is_test IS NOT TRUE OR v_shop.is_showcase IS NOT TRUE THEN
    RAISE EXCEPTION 'showcase: not a showcase shop -- nothing written' USING ERRCODE = '42501';
  END IF;
  IF v_shop.vertical IS DISTINCT FROM 'mens_tailoring' THEN
    RAISE EXCEPTION 'showcase: men''s tailoring only -- nothing written' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.staff WHERE tenant_id = v_t AND pin_hash IS NOT NULL) THEN
    RAISE EXCEPTION 'showcase: a staff member has a PIN -- nothing written' USING ERRCODE = '22023';
  END IF;
  u_owner := v_shop.owner_uid;
  SELECT uid INTO u_mgr FROM public.staff WHERE tenant_id = v_t AND role = 'manager' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid, branch_id INTO u_bm, b_two FROM public.staff WHERE tenant_id = v_t AND role = 'branch_manager' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid INTO u_cash FROM public.staff WHERE tenant_id = v_t AND role = 'cashier' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT uid INTO u_wh FROM public.staff WHERE tenant_id = v_t AND role = 'warehouse_manager' AND status = 'active' AND uid IS NOT NULL ORDER BY created_at LIMIT 1;
  SELECT id INTO s_tail FROM public.staff WHERE tenant_id = v_t AND role = 'tailor' AND status = 'active' ORDER BY created_at LIMIT 1;
  b_main := (SELECT id FROM public.branches WHERE tenant_id = v_t ORDER BY is_main DESC, created_at LIMIT 1);
  -- Whoever is not there yet: the owner does their part (at the owner's branch).
  u_mgr := coalesce(u_mgr, u_owner); u_cash := coalesce(u_cash, u_owner); u_wh := coalesce(u_wh, u_owner);
  IF u_bm IS NULL OR b_two IS NULL OR b_two = b_main THEN u_bm := u_cash; END IF;
  IF u_owner IS NULL OR b_main IS NULL THEN
    RAISE EXCEPTION 'showcase: the owner and a branch are needed -- nothing written' USING ERRCODE = '22023';
  END IF;
${reset ? resetSql() : ''}
  RESET ROLE;
  v_stamps := ${sweepSetupSql()};
  v_plan := v_plans -> extract(isodow FROM v_today)::int::text;
  v_n := jsonb_array_length(v_plan);
  v_offer := ${id("'offer'")};

  -- The fabrics and the suppliers, as the owner sets them up before the first purchase.
  ${as('u_owner')}
  INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit, quantity, min_threshold, images)
  SELECT ${id("'fabric-' || (f->>'sku')")}, v_t, f->>'name', f->>'sku', 'fabric', 'fabric', 'meter', 'meter', 1, (f->>'sell')::numeric, 0, (f->>'min')::numeric,
         jsonb_build_array(f->>'image')
    FROM jsonb_array_elements(v_data->'fabrics') f;
  INSERT INTO public.suppliers (id, tenant_id, name, phone)
  SELECT ${id("'supplier-' || (o - 1)")}, v_t, s->>'name', s->>'phone' FROM jsonb_array_elements(v_data->'suppliers') WITH ORDINALITY AS x(s, o);
  v_at := ((v_today - (v_plan->0->>0)::int - 2)::timestamp + interval '16 hours') AT TIME ZONE 'Asia/Riyadh';
  RESET ROLE;
  SET LOCAL session_replication_role = replica;
  FOREACH v_sql IN ARRAY v_stamps LOOP EXECUTE v_sql USING v_t, v_at; END LOOP;
  SET LOCAL session_replication_role = origin;

  FOR v_e IN SELECT value FROM jsonb_array_elements(v_plan) LOOP
    v_i := v_i + 1;
    v_d := (v_e->>0)::int;
    v_kind := v_e->>2;
    -- The event's own time: its day at 4 pm and its minute (to 10 pm). Today's, never after now: spread over
    -- the day so far, from 4 pm when the run is in the evening, from 9 am when it is earlier (a demo in the
    -- morning shows the morning's orders, not a minute of them just before the run).
    IF v_d > 0 THEN
      v_at := ((v_today - v_d)::timestamp + interval '16 hours' + (v_e->>1)::int * interval '1 minute') AT TIME ZONE 'Asia/Riyadh';
    ELSE
      v_end := least(now() - (v_n - v_i + 1) * interval '20 seconds', (v_today::timestamp + interval '22 hours') AT TIME ZONE 'Asia/Riyadh');
      v_open := (v_today::timestamp + CASE WHEN now() > (v_today::timestamp + interval '17 hours') AT TIME ZONE 'Asia/Riyadh'
                                           THEN interval '16 hours' ELSE interval '9 hours' END) AT TIME ZONE 'Asia/Riyadh';
      v_at := CASE WHEN v_end > v_open THEN v_open + ((v_e->>1)::int / 361.0) * (v_end - v_open) ELSE v_end END;
    END IF;

    IF v_kind = 'open' THEN
      v_who := CASE v_e->>3 WHEN 'c' THEN u_cash WHEN 'b' THEN u_bm ELSE u_mgr END;
      ${as('v_who')}
      -- The same person on two tills (no branch manager yet): their one open till.
      SELECT s.id INTO v_shift FROM public.shifts s JOIN public.staff st ON st.id = s.staff_id
       WHERE s.tenant_id = v_t AND st.uid::text = v_who::text AND s.status = 'open' LIMIT 1;
      IF v_shift IS NULL THEN
        v_shift := (public.open_shift(${id("'open-' || (v_e->>3) || '-' || v_d")}, 500,
                    CASE WHEN v_e->>3 = 'b' AND u_bm <> u_cash THEN b_two ELSE b_main END)->>'shift_id')::uuid;
      END IF;
      IF v_e->>3 = 'c' THEN v_shift_c := v_shift; ELSIF v_e->>3 = 'b' THEN v_shift_b := v_shift; ELSE v_shift_m := v_shift; END IF;

    ELSIF v_kind = 'close' THEN
      v_who := CASE v_e->>3 WHEN 'c' THEN u_cash WHEN 'b' THEN u_bm ELSE u_mgr END;
      v_shift := CASE v_e->>3 WHEN 'c' THEN v_shift_c WHEN 'b' THEN v_shift_b ELSE v_shift_m END;
      ${as('v_who')}
      -- A till shared by one person on two roles is closed once.
      IF EXISTS (SELECT 1 FROM public.shifts WHERE id = v_shift AND status = 'open') THEN
        SELECT total INTO v_expected FROM public.get_shift_cash_balance(v_shift);
        PERFORM public.close_shift(${id("'close-' || (v_e->>3) || '-' || v_d")}, v_shift, v_expected + (v_e->>4)::numeric,
          CASE WHEN (v_e->>4)::numeric <> 0 THEN 'فرق بسيط في الدرج' END);
      END IF;

    ELSIF v_kind IN ('po', 'pending_po') THEN
      ${as('u_owner')}
      IF v_kind = 'po' THEN
        k := (v_e->>3)::int;
        v_items := (SELECT jsonb_agg(jsonb_build_object('item_id', ${id("'fabric-' || (f->>'sku')")}, 'name', f->>'name', 'quantity', (f->'purchases'->>k)::numeric,
                       'unit', 'meter', 'conversion_rate', 1, 'base_quantity', (f->'purchases'->>k)::numeric, 'price_per_unit', (f->>'cost')::numeric,
                       'total', round((f->'purchases'->>k)::numeric * (f->>'cost')::numeric, 2)))
                      FROM jsonb_array_elements(v_data->'fabrics') f WHERE (f->'purchases'->>k)::numeric > 0);
        v_res := public.create_purchase_order(${id("'po-' || k")}, jsonb_build_object('supplier_id', ${id("'supplier-' || (k % 3)")}, 'branch_id', b_main,
                   'notes', 'توريد أقمشة الموسم'), v_items);
        PERFORM public.confirm_purchase_order((v_res->>'purchase_order_id')::uuid);
      ELSE
        v_items := (SELECT jsonb_agg(jsonb_build_object('item_id', ${id("'fabric-' || (l->>'sku')")}, 'name', f->>'name', 'quantity', (l->>'meters')::numeric,
                       'unit', 'meter', 'conversion_rate', 1, 'base_quantity', (l->>'meters')::numeric, 'price_per_unit', (f->>'cost')::numeric,
                       'total', round((l->>'meters')::numeric * (f->>'cost')::numeric, 2)))
                      FROM jsonb_array_elements(v_data->'pending_po'->'lines') l
                      JOIN jsonb_array_elements(v_data->'fabrics') f ON f->>'sku' = l->>'sku');
        PERFORM public.create_purchase_order(${id("'po-pending'")}, jsonb_build_object('supplier_id',
                   ${id("'supplier-' || (v_data->'pending_po'->>'supplier')")}, 'branch_id', b_main, 'notes', 'القماش الناقص'), v_items);
      END IF;

    ELSIF v_kind = 'offer' THEN
      ${as('u_owner')}
      INSERT INTO public.offers (id, tenant_id, name_ar, kind, rule, starts_on, is_active)
      VALUES (v_offer, v_t, v_data->'offer'->>'name', 'buy_x_get_y',
              '{"buyQty": 2, "getQty": 1, "getPercent": 100, "scope": {"kind": "tailoring"}}'::jsonb, v_today - v_d, true);

    ELSIF v_kind IN ('customer', 'create', 'mlink') THEN
      v_o := CASE WHEN v_kind = 'create' THEN v_data->'orders'->(v_e->>3) END;
      k := CASE WHEN v_kind = 'create' THEN (v_o->>'customer')::int ELSE (v_e->>3)::int END;
      v_c := v_data->'customers'->k;
      v_cust := ${id("'customer-' || k")};
      -- The link to fill in measurements is the manager's to send.
      v_who := CASE WHEN v_kind = 'create' AND (v_o->>'n')::int % 5 = 0 THEN u_bm WHEN v_kind = 'mlink' THEN u_mgr ELSE u_cash END;
      ${as('v_who')}
      IF NOT EXISTS (SELECT 1 FROM public.customers WHERE id = v_cust) THEN
        INSERT INTO public.customers (id, tenant_id, name, phone, notes) VALUES (v_cust, v_t, v_c->>'name', v_c->>'phone', v_c->>'note');
        PERFORM public.save_customer_measurements(v_cust, v_c->'m');
      END IF;
      IF v_kind = 'mlink' THEN
        PERFORM public.issue_measurements_link(v_cust);
      ELSIF v_kind = 'create' THEN
        v_order := ${id("'order-' || (v_o->>'n')")};
        -- One line a piece for the hero (each its own preferences); otherwise the file's lines, in the customer's.
        v_items := '[]'::jsonb; j := 0;
        FOR v_p IN SELECT value FROM jsonb_array_elements(v_o->'pieces') LOOP
          FOR k IN 1..CASE WHEN (v_o->>'hero')::boolean THEN (v_p->>'qty')::int ELSE 1 END LOOP
            v_items := v_items || jsonb_build_array(jsonb_build_object(
              'garment_type', v_p->>'garment', 'fabric', (SELECT f->>'name' FROM jsonb_array_elements(v_data->'fabrics') f WHERE f->>'sku' = v_p->>'fabric'),
              'fabric_id', ${id("'fabric-' || (v_p->>'fabric')")},
              'quantity', CASE WHEN (v_o->>'hero')::boolean THEN 1 ELSE (v_p->>'qty')::int END, 'price', (v_p->>'price')::numeric,
              'consumed_meters', CASE WHEN (v_o->>'hero')::boolean THEN round((v_p->>'meters')::numeric / (v_p->>'qty')::numeric, 2) ELSE (v_p->>'meters')::numeric END)
              || CASE WHEN (v_o->>'hero')::boolean THEN v_hero_styles->j
                 ELSE jsonb_strip_nulls(jsonb_build_object('collar_type', v_c->'m'->>'collarType', 'cuff_type', v_c->'m'->>'cuffType',
                        'pocket_type', v_c->'m'->>'pocketType', 'chest_style', v_c->'m'->>'chestStyle', 'cutting_type', v_c->'m'->>'cuttingType')) END);
            j := j + 1;
          END LOOP;
        END LOOP;
        v_res := public.create_tailoring_order(v_order, jsonb_build_object(
          'customer_id', v_cust,
          'delivery_date', (((v_today - (v_e->>4)::int)::timestamp + interval '18 hours') AT TIME ZONE 'Asia/Riyadh')::text,
          'assigned_tailor_id', s_tail, 'status', 'measurements_taken', 'status_key', 'measurements_taken',
          'payment_method', v_o->>'method', 'paid_amount', (v_o->>'deposit')::numeric, 'deposit_note', 'عربون',
          'notes', v_o->>'note',
          -- Paid in full at the counter on the offer's first days: the cashier took the offer off.
          'excluded_offers', CASE WHEN (v_o->>'n')::int = 109 THEN jsonb_build_array(v_offer) END), v_items);
        IF (v_res->>'deposit_skipped')::boolean THEN
          RAISE EXCEPTION 'showcase: order % -- its deposit found no open till', v_o->>'n';
        END IF;
        -- Still at «أخذ المقاسات»: its cloth set aside today, so the stock is what the file says is left.
        IF v_o->>'stage' = 'measurements_taken' THEN
          RESET ROLE;
          PERFORM public.deduct_order_fabric(v_order, NULL);
        END IF;
      END IF;

    ELSIF v_kind = 'stage' THEN
      v_order := ${id("'order-' || (v_e->>3)")};
      v_who := CASE WHEN (v_e->>3)::int % 5 = 0 AND u_bm <> u_cash THEN u_bm ELSE u_mgr END;
      ${as('v_who')}
      PERFORM public.update_order_status(v_order, v_e->>4, v_e->>4, NULL, ${id("'stage-' || (v_e->>3) || '-' || (v_e->>4)")}, NULL);

    ELSIF v_kind = 'deliver' THEN
      v_o := v_data->'orders'->(v_e->>3);
      v_order := ${id("'order-' || (v_e->>3)")};
      v_who := CASE WHEN (v_e->>3)::int % 5 = 0 THEN u_bm ELSE u_cash END;
      ${as('v_who')}
      SELECT remaining_amount INTO v_rem FROM public.orders WHERE id = v_order;
      IF v_rem > 0 THEN
        PERFORM public.record_order_payment(${id("'pay-' || (v_e->>3)")}, v_order, v_rem, (v_o->>'final_method')::payment_method,
          CASE WHEN (v_e->>3)::int % 5 = 0 THEN v_shift_b ELSE v_shift_c END, 'الباقي عند التسليم', 'delivered', 'delivered');
      ELSE
        PERFORM public.update_order_status(v_order, 'delivered', 'delivered', NULL, ${id("'deliver-' || (v_e->>3)")}, NULL);
      END IF;

    ELSIF v_kind = 'cancel' THEN
      v_o := v_data->'orders'->(v_e->>3);
      ${as('u_mgr')}
      -- The deposit back as it came: cash from the drawer, a card payment by bank transfer.
      PERFORM public.cancel_order(${id("'cancel-' || (v_e->>3)")}, ${id("'order-' || (v_e->>3)")}, 'العميل ألغى الطلب',
        CASE WHEN v_o->>'final_method' = 'cash' THEN 'cash' ELSE 'bank_transfer' END);
    END IF;

    -- What this event stamped now() goes to its own time.
    RESET ROLE;
    SET LOCAL session_replication_role = replica;
    FOREACH v_sql IN ARRAY v_stamps LOOP EXECUTE v_sql USING v_t, v_at; END LOOP;
    SET LOCAL session_replication_role = origin;
  END LOOP;
${checksSql()}
END $showcase$;`;
}
