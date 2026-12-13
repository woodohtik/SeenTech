import { describe, expect, it, vi } from 'vitest';
import ar from '../../i18n/locales/ar.json';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: () => null }));

import { planPriceText } from './DashboardFinancials';

// The plan's price from the plans table, in Arabic (seen-superadmin-audit-2026-12-10-task.md, phase 1):
// no «Price: / Mo», no fixed «599».
const console_ = (ar as unknown as { saas: { console: Record<string, string> } }).saas.console;
const t = (k: string, o?: Record<string, unknown>) =>
  console_[k.replace('saas.console.', '')].replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(o?.[n]));

describe('a plan price, in words', () => {
  it('a yearly plan with its monthly share', () => {
    expect(planPriceText({ price: 999, billingPeriod: 'year' }, t)).toBe('999 ريال / سنة (83.25 شهرياً)');
  });
  it('a monthly plan', () => {
    expect(planPriceText({ price: 99, billingPeriod: 'month' }, t)).toBe('99 ريال / شهر');
  });
  it('a free plan', () => {
    expect(planPriceText({ price: 0, billingPeriod: 'year' }, t)).toBe('مجانية');
  });
});
