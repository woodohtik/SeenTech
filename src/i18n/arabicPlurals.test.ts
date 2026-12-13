import { readFileSync } from 'node:fs';
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, ت16: «4 طلب», «5 من 5 طلب انسلّم», «من 2 عميل». The counters of the home
// page and the reports take the Arabic plural forms (_zero, _one, _two, _few, _many, _other).
const ar = JSON.parse(readFileSync('src/i18n/locales/ar.json', 'utf8'));
const i = i18next.createInstance();
beforeAll(async () => { await i.init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } }); });

describe('Arabic plurals', () => {
  it('orders: one, two, three to ten, eleven and more', () => {
    expect(i.t('home.owner.late_count', { count: 1 })).toBe('طلب واحد');
    expect(i.t('home.owner.late_count', { count: 2 })).toBe('طلبين');
    expect(i.t('home.owner.late_count', { count: 4 })).toBe('4 طلبات');
    expect(i.t('home.owner.ready_count', { count: 11 })).toBe('11 طلب');
    expect(i.t('dashboard.grid.tailoring_desc', { count: 3 })).toBe('3 طلبات قيد التنفيذ');
    expect(i.t('home.weekly.tailor_orders', { name: 'سالم', count: 5 })).toBe('سالم (5 طلبات جاهزة)');
  });
  it('the reports: «5 من 5 طلبات», «من عميلين»', () => {
    expect(i.t('reports.period.on_time_of', { on: 5, n: 5, count: 5 })).toBe('5 من 5 طلبات انسلّم في موعده');
    expect(i.t('reports.period.returning_of', { n: 2, count: 2 })).toBe('من عميلين في الفترة');
    expect(i.t('reports.active_customers_count', { n: 7, count: 7 })).toBe('7 عملاء نشطين');
    expect(i.t('reports.based_on_orders', { n: 1, count: 1 })).toBe('بناءً على طلب واحد');
  });
  it('the reports pass the count, so the form can be chosen', () => {
    const period = readFileSync('src/components/reports/PeriodReadings.tsx', 'utf8');
    expect(period).toContain("t('reports.period.on_time_of', { on: r.on_time.on_time, n: r.on_time.delivered, count: r.on_time.delivered })");
    expect(period).toContain("t('reports.period.returning_of', { n: r.customers.total, count: r.customers.total })");
    expect(readFileSync('src/components/reports/tabs/ReportsFinancialTab.tsx', 'utf8')).toContain('count: nonCancelledOrders.length');
    const staff = readFileSync('src/components/reports/tabs/ReportsStaffTab.tsx', 'utf8');
    expect(staff).toContain('count: customerStats.totalActiveCustomers');
    expect(staff).toContain('count: customer.orderCount');
  });
});
