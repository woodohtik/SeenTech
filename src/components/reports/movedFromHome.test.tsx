// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('react-router-dom', () => ({ Link: ({ to, children, ...rest }: any) => <a href={to} {...rest}>{children}</a> }));

import { CustomerTotals } from './CustomerTotals';
import { latestOrders, RecentOrders } from './RecentOrders';

const t = ((k: string) => k) as any;
const src = (f: string) => readFileSync(`src/components/reports/${f}`, 'utf8');

/**
 * seen-role-readings-gaps-task.md, Q2: what left the owner's «الرئيسية» is in
 * the reports, nothing deleted -- each number on its tab.
 */
describe('the numbers moved from «الرئيسية» to the reports', () => {
  it('«الموظفين والعملاء»: every customer, the active ones, the retention rate', () => {
    expect(src('tabs/ReportsStaffTab.tsx')).toContain('<CustomerTotals');
    render(<CustomerTotals t={t} total={53} active={12} retentionRate={25} />);
    const box = screen.getByTestId('report-customer-totals').textContent!;
    for (const s of ['dashboard.total_customers', '53', 'dashboard.active_customers', '12', 'dashboard.customer_retention', '25.0%']) expect(box).toContain(s);
  });

  it('«تقارير الطلبات»: the average completion time, the status distribution, the latest orders', () => {
    const tab = src('tabs/ReportsOrdersTab.tsx');
    expect(tab).toContain("t('reports.completion_time'");
    expect(tab).toContain("t('reports.current_order_statuses')");
    expect(tab).toContain('<RecentOrders');
  });

  it('«تقارير المخزون»: the stock alerts', () => {
    expect(src('tabs/ReportsInventoryTab.tsx')).toContain("t('reports.low_stock_alerts'");
  });

  it('«المالية»: the orders past their payment date', () => {
    expect(src('tabs/ReportsFinancialTab.tsx')).toContain('<OverdueOrdersCard />');
  });

  it('the latest orders: five, newest first', () => {
    const orders = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `o${n}`, orderNumber: n, customerName: `c${n}`, orderDate: `2026-12-0${n}T10:00:00Z`, status: 'sewing', totalAmount: n * 10 })) as any;
    expect(latestOrders(orders).map((o) => o.id)).toEqual(['o6', 'o5', 'o4', 'o3', 'o2']);
    render(<RecentOrders t={t} orders={orders} stages={[]} lang="ar" />);
    expect(screen.getByTestId('report-recent-orders').querySelectorAll('li')).toHaveLength(5);
  });
});
