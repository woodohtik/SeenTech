import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: vi.fn() }));
import { attentionItems, VAT_REMINDER_DAYS, type RawAttention } from './attentionReadings';

// seen-reports-by-role-study.md, phase 6a/6c: the owner's «يحتاج انتباهك».
const raw: RawAttention = {
  from: '2026-12-06', to: '2026-12-06',
  cash: { limit: 10, flagged: [{ shift_id: 's1', staff_id: 'k1', staff_name: 'Cashier A', day: '2026-12-06', difference: -15 }], by_cashier: [] },
  discounts: { limit_pct: 20, big: [{ order_id: 'o1', order_number: 7, staff_id: 'k1', staff_name: 'Cashier A', discount: 30, pct: 23.1 }], by_staff: [] },
  returns: { count: 2, total: 46 },
  alterations: [{ order_id: 'o4', order_number: 4, tailor_id: 't2', tailor_name: 'Tailor B', reason: 'الكم طويل' }],
  tailors_ready: [],
};
const due = (daysLeft: number) => ({ quarter: 4, year: 2026, deadline: '2027-01-31', daysLeft }) as never;

describe("the owner's «يحتاج انتباهك»", () => {
  it('lists the red closing, the big discount, the returns and the alteration, in that order', () => {
    expect(attentionItems(raw, null).map((i) => i.kind)).toEqual(['cash', 'discount', 'returns', 'alteration']);
    expect(attentionItems(raw, null)[0]).toMatchObject({ staffName: 'Cashier A', difference: -15 });
  });

  it('puts the tax return first from ten days before its deadline', () => {
    expect(attentionItems(raw, { due: due(VAT_REMINDER_DAYS), enabled: true })[0].kind).toBe('vat');
    expect(attentionItems(raw, { due: due(VAT_REMINDER_DAYS + 1), enabled: true })[0].kind).toBe('cash');
  });

  it('no tax return for a shop without VAT', () => {
    expect(attentionItems(raw, { due: due(3), enabled: false }).some((i) => i.kind === 'vat')).toBe(false);
  });

  it('a quiet day has nothing on it', () => {
    const quiet = { ...raw, cash: { ...raw.cash, flagged: [] }, discounts: { ...raw.discounts, big: [] }, returns: { count: 0, total: 0 }, alterations: [] };
    expect(attentionItems(quiet, null)).toEqual([]);
  });
});
