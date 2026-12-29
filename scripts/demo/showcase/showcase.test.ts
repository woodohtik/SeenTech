/**
 * seen-showcase-shop-task.md, phase 5: the showcase script, without a database.
 * The database side (a real fill, its phase 3 checks, --reset twice) is supabase/tests/showcase_shop_*_test.sql,
 * generated from the same SQL by gen-showcase-test.ts; this file checks the plan for all seven weekdays (the
 * database runs only on the day it is), the refusals, and that the generated tests are up to date.
 */
import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseArgs } from '../seed-demo-shop';
import { RESET_FILE, TEST_FILE, showcaseResetTestSql, showcaseTestSql } from './gen-showcase-test';
import { allPlans, dueDay, eventDay, loadData, STAGES, weekdayOf, type Event } from './plan';
import { showcaseRefusals, showcaseSeedSql, type ShowcasePrecheck } from './showcaseSql';

const T = '5e000000-0000-4000-8000-000000000001';
const data = loadData();
const plans = allPlans(data);
const FRIDAY = 5;

const shop = (over: Partial<ShowcasePrecheck> = {}): ShowcasePrecheck => ({
  found: true, is_test: true, is_showcase: true, vertical: 'mens_tailoring', owner_staff: 1, tax_on: true, has_vat: true,
  tax_type: 'inclusive', strategy: 'centralized', branches: [{ id: 'a', main: true }, { id: 'b', main: false }], staff: [],
  any_pin: false, customers: 0, orders: 0, ...over,
});

describe('the script writes only in a shop marked «محل عرض»', () => {
  test('a shop that is not «محل عرض» is refused, a real shop too', () => {
    expect(showcaseRefusals(shop({ is_showcase: false }), { reset: true })[0]).toMatch(/مو «محل عرض»/);
    expect(showcaseRefusals(shop({ is_test: false, is_showcase: false }), { reset: true })[0]).toMatch(/مو «محل عرض»/);
    expect(showcaseRefusals(shop({ found: false }), { reset: true })[0]).toMatch(/ما لقيت/);
    expect(showcaseRefusals(shop(), { reset: false })).toEqual([]);
  });
  test('and the rest of what the file needs', () => {
    expect(showcaseRefusals(shop({ any_pin: true }), { reset: true }).join()).toMatch(/PIN/);
    expect(showcaseRefusals(shop({ tax_type: 'exclusive' }), { reset: true }).join()).toMatch(/شامل الضريبة/);
    expect(showcaseRefusals(shop({ strategy: 'per_branch' }), { reset: true }).join()).toMatch(/مركزي/);
    expect(showcaseRefusals(shop({ vertical: 'abaya' }), { reset: true }).join()).toMatch(/للخياطة الرجالية/);
    expect(showcaseRefusals(shop({ orders: 3 }), { reset: false }).join()).toMatch(/--reset/);
    expect(showcaseRefusals(shop({ orders: 3 }), { reset: true })).toEqual([]);
  });
  test('the SQL checks again inside its own transaction, before anything', () => {
    const sql = showcaseSeedSql(T, { reset: true });
    const guard = sql.indexOf('is_showcase IS NOT TRUE');
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(sql.indexOf('DELETE FROM'));
  });
  test('never an account, a password, a PIN, a staff row or a setting', () => {
    const sql = showcaseSeedSql(T, { reset: true });
    expect(sql).not.toMatch(/INSERT INTO (public\.)?(staff|roles|branches|tenants)\b/i);
    expect(sql).not.toMatch(/UPDATE (public\.)?(staff|tenants|branches|roles)\b/i);
    expect(sql).not.toMatch(/auth\.users|pin_hash\s*=|password/i);
  });
  test('the customer reads no «ديمو» or «تجربة»', () => {
    const text = JSON.stringify(data) + showcaseSeedSql(T, { reset: false }).replace(/~\* '\([^']*\)'/g, '');
    expect(text).not.toMatch(/ديمو|تجربة|تجريب/);
  });
});

describe('the plan, for each of the seven weekdays', () => {
  const kinds = (p: Event[], kind: string) => p.filter((e) => e[2] === kind);
  test.each([1, 2, 3, 4, 5, 6, 7])('today is weekday %i: every order, nothing on a past Friday', (today) => {
    const p = plans[today];
    expect(kinds(p, 'create').map((e) => Number(e[3])).sort((a, b) => a - b)).toEqual(data.orders.map((o) => o.n).sort((a, b) => a - b));
    for (const e of p) {
      if (e[0] > 0) expect(weekdayOf(today, e[0])).not.toBe(FRIDAY);
    }
    // Oldest first, and each day's minute in order.
    for (let i = 1; i < p.length; i++) {
      expect(p[i][0] < p[i - 1][0] || (p[i][0] === p[i - 1][0] && p[i][1] >= p[i - 1][1])).toBe(true);
    }
  });
  test.each([1, 2, 3, 4, 5, 6, 7])('weekday %i: each order moves through its stages in order, and never before it was made', (today) => {
    const p = plans[today];
    for (const o of data.orders) {
      const made = p.findIndex((e) => e[2] === 'create' && String(e[3]) === String(o.n));
      const stages = p.map((e, i) => [e, i] as const).filter(([e]) => e[2] === 'stage' && String(e[3]) === String(o.n));
      expect(stages.every(([, i]) => i > made)).toBe(true);
      const order = stages.map(([e]) => STAGES.indexOf(e[4] as any));
      expect(order).toEqual([...order].sort((a, b) => a - b));
    }
  });
  test.each([1, 2, 3, 4, 5, 6, 7])('weekday %i: today\'s tills stay open, the cashier\'s last ten closed two a little out', (today) => {
    const p = plans[today];
    expect(kinds(p, 'close').filter((e) => e[0] === 0)).toEqual([]);
    const cashier = kinds(p, 'close').filter((e) => e[3] === 'c').reverse().slice(0, 10);
    expect(cashier.filter((e) => Number(e[4]) !== 0)).toHaveLength(2);
  });
  test('a due date on a Friday moves to Saturday, except an open order due from today when today is Friday', () => {
    // today = Friday: due today stays (the shop is open today), due in 7 days (a Friday) moves.
    expect(dueDay(FRIDAY, 0, true)).toBe(0);
    expect(dueDay(FRIDAY, -7, false)).toBe(-8);
    expect(dueDay(FRIDAY, 7, false)).toBe(6);
    // today = Saturday: yesterday was Friday.
    expect(dueDay(6, 1, true)).toBe(0);
    expect(eventDay(6, 1)).toBe(0);
    expect(eventDay(FRIDAY, 0)).toBe(0);
  });
  test('the offer: 4 orders take it, and 109 (paid in full) does not', () => {
    const sql = showcaseSeedSql(T, { reset: false });
    expect(sql).toMatch(/WHEN \(v_o->>'n'\)::int = 109 THEN jsonb_build_array\(v_offer\)/);
  });
});

test('--profile: training by default, as before; showcase on request', () => {
  expect(parseArgs(['--tenant', T]).profile).toBe('training');
  expect(parseArgs(['--tenant', T, '--profile', 'showcase', '--reset'])).toEqual({ tenant: T, reset: true, projectRef: null, profile: 'showcase' });
  expect(() => parseArgs(['--tenant', T, '--profile', 'demo'])).toThrow(/training or showcase/);
});

test('the generated database tests are up to date', () => {
  expect(fs.readFileSync(TEST_FILE, 'utf8')).toBe(showcaseTestSql());
  expect(fs.readFileSync(RESET_FILE, 'utf8')).toBe(showcaseResetTestSql());
});
