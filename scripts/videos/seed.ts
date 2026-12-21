/**
 * «مشغل الأناقة للخياطة الرجالية», the customer videos' shop (seen-customer-videos-task.md,
 * phase 2), built from nothing on the LOCAL test database before each recording, as
 * e2e/golden/seed.ts builds its shop:
 *   npx tsx scripts/videos/seed.ts <no>     -> VIDEO_DEMO (JSON) on stdout
 *   env: VIDEOS_SUPABASE_URL, VIDEOS_SERVICE_ROLE_KEY (local only), VIDEOS_DB_CONTAINER
 * The scaffolding (the shop, its branch, its owner) with triggers set aside, as the golden
 * seed does; then everything else as the owner, through the functions the app itself
 * calls (as scripts/demo/demoSql.ts): the measurements, the shift, the three orders and
 * their stages. Video 7 opens its own shift, so its shop's shift is closed; the others
 * keep it open (an order's deposit needs one). Every name and number is made up; the
 * phones are 05500001xx; the VAT number starts and ends with 3.
 * Anything an earlier run left (its shop, its sign-ups of videos 1 and 2) is removed first.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PRIVACY_VERSION, TERMS_VERSION } from '../../src/legal/legalVersions';
import { displayUnitToCm } from '../../src/utils/measurementUnits';
import { assertLocalUrl } from './local';
import type { VideoDemo } from './scenarios';

/** A test value for the local throw-away database only (as e2e/golden/fixtures.ts TEST_PASSWORD). */
export const VIDEO_PASSWORD = 'Seen-Videos-Local-1';
export const SHOP = { name: 'مشغل الأناقة للخياطة الرجالية', vat: '310000000000003', phone: '0550000100' } as const;
export const OWNER = { email: 'videos-owner@golden.test', name: 'منصور الشمري' } as const;
export const CUSTOMERS = [
  { name: 'محمد الدوسري', phone: '0550000101' },
  { name: 'خالد العتيبي', phone: '0550000102' },
  { name: 'سعد القحطاني', phone: '0550000103' },
] as const;
export const FABRIC = 'قطن ياباني أبيض';
/**
 * The three customers' thobes in inches, as a tailor takes them (seen-customer-videos-fix-task.md, ف2): the shop
 * measures in inches, as a new one does. Stored in cm through the app's own displayUnitToCm, as the screens store them.
 */
export const MEASURES_IN = [
  { length: 58, shoulder: 18.5, sleeve: 24, chest: 46, neck: 16, handWidth: 6.75, midSleeveWidth: 8.25, cuffLength: 2.75, bottomWidth: 49 },
  { length: 57, shoulder: 18, sleeve: 23.5, chest: 44.5, neck: 15.5, handWidth: 6.5, midSleeveWidth: 8, cuffLength: 2.5, bottomWidth: 47.5 },
  { length: 59, shoulder: 18.75, sleeve: 24.25, chest: 47.5, neck: 16.25, handWidth: 6.75, midSleeveWidth: 8.5, cuffLength: 2.75, bottomWidth: 50.5 },
] as const;
/** One customer's measurements for save_customer_measurements, in cm, with anything else of theirs. */
const measuresSql = (m: Record<string, number>, extra = '') =>
  `jsonb_build_object(${Object.entries(m).map(([k, v]) => `'${k}', ${displayUnitToCm(v, 'inch')}`).join(', ')}${extra})`;
/** Video 7: 200 in the drawer, 20 out for expenses, so 180 at the close. */
export const CASH = { opening: 200, withdrawal: 20 } as const;
/** The sign-ups of videos 1 and 2, and the shop's owner: removed before each run. */
export const VIDEO_EMAIL = /^videos[+-][^@]*@golden\.test$/;
/** «خياطة» (common.status_sewing): video 6's order, before it is ready. */
const SEWING_LABEL = 'خياطة';

const q = (v: string | number | boolean | null) => (v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v));

function runSql(sql: string): void {
  const container = process.env.VIDEOS_DB_CONTAINER;
  if (!container || !/^supabase_db_/.test(container)) throw new Error('VIDEOS_DB_CONTAINER is needed: the local database container (docker ps --filter name=supabase_db_)');
  execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], { input: sql, stdio: ['pipe', 'pipe', 'inherit'] });
}

