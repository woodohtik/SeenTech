/**
 * seen-reports-by-role-study.md, phases 5 and 6a: writes supabase/tests/report_readings_test.sql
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

interface MoneyCase {
  name: string; from: string; to: string; now: string;
  orders: Array<{
    key: string; number: number; customer: string; at: string; delivery: string; status: string;
    total: number; tax: number; paid: number; discount?: number; offerDiscount?: number; deliveredAt?: string; test?: boolean;
  }>;
  returns: Array<{ order: string; total: number; at: string }>;
  payments: Array<{ order: string; amount: number; method: string; at: string }>;
  expected: Record<string, unknown>;
}

interface AttentionCase {
  name: string; from: string; to: string; now: string;
  staff: Array<{ key: string; name: string; role: string }>;
  shifts: Array<{ key: string; staff: string; end: string | null; difference: number | null }>;
  orders: Array<{
    key: string; number: number; at: string; status: string; total: number; tax: number;
    discount?: number; offerDiscount?: number; by: string; tailor?: string; readyAt?: string; test?: boolean;
  }>;
  returns: Array<{ order: string; total: number; at: string }>;
  alterations: Array<{ order: string; tailor: string; reason: string; at: string }>;
  expected: Record<string, unknown>;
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

  // Slice 5b: money over a period (report_money_readings).
  const money = (cases as unknown as { money: MoneyCase[] }).money;
  money.forEach((c, ci) => {
    const n = ci + 1;
    const tenant = `a7000000-0000-4000-8000-${hex(n)}`;
    const owner = `c7000000-0000-4000-8${hex(n, 3)}-${hex(1)}`;
    const ownerUid = `d7000000-0000-4000-8${hex(n, 3)}-${hex(1)}`;
    const customers = [...new Set(c.orders.map((o) => o.customer))];
    const customer = (k: string) => `e7000000-0000-4000-8${hex(n, 3)}-${hex(customers.indexOf(k) + 1)}`;
    const id = (k: string) => {
      const o = c.orders.find((x) => x.key === k);
      if (!o) throw new Error(`${c.name}: no order ${k}`);
      return `97000000-0000-4000-8${hex(n, 3)}-${hex(o.number)}`;
    };

    body.push('', `-- ${c.name}`);
    body.push('SET LOCAL session_replication_role = replica;');
    body.push(`INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES (${q(tenant)}, ${q(`Money ${n}`)}, ${q(`mr-${n}@example.invalid`)}, ${q(`05002${hex(n, 5)}`)}, 'active', true, 'mens_tailoring');`);
    body.push(`INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES (${q(owner)}, ${q(tenant)}, ${q(ownerUid)}, 'Owner', ${q(`mr-${n}-o@example.invalid`)}, 'owner', 'active');`);
    body.push(`INSERT INTO public.customers (id, tenant_id, name, phone) VALUES\n  ${customers.map((k, i) => `(${q(customer(k))}, ${q(tenant)}, ${q(k)}, ${q(`0500${n}${hex(i + 1, 5)}`)})`).join(',\n  ')};`);
    const orderRows = c.orders.map((o) => `(${q(id(o.key))}, ${q(tenant)}, ${q(customer(o.customer))}, ${q(o.customer)}, ${o.number}, ${q(o.at)}, ${q(`${o.delivery}T00:00:00+00:00`)}, ${o.total}, ${o.paid}, ${o.tax}, ${o.tax > 0 ? 0.15 : 0}, ${o.discount ?? 0}, ${o.offerDiscount ?? 0}, ${q(o.status)}, ${q(o.status)}, 'tailoring', ${o.test ? 'true' : 'false'})`);
    body.push(`INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, order_date, delivery_date, total_amount, paid_amount, tax_amount, tax_rate, discount_amount, offer_discount_amount, status, status_key, kind, is_test) VALUES\n  ${orderRows.join(',\n  ')};`);
    const delivered = c.orders.filter((o) => o.deliveredAt).map((o) => `(${q(tenant)}, ${q(id(o.key))}, 'delivered', ${q(o.deliveredAt!)})`);
    if (delivered.length) body.push(`INSERT INTO public.order_history (tenant_id, order_id, status, updated_at) VALUES\n  ${delivered.join(',\n  ')};`);
    if (c.returns.length) {
      body.push(`INSERT INTO public.sales_returns (tenant_id, invoice_id, return_number, order_id, total_amount, returned_at) VALUES\n  ${c.returns.map((r, i) => `(${q(tenant)}, ${q(`f7000000-0000-4000-8${hex(n, 3)}-${hex(i + 1)}`)}, ${q(`R-${n}-${i + 1}`)}, ${q(id(r.order))}, ${r.total}, ${q(r.at)})`).join(',\n  ')};`);
    }
    if (c.payments.length) {
      body.push(`INSERT INTO public.payments (tenant_id, order_id, amount, method, received_at) VALUES\n  ${c.payments.map((p) => `(${q(tenant)}, ${q(id(p.order))}, ${p.amount}, ${q(p.method)}, ${q(p.at)})`).join(',\n  ')};`);
    }
    body.push('SET LOCAL session_replication_role = DEFAULT;');
    body.push('SET LOCAL ROLE authenticated;');
    body.push(`SET LOCAL request.jwt.claims = ${q(JSON.stringify({ sub: ownerUid }))};`);
    const call = `public.report_money_readings(${q(c.from)}::date, ${q(c.to)}::date, NULL, ${q(c.now)}::timestamptz)`;
    for (const [field, want] of Object.entries(c.expected)) {
      body.push(`SELECT is(${call} -> ${q(field)}, ${json(want)}, ${q(`${c.name}: ${field}`)});`);
      tests += 1;
    }
    body.push('RESET ROLE;');
  });

  // Phase 6a: what needs the owner's eye, and by employee (report_attention).
  const attention = (cases as unknown as { attention: AttentionCase[] }).attention;
  attention.forEach((c, ci) => {
    const n = ci + 1;
    const tenant = `ab000000-0000-4000-8000-${hex(n)}`;
    const keys = ['O', ...c.staff.map((x) => x.key)];
    const staff = (k: string) => {
      const i = keys.indexOf(k);
      if (i < 0) throw new Error(`${c.name}: no staff ${k}`);
      return `cb000000-0000-4000-8${hex(n, 3)}-${hex(i + 1)}`;
    };
    const uid = (k: string) => staff(k).replace(/^cb/, 'db');
    const customer = `eb000000-0000-4000-8000-${hex(n)}`;
    const order = (k: string) => {
      const o = c.orders.find((x) => x.key === k);
      if (!o) throw new Error(`${c.name}: no order ${k}`);
      return `9b000000-0000-4000-8${hex(n, 3)}-${hex(o.number)}`;
    };
    const shift = (k: string) => {
      const i = c.shifts.findIndex((x) => x.key === k);
      if (i < 0) throw new Error(`${c.name}: no shift ${k}`);
      return `fb000000-0000-4000-8${hex(n, 3)}-${hex(i + 1)}`;
    };
    const ids = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(ids);
      if (v && typeof v === 'object') {
        return Object.fromEntries(Object.entries(v).map(([k, x]) => {
          if (typeof x !== 'string') return [k, ids(x)];
          if (k === 'shift_id') return [k, shift(x)];
          if (k === 'order_id') return [k, order(x)];
          if (k === 'staff_id' || k === 'tailor_id') return [k, staff(x)];
          return [k, x];
        }));
      }
      return v;
    };

    body.push('', `-- ${c.name}`);
    body.push('SET LOCAL session_replication_role = replica;');
    body.push(`INSERT INTO public.tenants (id, name, owner_email, phone, status, is_test, vertical) VALUES (${q(tenant)}, ${q(`Attention ${n}`)}, ${q(`at-${n}@example.invalid`)}, ${q(`05003${hex(n, 5)}`)}, 'active', true, 'mens_tailoring');`);
    const staffRows = [{ key: 'O', name: 'Owner', role: 'owner' }, ...c.staff].map((x) => `(${q(staff(x.key))}, ${q(tenant)}, ${q(uid(x.key))}, ${q(x.name)}, ${q(`at-${n}-${x.key.toLowerCase()}@example.invalid`)}, ${q(x.role)}, 'active')`);
    body.push(`INSERT INTO public.staff (id, tenant_id, uid, name, email, role, status) VALUES\n  ${staffRows.join(',\n  ')};`);
    body.push(`INSERT INTO public.customers (id, tenant_id, name, phone) VALUES (${q(customer)}, ${q(tenant)}, 'عميل', ${q(`05004${hex(n, 5)}`)});`);
    if (c.shifts.length) {
      body.push(`INSERT INTO public.shifts (id, tenant_id, staff_id, staff_name, status, start_time, end_time, discrepancy) VALUES\n  ${c.shifts.map((x) => `(${q(shift(x.key))}, ${q(tenant)}, ${q(staff(x.staff))}, ${q(c.staff.find((y) => y.key === x.staff)!.name)}, ${x.end ? "'closed'" : "'open'"}, ${q('2026-11-01T08:00:00+03:00')}, ${x.end ? q(x.end) : 'NULL'}, ${x.difference ?? 'NULL'})`).join(',\n  ')};`);
    }
    const orderRows = c.orders.map((o) => `(${q(order(o.key))}, ${q(tenant)}, ${q(customer)}, 'عميل', ${o.number}, ${q(o.at)}, ${q(`${o.at.slice(0, 10)}T00:00:00+00:00`)}, ${o.total}, 0, ${o.tax}, ${o.tax > 0 ? 0.15 : 0}, ${o.discount ?? 0}, ${o.offerDiscount ?? 0}, ${q(o.status)}, ${q(o.status)}, 'tailoring', ${q(staff(o.by))}, ${o.tailor ? q(staff(o.tailor)) : 'NULL'}, ${o.test ? 'true' : 'false'})`);
    body.push(`INSERT INTO public.orders (id, tenant_id, customer_id, customer_name, order_number, order_date, delivery_date, total_amount, paid_amount, tax_amount, tax_rate, discount_amount, offer_discount_amount, status, status_key, kind, created_by, assigned_tailor_id, is_test) VALUES\n  ${orderRows.join(',\n  ')};`);
    const ready = c.orders.filter((o) => o.readyAt).map((o) => `(${q(tenant)}, ${q(order(o.key))}, 'ready', ${q(o.readyAt!)})`);
    if (ready.length) body.push(`INSERT INTO public.order_history (tenant_id, order_id, status, updated_at) VALUES\n  ${ready.join(',\n  ')};`);
    if (c.returns.length) {
      body.push(`INSERT INTO public.sales_returns (tenant_id, invoice_id, return_number, order_id, total_amount, returned_at) VALUES\n  ${c.returns.map((r, i) => `(${q(tenant)}, ${q(`fc000000-0000-4000-8${hex(n, 3)}-${hex(i + 1)}`)}, ${q(`AR-${n}-${i + 1}`)}, ${q(order(r.order))}, ${r.total}, ${q(r.at)})`).join(',\n  ')};`);
    }
    if (c.alterations.length) {
      body.push(`INSERT INTO public.order_alterations (tenant_id, order_id, tailor_id, reason, created_at) VALUES\n  ${c.alterations.map((a) => `(${q(tenant)}, ${q(order(a.order))}, ${q(staff(a.tailor))}, ${q(a.reason)}, ${q(a.at)})`).join(',\n  ')};`);
    }
    body.push('SET LOCAL session_replication_role = DEFAULT;');
    body.push('SET LOCAL ROLE authenticated;');
    body.push(`SET LOCAL request.jwt.claims = ${q(JSON.stringify({ sub: uid('O') }))};`);
    const call = `public.report_attention(${q(c.from)}::date, ${q(c.to)}::date, NULL, ${q(c.now)}::timestamptz)`;
    for (const [field, want] of Object.entries(c.expected)) {
      body.push(`SELECT is(${call} -> ${q(field)}, ${json(ids(want))}, ${q(`${c.name}: ${field}`)});`);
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
