// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}:${o.n}` : k), i18n: { language: 'ar' } }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));

import { ProfitMarginCard } from './OwnerCards';

afterEach(cleanup);
const pl = (o: Record<string, unknown>) => ({ netSalesExclVat: 1246.09, cogs: 0, grossProfit: 1246.09, grossMargin: 100, operatingExpenses: 0, netProfit: 1246.09, netMargin: 100, ...o }) as any;
const card = (p: any) => render(<MemoryRouter><ProfitMarginCard pl={p} /></MemoryRouter>);

// seen-full-live-test-2026-12-13-task.md, م2 (ق3).
describe('«هامش الربح التقديري للشهر»', () => {
  it('no cost recorded: never «100%», «ما ينحسب: ما فيه تكلفة مسجّلة» and a link to the purchase prices', () => {
    card(pl({ costCoverage: 0 }));
    const el = screen.getByTestId('owner-profit-margin');
    expect(el.textContent).not.toContain('100');
    expect(el.textContent).toContain('home.owner.profit_no_cost');
    expect(screen.getByRole('link', { name: 'home.owner.profit_add_costs' }).getAttribute('href')).toBe('/suppliers');
  });
  it('the purchase-prices link is a 24px target, not a 14px line of text (the layout guard\'s target-under-24)', () => {
    card(pl({ costCoverage: 0 }));
    const link = screen.getByRole('link', { name: 'home.owner.profit_add_costs' });
    expect(link.className).toMatch(/\binline-flex\b/);
    expect(link.className).toMatch(/\bmin-h-6\b/);
  });
  it('cost for part of the sales: the figure, with «تقديري: X% من المبيعات لها تكلفة»', () => {
    card(pl({ cogs: 300, netProfit: 946.09, netMargin: 75.9, costCoverage: 40 }));
    const el = screen.getByTestId('owner-profit-margin');
    expect(el.textContent).toContain('75.9%');
    expect(el.textContent).toContain('home.owner.profit_partial_cost:40');
  });
  it('every sale has a cost: the figure and the usual note', () => {
    card(pl({ cogs: 300, netProfit: 946.09, netMargin: 75.9, costCoverage: 100 }));
    expect(screen.getByTestId('owner-profit-margin').textContent).toContain('home.owner.profit_note');
  });
});
