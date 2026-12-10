/**
 * Writes supabase/tests/demo_shop_seed_test.sql from the seed's own SQL
 * (seen-demo-shop-task.md, phase 1), so the test runs exactly what the
 * script runs: on a made-up test shop, in one transaction, rolled back.
 *   npx tsx scripts/demo/gen-demo-test.ts          (write)
 *   npx tsx scripts/demo/gen-demo-test.ts --check  (fail if the file is stale)
 *   npx tsx scripts/db/pgtap-linked.ts supabase/tests/demo_shop_seed_test.sql   (staging, rolled back)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMO_ROLES, seedSql } from './demoSql';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TEST_FILE = path.join(root, 'supabase', 'tests', 'demo_shop_seed_test.sql');

const DEMO = 'de000000-0000-4000-8000-000000000001';
const NOT_TEST = 'de000000-0000-4000-8000-000000000002';
const WOMENS = 'de000000-0000-4000-8000-000000000003';
const OWNER_ONLY = 'de000000-0000-4000-8000-000000000004';
const uid = (shop: number, k: number) => `de10000${shop}-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`;
const sid = (shop: number, k: number) => `de20000${shop}-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`;
const bid = (shop: number, k: number) => `de30000${shop}-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`;

/** A shop as the founder leaves it: two branches, the owner and (unless not yet) the six, accounts, no PIN. */
function shop(n: number, id: string, { isTest, vertical, six = true }: { isTest: boolean; vertical: string; six?: boolean }): string {
  const people = [['owner', 'المالك', 1], ...(six ? DEMO_ROLES.map((r) => [r, r, r === 'branch_manager' ? 2 : 1]) : [])] as Array<[string, string, number]>;
  return [
    `INSERT INTO auth.users (id, email) VALUES ${people.map((_, k) => `('${uid(n, k)}', 'demo-${n}-${k}@example.invalid')`).join(', ')};`,
    `INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical, owner_uid, is_tax_enabled, vat_number) VALUES ('${id}', 'سين للخياطة (ديمو ${n})', 'demo-${n}@example.invalid', '0500900${n}00', 'active', ${isTest}, '${vertical}', '${uid(n, 0)}', true, '300000000000003');`,
    `INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES ('${bid(n, 1)}', '${id}', 'الفرع الرئيسي', 'الرياض', true), ('${bid(n, 2)}', '${id}', 'الفرع الثاني', 'جدة', false);`,
    `INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES`,
    people.map(([role, name, branch], k) => `  ('${sid(n, k)}', '${id}', '${uid(n, k)}', '${name}', 'demo-${n}-${k}@example.invalid', '${role}', 'active', '${bid(n, branch)}')`).join(',\n') + ';',
  ].join('\n');
}

const q = (sql: string) => `$q$${sql}$q$`;

/** What must come out the same after every reset (now() is the same inside the transaction). */
const FINGERPRINT = `(SELECT md5(string_agg(x, '|' ORDER BY x)) FROM (
  SELECT 'o:' || id || ':' || order_number || ':' || coalesce(status_key, '') || ':' || total_amount || ':' || remaining_amount || ':' || delivery_date::date || ':' || coalesce(offer_discount_amount, 0) AS x FROM public.orders WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'i:' || order_id || ':' || garment_type || ':' || quantity || ':' || price FROM public.order_items WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'c:' || id || ':' || phone || ':' || md5(coalesce(measurements::text, '')) FROM public.customers WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'p:' || order_id || ':' || amount || ':' || method FROM public.payments WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'v:' || name || ':' || quantity FROM public.inventory_items WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'po:' || po_number || ':' || status FROM public.purchase_orders WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'sh:' || status || ':' || coalesce(discrepancy, 0) FROM public.shifts WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 't:' || invoice_number || ':' || total_amount FROM public.tax_invoices WHERE tenant_id = '${DEMO}'
  UNION ALL SELECT 'f:' || name_ar || ':' || kind FROM public.offers WHERE tenant_id = '${DEMO}'
) f)`;

