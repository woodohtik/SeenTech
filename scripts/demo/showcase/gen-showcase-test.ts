/**
 * Writes supabase/tests/showcase_shop_seed_test.sql from the script's own SQL (seen-showcase-shop-task.md,
 * phase 5), so the test runs exactly what the script runs: on made-up shops, in one transaction, rolled back.
 *   npx tsx scripts/demo/showcase/gen-showcase-test.ts          (write)
 *   npx tsx scripts/demo/showcase/gen-showcase-test.ts --check  (fail if the file is stale)
 *   npx tsx scripts/db/pgtap-linked.ts supabase/tests/showcase_shop_seed_test.sql   (staging, rolled back)
 * Today's weekday and day of the month are the run's own; plan.test.ts covers the seven weekdays and the
 * Friday rules, and the phase 3 checks inside the SQL run on whatever day it is.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { showcaseSeedSql, SHOWCASE_ROLES } from './showcaseSql';
import { loadData } from './plan';
import { seedSql } from '../demoSql';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const TEST_FILE = path.join(root, 'supabase', 'tests', 'showcase_shop_seed_test.sql');
/** --reset twice, its own file: each fill takes about half a minute, and staging's query endpoint stops at 100 s. */
export const RESET_FILE = path.join(root, 'supabase', 'tests', 'showcase_shop_reset_test.sql');
/** The refused shops are refused before a single event: no need to carry the 90 days into those cases. */
const EMPTY = { ...loadData(), orders: [], customers: [] };

const SHOW = '5e000000-0000-4000-8000-000000000001';
const TEST_ONLY = '5e000000-0000-4000-8000-000000000002';
const REAL = '5e000000-0000-4000-8000-000000000003';
const uid = (shop: number, k: number) => `5e10000${shop}-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`;
const sid = (shop: number, k: number) => `5e20000${shop}-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`;
const bid = (shop: number, k: number) => `5e30000${shop}-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`;

/** A shop as the founder leaves it (scripts/demo/README.md): two branches, the owner and the six, no PIN; the showcase's tax inclusive. */
function shop(n: number, id: string, { isTest, isShowcase }: { isTest: boolean; isShowcase: boolean }): string {
  const people = [['owner', 'المالك', 1], ...SHOWCASE_ROLES.map((r) => [r, r, r === 'branch_manager' ? 2 : 1])] as Array<[string, string, number]>;
  return [
    `INSERT INTO auth.users (id, email) VALUES ${people.map((_, k) => `('${uid(n, k)}', 'show-${n}-${k}@example.invalid')`).join(', ')};`,
    `INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, is_showcase, vertical, owner_uid, is_tax_enabled, vat_number, tax_settings) VALUES ('${id}', 'سين للخياطة ${n}', 'show-${n}@example.invalid', '0500910${n}00', 'active', ${isTest}, ${isShowcase}, 'mens_tailoring', '${uid(n, 0)}', true, '300000000000003', ${isShowcase ? `'{"enabled": true, "tailoringTaxType": "inclusive", "vatRate": 15}'::jsonb` : 'NULL'});`,
    `INSERT INTO public.branches (id, tenant_id, name, location, is_main) VALUES ('${bid(n, 1)}', '${id}', 'فرع العليا', 'الرياض', true), ('${bid(n, 2)}', '${id}', 'فرع النسيم', 'الرياض', false);`,
    `INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status, branch_id) VALUES`,
    people.map(([role, name, branch], k) => `  ('${sid(n, k)}', '${id}', '${uid(n, k)}', '${name}', 'show-${n}-${k}@example.invalid', '${role}', 'active', '${bid(n, branch)}')`).join(',\n') + ';',
  ].join('\n');
}

const q = (sql: string) => `$q$${sql}$q$`;
const D = `tenant_id = '${SHOW}'`;
const count = (sql: string) => `(SELECT count(*)::int FROM ${sql})`;

