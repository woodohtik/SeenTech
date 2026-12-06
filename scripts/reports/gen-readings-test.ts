/**
 * seen-reports-by-role-study.md, phase 5: writes supabase/tests/report_readings_test.sql
 * from src/shared/readingsCases.json -- each case a shop of its own (rolled back),
 * read by its owner through the database's reading functions.
 *   npx tsx scripts/reports/gen-readings-test.ts          (write)
 *   npx tsx scripts/reports/gen-readings-test.ts --check  (fail if the file is stale)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cases from '../../src/shared/readingsCases.json';

type Tailor = string | null;
interface CaseOrder {
  key: string; number: number; status: string; delivery?: string; remaining: number;
  tailor?: string; readyAt?: string; test?: boolean;
}
interface OpenCase {
  name: string; now: string; orders: CaseOrder[];
  expected: {
    dueToday: { ids: string[]; ready: number };
    readyDueToday: { ids: string[]; remaining: number };
    late: { ids: string[]; byTailor: Array<[Tailor, number]> };
    readyNotCollected: { ids: string[]; remaining: number; days: number };
    collectOnDelivery: { ids: string[]; remaining: number };
    workshopLoad: Array<[Tailor, string, number]>;
  };
}

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../supabase/tests/report_readings_test.sql');
const hex = (n: number, width = 12) => n.toString(16).padStart(width, '0');
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const json = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;

export function render(): string {
  const open = (cases as unknown as { openOrders: OpenCase[] }).openOrders;
  const out: string[] = [];
  let tests = 0;
  const body: string[] = [];

  open.forEach((c, ci) => {
    const n = ci + 1;
    const tenant = `a5000000-0000-4000-8000-${hex(n)}`;
    const staff = (k: string) => `c5000000-0000-4000-8${hex(n, 3)}-${hex(k.charCodeAt(0))}`;
    const user = (k: string) => `d5000000-0000-4000-8${hex(n, 3)}-${hex(k.charCodeAt(0))}`;
    const customer = `e5000000-0000-4000-8000-${hex(n)}`;
    const ids = new Map(c.orders.map((o) => [o.key, `95000000-0000-4000-8${hex(n, 3)}-${hex(o.number)}`]));
    const id = (k: string) => {
      const v = ids.get(k);
      if (!v) throw new Error(`${c.name}: no order ${k}`);
      return v;
    };
    const tailorId = (t: Tailor) => (t === null ? null : staff(t));
    const tailors = [...new Set(c.orders.map((o) => o.tailor).filter((t): t is string => !!t))];

    body.push('', `-- ${c.name}`);
    body.push('SET LOCAL session_replication_role = replica;');
    body.push(`INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES (${q(tenant)}, ${q(`Readings ${n}`)}, ${q(`rd-${n}@example.invalid`)}, ${q(`05000${hex(n, 5)}`)}, 'active', true, 'mens_tailoring');`);
    const staffRows = [`(${q(staff('O'))}, ${q(tenant)}, ${q(user('O'))}, 'Owner', ${q(`rd-${n}-o@example.invalid`)}, 'owner', 'active')`,
      ...tailors.map((t) => `(${q(staff(t))}, ${q(tenant)}, ${q(user(t))}, ${q(`Tailor ${t}`)}, ${q(`rd-${n}-${t.toLowerCase()}@example.invalid`)}, 'tailor', 'active')`)];
    body.push(`INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES\n  ${staffRows.join(',\n  ')};`);
    body.push(`INSERT INTO public.customers (id, tenant_id, name, phone) VALUES (${q(customer)}, ${q(tenant)}, 'عميل', ${q(`05001${hex(n, 5)}`)});`);
    const orderRows = c.orders.map((o) => `(${q(id(o.key))}, ${q(tenant)}, ${q(customer)}, 'عميل', ${o.number}, ${o.delivery ? q(`${o.delivery}T00:00:00+00:00`) : 'NULL'}, ${100 + o.remaining}, 100, ${q(o.status)}, ${q(o.status)}, 'tailoring', ${o.tailor ? q(staff(o.tailor)) : 'NULL'}, ${o.test ? 'true' : 'false'})`);
    body.push(`INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, delivery_date, total_amount, paid_amount, status, status_key, kind, assigned_tailor_id, is_test) VALUES\n  ${orderRows.join(',\n  ')};`);
    const history = c.orders.filter((o) => o.readyAt).map((o) => `(${q(tenant)}, ${q(id(o.key))}, 'ready', ${q(o.readyAt!)})`);
    if (history.length) body.push(`INSERT INTO public.order_history (tenant_id, order_id, status, updated_at) VALUES\n  ${history.join(',\n  ')};`);
    body.push('SET LOCAL session_replication_role = DEFAULT;');

    body.push('SET LOCAL ROLE authenticated;');
    body.push(`SET LOCAL request.jwt.claims = ${q(JSON.stringify({ sub: user('O') }))};`);
    const call = `public.report_open_order_readings(NULL, ${q(c.now)}::timestamptz)`;
    const e = c.expected;
    const checks: Array<[string, unknown, string]> = [
      ['due_today', { ids: e.dueToday.ids.map(id), ready: e.dueToday.ready }, 'due today'],
      ['ready_due_today', { ids: e.readyDueToday.ids.map(id), remaining: e.readyDueToday.remaining }, 'ready and due today'],
      ['late', { ids: e.late.ids.map(id), by_tailor: e.late.byTailor.map(([t, count]) => ({ tailor_id: tailorId(t), count })) }, 'late, by tailor'],
      ['ready_not_collected', { ids: e.readyNotCollected.ids.map(id), remaining: e.readyNotCollected.remaining, days: e.readyNotCollected.days }, 'ready and not collected'],
      ['collect_on_delivery', { ids: e.collectOnDelivery.ids.map(id), remaining: e.collectOnDelivery.remaining }, 'to collect on delivery'],
      ['workshop_load', e.workshopLoad.map(([t, stage, count]) => ({ tailor_id: tailorId(t), stage_key: stage, count })), "the workshop's load"],
    ];
    for (const [field, want, label] of checks) {
      body.push(`SELECT is(${call} -> ${q(field)}, ${json(want)}, ${q(`${c.name}: ${label}`)});`);
      tests += 1;
    }
    body.push('RESET ROLE;');
  });

  out.push('-- Generated by scripts/reports/gen-readings-test.ts from src/shared/readingsCases.json -- do not edit.');
  out.push('-- seen-reports-by-role-study.md, phase 5: the readings have one definition, in the database,');
  out.push('-- and these are its cases.');
  out.push('--   CI:    supabase test db');
  out.push('--   Here:  npx tsx scripts/db/pgtap-linked.ts supabase/tests/report_readings_test.sql   (staging, rolled back)');
  out.push('BEGIN;');
  out.push(`SELECT plan(${tests});`);
  out.push(...body);
  out.push('', 'SELECT * FROM finish();', 'ROLLBACK;', '');
  return out.join('\n');
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/reports/gen-readings-test.ts')) {
  const sql = render();
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (now !== sql) {
      console.error('supabase/tests/report_readings_test.sql is stale: npx tsx scripts/reports/gen-readings-test.ts');
      process.exit(1);
    }
    console.log('report_readings_test.sql is up to date');
  } else {
    fs.writeFileSync(OUT, sql);
    console.log(`wrote ${path.relative(process.cwd(), OUT)}`);
  }
}