const STAFF = `(SELECT md5(string_agg(id || ':' || coalesce(uid::text, '') || ':' || role || ':' || coalesce(phone, '') || ':' || coalesce(pin_hash, '') || ':' || coalesce(branch_id::text, ''), '|' ORDER BY id)) FROM public.staff WHERE tenant_id = '${DEMO}')`;
const count = (sql: string) => `(SELECT count(*)::int FROM ${sql})`;
const D = `tenant_id = '${DEMO}'`;

export function demoTestSql(): string {
  const checks: string[] = [
    `SELECT throws_ok(${q(seedSql(NOT_TEST, { reset: true }))}, '42501', NULL, 'a shop that is not a test shop is refused');`,
    `SELECT is(${count(`public.customers WHERE tenant_id = '${NOT_TEST}'`)}, 0, 'and nothing is written in it');`,
    `SELECT throws_ok(${q(seedSql(WOMENS, { reset: false }))}, '22023', NULL, 'a test shop that is not men''s tailoring is refused');`,
    `SELECT is(${count(`public.orders WHERE tenant_id = '${WOMENS}'`)}, 0, 'and nothing is written in it');`,
    `SELECT lives_ok(${q(seedSql(OWNER_ONLY, { reset: false }))}, 'before the six are added: the owner does their part');`,
    `SELECT is(${count(`public.orders WHERE tenant_id = '${OWNER_ONLY}'`)}, 30, 'the same 30 orders');`,
    `SELECT is(${count(`public.staff WHERE tenant_id = '${OWNER_ONLY}'`)}, 1, 'and no employee made for them');`,
    `CREATE TEMP TABLE demo_staff_before ON COMMIT DROP AS SELECT ${STAFF} AS fp;`,
    `SELECT lives_ok(${q(seedSql(DEMO, { reset: false }))}, 'the demo shop is filled');`,
    `SELECT is(${count(`public.customers WHERE ${D}`)}, 20, '20 customers');`,
    `SELECT is(${count(`public.customers WHERE ${D} AND measurements ? 'length'`)}, 11, '10 with full measurements, and the one that does not look right');`,
    `SELECT is(${count(`public.customers WHERE ${D} AND measurements ? 'collarType'`)}, 5, '5 with their preferences');`,
    `SELECT is(${count(`public.customers WHERE ${D} AND (measurements->>'length')::numeric > 175`)}, 1, 'one length out of every usual size (445 for 144.5)');`,
    `SELECT is(${count(`public.customers WHERE ${D} AND measurements_token_expires_at > now()`)}, 1, 'one measurements link open');`,
    `SELECT is(${count(`public.orders WHERE ${D}`)}, 30, '30 orders');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key = 'delivered'`)}, 3, '3 delivered');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key = 'cancelled'`)}, 1, '1 cancelled');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key = 'ready'`)}, 4, '4 ready, not collected');`,
    `SELECT is(${count(`public.orders o WHERE o.${D} AND o.status_key = 'ready' AND EXISTS (SELECT 1 FROM public.order_history h WHERE h.order_id = o.id AND h.status = 'ready' AND h.updated_at < now() - interval '3 days')`)}, 2, '2 of them waiting for more than 3 days');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND delivery_date < now() AND status_key NOT IN ('ready', 'delivered', 'cancelled')`)}, 3, '3 late');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND branch_id = '${bid(1, 2)}'`)}, 4, '4 at the second branch');`,
    `SELECT is(${count(`public.orders o WHERE o.${D} AND (SELECT count(*) FROM public.order_items i WHERE i.order_id = o.id) = 3 AND (SELECT count(DISTINCT i.collar_type) FROM public.order_items i WHERE i.order_id = o.id) = 3`)}, 1, 'one order of 3 pieces, each with its own preferences');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND coalesce(offer_discount_amount, 0) > 0`)}, 1, 'one order took «فصّل ثوبين والثالث مجاني»');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key NOT IN ('delivered', 'cancelled') AND remaining_amount = 0`)}, 3, '3 paid in full before delivery');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key NOT IN ('delivered', 'cancelled') AND paid_amount = 0`)}, 10, '10 to collect at delivery, nothing paid yet');`,
    `SELECT ok(${count(`public.tax_invoices WHERE ${D}`)} >= 3, 'the simplified invoices were issued by the system');`,
    `SELECT is(${count(`public.shifts WHERE ${D} AND status = 'closed' AND discrepancy = -5 AND end_time < now() - interval '12 hours'`)}, 1, 'yesterday''s shift closed 5 short');`,
    `SELECT is(${count(`public.shifts WHERE ${D} AND status = 'open'`)}, 1, 'today''s shift open');`,
    `SELECT is(${count(`public.get_low_stock_items('${DEMO}', 500)`)}, 1, 'one cloth below its threshold, as the home reads it');`,
    `SELECT is(${count(`public.purchase_orders WHERE ${D} AND status = 'draft'`)}, 1, 'one purchase order waiting for its goods');`,
    `SELECT is(${count(`public.inventory_adjustments WHERE ${D} AND status = 'Approved' AND adjustment_type = 'Physical Count'`)}, 1, 'the last stock take');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key = 'delivered' AND commission_at IS NOT NULL AND coalesce(calculated_commission, 0) > 0`)}, 3, 'the tailor''s commission on the delivered orders');`,
    `SELECT is(${count(`public.staff WHERE ${D} AND pin_hash IS NOT NULL`)}, 0, 'no PIN');`,
    `SELECT is(${count(`public.staff WHERE ${D}`)}, 7, 'no staff row added');`,
    `SELECT is((SELECT string_agg(phone, ',' ORDER BY phone) FROM public.staff WHERE ${D} AND role <> 'owner'), '0500000101,0500000102,0500000103,0500000104,0500000105,0500000106', 'the six demo phones');`,
    `CREATE TEMP TABLE demo_fp ON COMMIT DROP AS SELECT ${FINGERPRINT} AS fp, ${STAFF} AS staff;`,
    `SELECT lives_ok(${q(seedSql(DEMO, { reset: true }))}, '--reset');`,
    `SELECT is(${FINGERPRINT}, (SELECT fp FROM demo_fp), '--reset gives the same shop');`,
    `SELECT lives_ok(${q(seedSql(DEMO, { reset: true }))}, '--reset again');`,
    `SELECT is(${FINGERPRINT}, (SELECT fp FROM demo_fp), 'and the same again');`,
    `SELECT is(${STAFF}, (SELECT staff FROM demo_fp), '--reset never touches the staff');`,
    `SELECT is(${count(`public.staff WHERE tenant_id = '${NOT_TEST}' AND phone IS NOT NULL`)}, 0, 'nor anything in another shop');`,
  ];
  return `-- Generated by scripts/demo/gen-demo-test.ts from scripts/demo/demoSql.ts -- do not edit.
-- seen-demo-shop-task.md, phase 1: the demo shop's seed, on made-up shops, rolled back.
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/demo_shop_seed_test.sql   (staging, rolled back)
BEGIN;
SELECT plan(${checks.filter((c) => c.startsWith('SELECT')).length});

SET LOCAL session_replication_role = replica;
${shop(1, DEMO, { isTest: true, vertical: 'mens_tailoring' })}
${shop(2, NOT_TEST, { isTest: false, vertical: 'mens_tailoring' })}
${shop(3, WOMENS, { isTest: true, vertical: 'womens_tailoring' })}
${shop(4, OWNER_ONLY, { isTest: true, vertical: 'mens_tailoring', six: false })}
SET LOCAL session_replication_role = origin;

${checks.join('\n\n')}

SELECT * FROM finish();
ROLLBACK;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const sql = demoTestSql();
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(TEST_FILE) ? fs.readFileSync(TEST_FILE, 'utf8') : '';
    if (now !== sql) { console.error('demo_shop_seed_test.sql is stale: npx tsx scripts/demo/gen-demo-test.ts'); process.exit(1); }
  } else {
    fs.writeFileSync(TEST_FILE, sql);
    console.log(`wrote ${path.relative(root, TEST_FILE)}`);
  }
}