/** What must come out the same after every reset (now() is the same inside the transaction, so the times too). */
const FINGERPRINT = `(SELECT md5(string_agg(x, '|' ORDER BY x)) FROM (
  SELECT 'o:' || id || ':' || order_number || ':' || coalesce(status_key, '') || ':' || total_amount || ':' || paid_amount || ':' || order_date || ':' || delivery_date || ':' || coalesce(branch_id::text, '') || ':' || md5(coalesce(notes, '')) AS x FROM public.orders WHERE ${D}
  UNION ALL SELECT 'i:' || order_id || ':' || fabric || ':' || quantity || ':' || price || ':' || coalesce(collar_type, '') FROM public.order_items WHERE ${D}
  UNION ALL SELECT 'h:' || order_id || ':' || status || ':' || updated_at FROM public.order_history WHERE ${D}
  UNION ALL SELECT 'c:' || id || ':' || phone || ':' || created_at || ':' || md5(coalesce(measurements::text, '')) FROM public.customers WHERE ${D}
  UNION ALL SELECT 'p:' || order_id || ':' || amount || ':' || method || ':' || received_at FROM public.payments WHERE ${D}
  UNION ALL SELECT 'v:' || sku || ':' || quantity FROM public.inventory_items WHERE ${D}
  UNION ALL SELECT 'po:' || po_number || ':' || status || ':' || order_date FROM public.purchase_orders WHERE ${D}
  UNION ALL SELECT 'sh:' || start_time || ':' || status || ':' || coalesce(discrepancy, 0) FROM public.shifts WHERE ${D}
  UNION ALL SELECT 't:' || invoice_number || ':' || total_amount || ':' || issued_at || ':' || qr_payload || ':' || invoice_hash FROM public.tax_invoices WHERE ${D}
) f)`;
const STAFF = `(SELECT md5(string_agg(id || ':' || coalesce(uid::text, '') || ':' || role || ':' || coalesce(phone, '') || ':' || coalesce(pin_hash, '') || ':' || coalesce(branch_id::text, '') || ':' || coalesce(commission_value, 0), '|' ORDER BY id)) FROM public.staff WHERE ${D})`;
const SETTINGS = `(SELECT md5(t::text) FROM public.tenants t WHERE id = '${SHOW}')`;

