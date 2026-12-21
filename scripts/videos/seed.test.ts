import { describe, expect, it } from 'vitest';
import { GUARD_RANGES_CM } from '../../src/constants/measurementFields';
import { displayUnitToCm } from '../../src/utils/measurementUnits';
import { CASH, CUSTOMERS, MEASURES_IN, OWNER, SHOP, VIDEO_EMAIL, shopSql } from './seed';

// seen-customer-videos-task.md, phase 2: the videos' shop, made up from end to end, and a
// clean-up that can never reach the golden paths' own people on the same local database.

const ids = {
  t: '11111111-1111-4111-8111-111111111111', b: '22222222-2222-4222-8222-222222222222', owner: '33333333-3333-4333-8333-333333333333',
  staff: '44444444-4444-4444-8444-444444444444', fabric: '55555555-5555-4555-8555-555555555555',
  products: ['66666666-6666-4666-8666-666666666666', '77777777-7777-4777-8777-777777777777'] as [string, string],
  customers: ['88888888-8888-4888-8888-888888888881', '88888888-8888-4888-8888-888888888882', '88888888-8888-4888-8888-888888888883'],
  orders: ['99999999-9999-4999-8999-999999999991', '99999999-9999-4999-8999-999999999992', '99999999-9999-4999-8999-999999999993'] as [string, string, string],
};

describe('the videos shop', () => {
  it('removes only its own people: the owner and the sign-ups of videos 1 and 2', () => {
    for (const mine of [OWNER.email, 'videos+1734160000000@golden.test']) expect(VIDEO_EMAIL.test(mine), mine).toBe(true);
    for (const golden of ['owner@golden.test', 'cashier@golden.test', 'setup-one-123@golden.test', 'superadmin@golden.test', 'videos@seentech.io', 'videos+1@gmail.com'])
      expect(VIDEO_EMAIL.test(golden), golden).toBe(false);
  });

  it('starts video 3\'s shop without stock, so «أكمل إعداد حسابك» has a step left to show', () => {
    const bare = shopSql(ids, true, false);
    expect(bare).not.toMatch(/INSERT INTO public\.(inventory_items|branch_inventory)/);
    expect(bare).not.toMatch(/'fabric_id', f/);
    expect(shopSql(ids, true)).toMatch(/INSERT INTO public\.inventory_items/);
  });
  it('has the ready order due today, so «طلبات اليوم» in video 3 opens on something (the others later)', () => {
    const days = [...shopSql(ids, true).matchAll(/'delivery_date', \(now\(\) \+ interval '(\d+) days'\)/g)].map((m) => Number(m[1]));
    expect(days).toEqual([4, 5, 0]);
  });
  // seen-customer-videos-fix-task.md (ف2): inches, as a shop is by default and as the videos say.
  it('measures in inches, as a new shop does (tenants.measurement_unit DEFAULT \'inch\')', () => {
    const sql = shopSql(ids, true);
    expect(sql).toMatch(/measurement_unit\)[\s\S]*?'inch'\);/);
    expect(sql).not.toMatch(/'cm'\);/);
  });
  it('the three customers\' thobes are real inches (58, 18.5, 46...), stored in cm as the app stores them, all in the guard\'s ranges', () => {
    expect(MEASURES_IN).toHaveLength(3);
    expect(MEASURES_IN[0]).toMatchObject({ length: 58, shoulder: 18.5, sleeve: 24, chest: 46, neck: 16 });
    const sql = shopSql(ids, true);
    for (const m of MEASURES_IN) for (const [field, inches] of Object.entries(m)) {
      const cm = displayUnitToCm(inches, 'inch');
      const range = GUARD_RANGES_CM[field];
      expect(range, field).toBeDefined();
      expect(cm, `${field} ${inches} in`).toBeGreaterThanOrEqual(range.min);
      expect(cm, `${field} ${inches} in`).toBeLessThanOrEqual(range.max);
      expect(sql, `${field} ${inches} in = ${cm} cm`).toContain(`'${field}', ${cm}`);
    }
  });
  it('the owner is past the tour, as the bar «أكمل إعداد حسابك» waits for (staff.has_seen_onboarding)', () => {
    expect(shopSql(ids, true)).toMatch(/INSERT INTO public\.staff \([^)]*has_seen_onboarding\)[\s\S]*?, true\);/);
  });
  it('compares users.id as the text it is (users.id is text, the owner variable a uuid)', () => {
    expect(shopSql(ids, true)).toMatch(/FROM public\.users WHERE [^;]*id <> u_owner::text;/);
  });
  it('is made up: 05500001xx phones, a VAT number that starts and ends with 3', () => {
    for (const c of CUSTOMERS) expect(c.phone).toMatch(/^05500001\d\d$/);
    expect(SHOP.phone).toMatch(/^05500001\d\d$/);
    expect(SHOP.vat).toMatch(/^3\d{13}3$/);
  });

  it('keeps the shift open for the deposits of videos 5 and 6, and closed for video 7 to open', () => {
    expect(shopSql(ids, true)).not.toMatch(/close_shift/);
    expect(shopSql(ids, false)).toMatch(/public\.close_shift\(/);
    expect(CASH.opening - CASH.withdrawal).toBe(180);
  });

  it('is a men\'s shop of today: no selling screen, VAT 15% included, three orders at cutting, sewing and ready', () => {
    const sql = shopSql(ids, true);
    expect(sql).toContain("jsonb_build_array('orders', 'inventory', 'invoicing', 'customers')"); // enabled_modules is jsonb
    expect(sql).toContain("'tailoringTaxType', 'inclusive'");
    expect([...sql.matchAll(/update_order_status\(o\[\d\], '(\w+)'/g)].map((m) => m[1])).toEqual(['cutting', 'sewing', 'ready']);
    expect(sql).toContain("owner_email ~ '^videos[+-][^@]*@golden\\.test$'");
  });
});
