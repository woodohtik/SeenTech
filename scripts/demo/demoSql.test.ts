import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import { DEMO_ROLES, RESET_TABLES, notes, refusals, seedSql, type Precheck } from './demoSql';
import { TEST_FILE, demoTestSql } from './gen-demo-test';
import { parseArgs } from './seed-demo-shop';

// seen-demo-shop-task.md, phase 1. What the seed does on a shop is tested in the
// database (supabase/tests/demo_shop_seed_test.sql); here, what it never writes.

const T = '0a0b0c0d-0000-4000-8000-000000000001';
const ready: Precheck = {
  found: true, is_test: true, vertical: 'mens_tailoring', owner_uid: 'u', owner_staff: 1, tax_on: true, has_vat: true,
  plan: null, max_staff: null, branches: [{ id: 'b1', main: true }, { id: 'b2', main: false }],
  staff: DEMO_ROLES.map((role) => ({ role, has_account: true, has_pin: false, branch_id: role === 'branch_manager' ? 'b2' : 'b1', active: true })),
  any_pin: false, customers: 0, orders: 0,
};

describe('the shop is read before anything is written', () => {
  test('a shop ready for the demo: no refusal', () => {
    expect(refusals(ready, { reset: false })).toEqual([]);
  });
  test('not a test shop: refused, and only that is said', () => {
    expect(refusals({ ...ready, is_test: false }, { reset: true })).toEqual([expect.stringContaining('is_test')]);
  });
  test('no such shop', () => {
    expect(refusals({ ...ready, found: false }, { reset: true })).toHaveLength(1);
  });
  test('men\'s tailoring only, tax on, a branch', () => {
    expect(refusals({ ...ready, vertical: 'womens_tailoring' }, { reset: false })).toHaveLength(1);
    expect(refusals({ ...ready, tax_on: false }, { reset: false })).toHaveLength(1);
    expect(refusals({ ...ready, branches: [] }, { reset: false })).toHaveLength(1);
  });
  test('a PIN anywhere: refused (Q4)', () => {
    expect(refusals({ ...ready, any_pin: true }, { reset: false })).toEqual([expect.stringContaining('PIN')]);
  });
  test('before the six are added it still runs (the owner does their part), and says what is missing', () => {
    expect(notes(ready)).toEqual([]);
    const ownerOnly = { ...ready, staff: [], branches: [ready.branches[0]] };
    expect(refusals(ownerOnly, { reset: false })).toEqual([]);
    for (const role of DEMO_ROLES) expect(notes(ownerOnly).join(' ')).toContain(role);
    expect(notes(ownerOnly).join(' ')).toContain('فرع ثاني');
    const noAccount = ready.staff.map((s) => (s.role === 'tailor' ? { ...s, has_account: false } : s));
    expect(notes({ ...ready, staff: noAccount }).join(' ')).toContain('حساب دخول');
  });
  test('the branch manager on the cashier\'s branch, or a plan too small for seven: said', () => {
    const same = ready.staff.map((s) => (s.role === 'branch_manager' ? { ...s, branch_id: 'b1' } : s));
    expect(notes({ ...ready, staff: same })).toHaveLength(1);
    expect(notes({ ...ready, max_staff: 2 })).toEqual([expect.stringContaining('2')]);
  });
  test('a shop with data is filled only with --reset', () => {
    expect(refusals({ ...ready, orders: 3 }, { reset: false })).toHaveLength(1);
    expect(refusals({ ...ready, orders: 3 }, { reset: true })).toEqual([]);
  });
});

describe('what the seed never writes', () => {
  const sql = seedSql(T, { reset: true });
  test('no account, password or PIN', () => {
    expect(sql).not.toMatch(/pin_hash\s*=|password|auth\.users|encrypted/i);
  });
  test('no staff row added or deleted, and no role changed', () => {
    expect(sql).not.toMatch(/INSERT INTO public\.staff|DELETE FROM public\.staff/i);
    const sets = [...sql.matchAll(/UPDATE public\.staff SET ([^;]*?)\s+WHERE/gi)].map((m) => m[1]);
    expect(sets.length).toBeGreaterThan(0);
    // Only what Q4 gives: the demo phone, the tailor's cutting and commission.
    for (const set of sets) {
      const cols = [...set.matchAll(/\b([a-z_]+)\s*=/g)].map((m) => m[1]);
      for (const c of cols) expect(['phone', 'can_cut', 'commission_type', 'commission_value']).toContain(c);
    }
  });
  test('no setting: the shop row, branches, roles and templates are never written', () => {
    expect(sql).not.toMatch(/(UPDATE|INSERT INTO|DELETE FROM) public\.(tenants|branches|roles|tenant_[a-z_]*settings|tenant_measurement_fields|tenant_style_[a-z_]+|zatca_[a-z_]+)\b/i);
    for (const t of RESET_TABLES) expect(t).not.toMatch(/^(staff|tenants|branches|roles|zatca_|tenant_(measurement|style|whatsapp|print))/);
  });
  test('every delete is of this shop only', () => {
    // Each one guarded (a table the database lacks is skipped), the shop's id passed as $1 = v_t.
    const deletes = sql.match(/'DELETE FROM public\.[a-z_]+ WHERE [^']+' USING v_t;/g) ?? [];
    expect(deletes).toHaveLength(RESET_TABLES.length);
    for (const d of deletes) expect(d).toMatch(/tenant_id = \$1(::text)?' USING|tenant_id = \$1\)' USING/);
  });
  test('it raises before writing anything if the shop is not a test shop', () => {
    const check = sql.indexOf("RAISE EXCEPTION 'demo: not a test shop");
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(sql.search(/DELETE FROM|INSERT INTO|UPDATE public\.|PERFORM public\./));
  });
  test('without --reset nothing is deleted', () => {
    expect(seedSql(T, { reset: false })).not.toMatch(/DELETE FROM/);
  });
  test('the same SQL each time, so a reset gives the same shop', () => {
    expect(seedSql(T, { reset: true })).toBe(sql);
    expect(sql).not.toMatch(/gen_random_uuid|random\(\)|clock_timestamp/);
  });
  test('the shop id must be an id: nothing else reaches the SQL', () => {
    expect(() => seedSql("x'; drop table orders; --", { reset: false })).toThrow();
  });
});

test('the arguments', () => {
  expect(parseArgs(['--tenant', T.toUpperCase(), '--reset'])).toEqual({ tenant: T, reset: true, projectRef: null, profile: 'training' });
  expect(() => parseArgs([])).toThrow(/usage/);
  expect(() => parseArgs(['--tenant', T, '--project-ref', 'x'])).toThrow();
});

test('the database test is the seed of today (npx tsx scripts/demo/gen-demo-test.ts)', () => {
  expect(fs.readFileSync(TEST_FILE, 'utf8')).toBe(demoTestSql());
});

// CI's database is built from the migrations, and a table made elsewhere (marketplace_orders) is
// not in it: --reset died there on «relation does not exist». A table this database lacks is skipped.
test('--reset skips a table the database does not have', () => {
  const sql = seedSql('00000000-0000-4000-8000-000000000001', { reset: true });
  expect(sql).toContain("IF to_regclass('public.marketplace_orders') IS NOT NULL THEN EXECUTE 'DELETE FROM public.marketplace_orders WHERE tenant_id = $1' USING v_t; END IF;");
  expect(sql).not.toMatch(/^\s*DELETE FROM public\.marketplace_orders/m);
});