export function showcaseTestSql(): string {
  const checks: string[] = [
    `SELECT throws_ok(${q(showcaseSeedSql(TEST_ONLY, { reset: true, data: EMPTY }))}, '42501', NULL, 'a test shop that is not «محل عرض» is refused');`,
    `SELECT is(${count(`public.orders WHERE tenant_id = '${TEST_ONLY}'`)}, 0, 'and nothing is written in it');`,
    `SELECT throws_ok(${q(showcaseSeedSql(REAL, { reset: true, data: EMPTY }))}, '42501', NULL, 'a real shop is refused');`,
    `SELECT is(${count(`public.customers WHERE tenant_id = '${REAL}'`)}, 0, 'and nothing is written in it');`,
    `SELECT lives_ok(${q(seedSql(TEST_ONLY, { reset: false }))}, 'the training script on a test shop: as before');`,
    `SELECT is(${count(`public.orders WHERE tenant_id = '${TEST_ONLY}'`)}, 30, 'its 30 orders, as before');`,
    `CREATE TEMP TABLE show_before ON COMMIT DROP AS SELECT ${STAFF} AS staff, ${SETTINGS} AS settings;`,
    `SELECT lives_ok(${q(showcaseSeedSql(SHOW, { reset: false }))}, 'the showcase shop is filled, and its phase 3 checks pass');`,
    `SELECT is(${count(`public.customers WHERE ${D}`)}, 48, '48 customers');`,
    `SELECT is(${count(`public.orders WHERE ${D}`)}, 133, '133 orders');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND branch_id = '${bid(1, 2)}'`)}, 26, 'every order whose number divides by 5 at «فرع النسيم»');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND coalesce(offer_discount_amount, 0) > 0`)}, 4, '4 orders took the offer');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND extract(isodow FROM order_date AT TIME ZONE 'Asia/Riyadh') = 5 AND (order_date AT TIME ZONE 'Asia/Riyadh')::date < (now() AT TIME ZONE 'Asia/Riyadh')::date`)}, 0, 'no order on a past Friday');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND ((order_date AT TIME ZONE 'Asia/Riyadh')::time < '16:00' OR (order_date AT TIME ZONE 'Asia/Riyadh')::time > '22:00') AND (order_date AT TIME ZONE 'Asia/Riyadh')::date < (now() AT TIME ZONE 'Asia/Riyadh')::date`)}, 0, 'every past order between 4 pm and 10 pm');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND (order_date AT TIME ZONE 'Asia/Riyadh')::date = (now() AT TIME ZONE 'Asia/Riyadh')::date AND (order_date AT TIME ZONE 'Asia/Riyadh')::time < '09:00' AND (now() AT TIME ZONE 'Asia/Riyadh')::time > '09:30'`)}, 0, 'today''s orders over the day so far, not in the minute before the run');`,
    `SELECT is(${count(`public.tax_invoices i WHERE i.${D} AND i.qr_payload IS DISTINCT FROM public.zatca_qr_payload((SELECT name FROM public.tenants WHERE id = '${SHOW}'), '300000000000003', i.issued_at, (SELECT o.total_amount::text FROM public.orders o WHERE o.id = i.order_id), (SELECT o.tax_amount::text FROM public.orders o WHERE o.id = i.order_id))`)}, 0, 'every invoice''s QR carries the invoice''s own time');`,
    `SELECT ok(${count(`public.tax_invoices WHERE ${D} AND issued_at < now() - interval '60 days'`)} > 0, 'and the old invoices keep their old dates');`,
    `SELECT is(${count(`public.orders WHERE ${D} AND status_key = 'delivered' AND public.dashboard_order_completed_at(notes) IS NULL`)}, 0, 'every delivered order has the time it was done, for the turnaround');`,
    // «وردية اليوم مفتوحة» (seen-showcase-shop-task.md, 8): a till opens on a day with money at it, so «فرع النسيم»'s
    // is open today only when today has money there (on a Saturday, Friday's orders move to today) -- not every day.
    `SELECT ok(${count(`public.shifts WHERE ${D} AND status = 'open' AND branch_id = '${bid(1, 1)}'`)} = 1 AND ${count(`public.shifts WHERE ${D} AND status = 'open' AND (start_time AT TIME ZONE 'Asia/Riyadh')::date < (now() AT TIME ZONE 'Asia/Riyadh')::date`)} = 0, 'today''s till open at the main branch, and no till of an earlier day left open');`,
    `SELECT is(${count(`(SELECT discrepancy FROM public.shifts WHERE ${D} AND status = 'closed' AND staff_id = '${sid(1, 3)}' ORDER BY start_time DESC LIMIT 10) s WHERE discrepancy <> 0`)}, 2, 'two of the cashier''s last ten tills a little out');`,
    `SELECT is(${count(`public.purchase_orders WHERE ${D} AND status = 'draft'`)}, 1, 'the purchase order for the two short cloths, waiting');`,
    `SELECT is(${count(`public.order_items i JOIN public.orders o ON o.id = i.order_id WHERE o.${D} AND o.order_number = 133`)}, 3, 'the hero order: 3 pieces');`,
    `SELECT is(${count(`(SELECT DISTINCT collar_type, cuff_type FROM public.order_items i JOIN public.orders o ON o.id = i.order_id WHERE o.${D} AND o.order_number = 133) x`)}, 3, 'each its own preferences');`,
    `SELECT is(${count(`public.customers c WHERE c.${D} AND c.measurements_token_expires_at > now() AND c.id = (SELECT o.customer_id FROM public.orders o WHERE o.${D} AND o.order_number = 133)`)}, 1, 'the hero''s customer has a measurements link that opens');`,
    `SELECT is(${count(`public.customers WHERE ${D} AND measurements_token_expires_at > created_at + interval '7 days' AND id <> (SELECT o.customer_id FROM public.orders o WHERE o.${D} AND o.order_number = 133)`)}, 0, 'every other link lasts its 7 days from when the customer came');`,
    `SELECT is(${STAFF}, (SELECT staff FROM show_before), 'the staff untouched');`,
    `SELECT is(${SETTINGS}, (SELECT settings FROM show_before), 'the shop''s settings untouched');`,
  ];
  return wrap('showcase_shop_seed_test.sql', 'the showcase shop\'s script, on made-up shops, rolled back', checks, true);
}

/** --reset on a shop with data, twice: the same shop each time, and never the staff. */
export function showcaseResetTestSql(): string {
  const checks: string[] = [
    `SELECT lives_ok(${q(showcaseSeedSql(SHOW, { reset: true }))}, '--reset on an empty showcase shop');`,
    `CREATE TEMP TABLE show_fp ON COMMIT DROP AS SELECT ${FINGERPRINT} AS fp, ${STAFF} AS staff;`,
    `SELECT lives_ok(${q(showcaseSeedSql(SHOW, { reset: true }))}, '--reset again, on its data');`,
    `SELECT is(${FINGERPRINT}, (SELECT fp FROM show_fp), '--reset twice gives the same shop');`,
    `SELECT is(${STAFF}, (SELECT staff FROM show_fp), '--reset never touches the staff');`,
    `SELECT is(${count(`public.orders WHERE ${D}`)}, 133, 'still 133 orders, not twice as many');`,
  ];
  return wrap('showcase_shop_reset_test.sql', 'the showcase shop\'s --reset, twice, on a made-up shop, rolled back', checks, false);
}

function wrap(file: string, what: string, checks: string[], others: boolean): string {
  return `-- Generated by scripts/demo/showcase/gen-showcase-test.ts from scripts/demo/showcase/ -- do not edit.
-- seen-showcase-shop-task.md, phase 5: ${what}.
--   CI:    supabase test db
--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/${file}   (staging, rolled back)
BEGIN;
SELECT plan(${checks.filter((c) => c.startsWith('SELECT')).length});

SET LOCAL session_replication_role = replica;
${shop(1, SHOW, { isTest: true, isShowcase: true })}${others ? `
${shop(2, TEST_ONLY, { isTest: true, isShowcase: false })}
${shop(3, REAL, { isTest: false, isShowcase: false })}` : ''}
SET LOCAL session_replication_role = origin;

${checks.join('\n\n')}

SELECT * FROM finish();
ROLLBACK;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  for (const [file, sql] of [[TEST_FILE, showcaseTestSql()], [RESET_FILE, showcaseResetTestSql()]] as const) {
    if (process.argv.includes('--check')) {
      const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (now !== sql) { console.error(`${path.basename(file)} is stale: npx tsx scripts/demo/showcase/gen-showcase-test.ts`); process.exit(1); }
    } else {
      fs.writeFileSync(file, sql);
      console.log(`wrote ${path.relative(root, file)}`);
    }
  }
}
