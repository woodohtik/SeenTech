// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, ت18: «صافي المبيعات اليوم» said «ما فيه مبيعات… للمقارنة · نفس اليوم الأسبوع
// الماضي حتى هذه الساعة 0.00» -- two lines' worth, saying the same thing. One line now.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount.toFixed(2)}</span> }));
import { TodayVsLastWeekCard } from './OwnerCards';

afterEach(cleanup);
const reading = (lastWeek: number, change: number | null) => ({ today: { netSales: 160 }, lastWeek: { netSales: lastWeek }, change }) as never;
const detail = () => screen.getByTestId('owner-today-vs-last-week').textContent ?? '';

describe('«صافي المبيعات اليوم»', () => {
  it('a week ago up to this hour: one line, the figure after it', () => {
    render(<TodayVsLastWeekCard reading={reading(120, 33)} />);
    expect(detail()).toContain('home.owner.vs_last_week 120.00');
    expect(detail()).not.toContain('home.owner.no_comparison');
  });
  it('nothing to compare with: «ما فيه مقارنة», alone', () => {
    render(<TodayVsLastWeekCard reading={reading(0, null)} />);
    expect(detail()).toContain('home.owner.no_comparison');
    expect(detail()).not.toContain('home.owner.vs_last_week');
    expect(detail()).not.toContain('·');
  });
});