function client(): SupabaseClient {
  const url = assertLocalUrl(process.env.VIDEOS_SUPABASE_URL, 'VIDEOS_SUPABASE_URL');
  const key = process.env.VIDEOS_SERVICE_ROLE_KEY;
  if (!key) throw new Error('VIDEOS_SERVICE_ROLE_KEY is needed (supabase status -o env, the local one)');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** The SQL of one shop, in one transaction (exported for its test). */
export function shopSql(ids: { t: string; b: string; owner: string; staff: string; fabric: string; products: [string, string]; customers: string[]; orders: [string, string, string] }, keepShiftOpen: boolean, withStock = true): string {
  const as = `
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', u_owner, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', u_owner::text, true);
  SET LOCAL ROLE authenticated;`;
  // The ready order is due today: «طلبات اليوم» (video 3) opens on it; the other two are later.
  const order = (k: number, stage: string | null, days = 4 + k) => `
  PERFORM public.create_tailoring_order(o[${k + 1}], jsonb_build_object(
    'customer_id', c[${k + 1}], 'delivery_date', (now() + interval '${days} days')::text,
    'status', 'measurements_taken', 'status_key', 'measurements_taken', 'payment_method', 'cash', 'paid_amount', 50,
    'history_note', 'طلب', 'deposit_note', 'عربون'),
    jsonb_build_array(jsonb_build_object('garment_type', 'ثوب', 'fabric', ${q(FABRIC)}, ${withStock ? "'fabric_id', f, " : ''}'quantity', 1, 'price', 150, 'consumed_meters', ${withStock ? 3.5 : 0})));${stage ? `
  PERFORM public.update_order_status(o[${k + 1}], ${q(stage)}, ${q(stage)}, NULL, gen_random_uuid(), NULL);` : ''}`;
  return `
DO $videos$
DECLARE
  v_t uuid := ${q(ids.t)}; b uuid := ${q(ids.b)}; u_owner uuid := ${q(ids.owner)}; f uuid := ${q(ids.fabric)};
  c uuid[] := ARRAY[${ids.customers.map((x) => `${q(x)}::uuid`).join(', ')}];
  o uuid[] := ARRAY[${ids.orders.map((x) => `${q(x)}::uuid`).join(', ')}];
  v_old uuid; v_tbl text; v_shift uuid; v_expected numeric;
BEGIN
  -- An earlier run's shops (the demo shop and the shops videos 1 and 2 signed up): every row
  -- that names them, triggers set aside (an invoice refuses a delete by design), then the shop.
  SET LOCAL session_replication_role = replica;
  FOR v_old IN SELECT id FROM public.tenants WHERE owner_email ~ '^videos[+-][^@]*@golden\\.test$' LOOP
    FOR v_tbl IN SELECT c2.table_name FROM information_schema.columns c2
        JOIN information_schema.tables t2 ON t2.table_schema = c2.table_schema AND t2.table_name = c2.table_name AND t2.table_type = 'BASE TABLE'
       WHERE c2.table_schema = 'public' AND c2.column_name = 'tenant_id' AND c2.table_name <> 'tenants' LOOP
      EXECUTE format('DELETE FROM public.%I WHERE tenant_id::text = $1', v_tbl) USING v_old::text;
    END LOOP;
    DELETE FROM public.tenants WHERE id = v_old;
  END LOOP;
  DELETE FROM public.users WHERE email ~ '^videos[+-][^@]*@golden\\.test$' AND id <> u_owner::text;

  INSERT INTO public.users (id, email, display_name, terms_version, privacy_version, legal_accepted_at)
  VALUES (u_owner, ${q(OWNER.email)}, ${q(OWNER.name)}, ${q(TERMS_VERSION)}, ${q(PRIVACY_VERSION)}, now())
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name,
    terms_version = EXCLUDED.terms_version, privacy_version = EXCLUDED.privacy_version, legal_accepted_at = EXCLUDED.legal_accepted_at;
  -- A men's shop as a new one is today: no selling screen («الصندوق والفواتير»), VAT 15% included in the prices.
  INSERT INTO public.tenants (id, name, owner_email, owner_uid, phone, city, address, status, subscription_status, is_test, vertical,
      vat_number, is_tax_enabled, default_tax_rate, tax_settings, enabled_modules, measurement_unit)
  VALUES (v_t, ${q(SHOP.name)}, ${q(OWNER.email)}, u_owner, ${q(SHOP.phone)}, 'الرياض', 'شارع العليا، حي المروج', 'active', 'active', true, 'mens_tailoring',
      ${q(SHOP.vat)}, true, 15, jsonb_build_object('enabled', true, 'vatRate', 15, 'tailoringTaxType', 'inclusive'),
      jsonb_build_array('orders', 'inventory', 'invoicing', 'customers'), 'inch');
  INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES (b, v_t, 'الفرع الرئيسي', 'الرياض', true);
  INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id, must_change_pin, has_seen_onboarding)
  VALUES (${q(ids.staff)}, v_t, u_owner, ${q(OWNER.name)}, ${q(OWNER.email)}, 'owner', 'active', b, false, true);
  -- The cloth and two ready-made items, with stock (not in video 3: a shop with a step of its setup left).${withStock ? `
  INSERT INTO public.inventory_items (id, tenant_id, name, sku, category, category_key, unit, base_unit, conversion_rate, price_per_unit, min_threshold) VALUES
    (f, v_t, ${q(FABRIC)}, 'VID-COTTON', 'fabric', 'cotton', 'meter', 'meter', 1, 45, 10),
    (${q(ids.products[0])}, v_t, 'شماغ أحمر', 'VID-SHEMAGH', 'accessories', NULL, 'piece', 'piece', 1, 120, 2),
    (${q(ids.products[1])}, v_t, 'غترة بيضاء', 'VID-GHUTRA', 'accessories', NULL, 'piece', 'piece', 1, 85, 2);
  INSERT INTO public.branch_inventory (tenant_id, branch_id, item_id, quantity) VALUES
    (v_t, b, f, 120), (v_t, b, ${q(ids.products[0])}, 14), (v_t, b, ${q(ids.products[1])}, 9);` : ''}
  SET LOCAL session_replication_role = origin;

  -- The owner: three customers with their measurements (the first with preferences), the shift, three orders.
  ${as}
${CUSTOMERS.map((x, k) => `  INSERT INTO public.customers (id, tenant_id, name, phone) VALUES (c[${k + 1}], v_t, ${q(x.name)}, ${q(x.phone)});`).join('\n')}
  PERFORM public.save_customer_measurements(c[1], ${measuresSql(MEASURES_IN[0], ", 'collarType', 'classic', 'cuttingType', 'saudi'")});
  PERFORM public.save_customer_measurements(c[2], ${measuresSql(MEASURES_IN[1])});
  PERFORM public.save_customer_measurements(c[3], ${measuresSql(MEASURES_IN[2])});
  v_shift := (public.open_shift(gen_random_uuid(), 300, b)->>'shift_id')::uuid;
${order(0, 'cutting')}
${order(1, 'sewing')}
${order(2, 'ready', 0)}
${keepShiftOpen ? '' : `  SELECT total INTO v_expected FROM public.get_shift_cash_balance(v_shift);
  PERFORM public.close_shift(gen_random_uuid(), v_shift, v_expected, 'وردية أمس');`}
  RESET ROLE;
  -- Video 6's order can be followed by its customer.
  UPDATE public.orders SET tracking_token = gen_random_uuid() WHERE id = o[2] AND tracking_token IS NULL;
END
$videos$;
`;
}

export async function seedVideoShop(no: number): Promise<VideoDemo> {
  const sb = client();
  // The people of an earlier run: the owner, and whoever videos 1 and 2 signed up.
  const { data: list, error: listError } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw new Error(`users: ${listError.message}`);
  for (const u of list.users) if (u.email && VIDEO_EMAIL.test(u.email)) await sb.auth.admin.deleteUser(u.id);

  const { data: made, error } = await sb.auth.admin.createUser({ email: OWNER.email, password: VIDEO_PASSWORD, email_confirm: true, user_metadata: { full_name: OWNER.name } });
  if (error || !made.user) throw new Error(`the owner: ${error?.message}`);
  const ids = {
    t: randomUUID(), b: randomUUID(), owner: made.user.id, staff: randomUUID(), fabric: randomUUID(),
    products: [randomUUID(), randomUUID()] as [string, string],
    customers: CUSTOMERS.map(() => randomUUID()),
    orders: [randomUUID(), randomUUID(), randomUUID()] as [string, string, string],
  };
  runSql(shopSql(ids, no !== 7, no !== 3));

  // Checked, not assumed.
  const { data: orders, error: ordersError } = await sb.from('orders').select('id, order_number, status, tracking_token').in('id', ids.orders);
  if (ordersError || orders?.length !== 3) throw new Error(`the orders did not take: ${JSON.stringify(ordersError ?? orders)}`);
  const six = orders.find((x) => x.id === ids.orders[1])!;
  if (six.status !== 'sewing' || !six.tracking_token) throw new Error(`video 6's order is ${six.status}, token ${six.tracking_token ? 'set' : 'missing'}`);
  const { data: open } = await sb.from('shifts').select('id').eq('tenant_id', ids.t).eq('status', 'open');
  if ((open?.length ?? 0) !== (no === 7 ? 0 : 1)) throw new Error(`video ${no}: ${open?.length ?? 0} open shifts`);

  const stamp = Date.now();
  return {
    ownerEmail: OWNER.email, ownerPassword: VIDEO_PASSWORD,
    newName: 'عبدالله الشهري', newEmail: `videos+${stamp}@golden.test`, newPhone: `0550000${110 + (stamp % 90)}`, newPassword: 'Seen-Video-2026',
    orderNo: String(six.order_number), orderStatusLabel: SEWING_LABEL, trackToken: String(six.tracking_token),
    openingCash: CASH.opening, withdrawal: CASH.withdrawal, expectedCash: CASH.opening - CASH.withdrawal,
  };
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (invoked) {
  seedVideoShop(Number(process.argv[2] || 3)).then((d) => console.log(JSON.stringify(d))).catch((e) => { console.error((e as Error).message); process.exit(1); });
}
