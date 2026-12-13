// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, ت9: «حركة الدرج النقدية» and «إغلاق الوردية» were in the page's header and
// again in the shift card; «الورديات» was the tab and its first chip. The buttons stay in the header only, the chip is
// «الوردية الحالية», and a tab with one section shows no chips.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../ShiftManager', () => ({ default: () => null }));
vi.mock('../DateTimeDisplay', () => ({ default: () => null }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount}</span> }));
vi.mock('./SalesAssistantButton', () => ({ default: () => null }));

import ShiftTabPanel from './ShiftTabPanel';
import SalesTabBar from './SalesTabBar';

afterEach(cleanup);
const shift = { id: 's1', staffName: 'منير', startTime: '2026-12-13T08:00:00Z', openingBalance: 100 } as never;

it('the open shift card shows the shift, with no buttons of its own', () => {
  render(<ShiftTabPanel tenantId="t1" shift={shift} onShiftOpen={() => {}} />);
  expect(screen.getByText('sales.current_shift')).toBeTruthy();
  expect(screen.queryByText('sales.cash_operations')).toBeNull();
  expect(screen.queryByText('sales.close_shift')).toBeNull();
});

it('under «الورديات», the chips are «الوردية الحالية» and «سجل الورديات»', () => {
  render(<SalesTabBar tabs={['shifts', 'invoices']} tab="shifts" subTab="shifts_main" onTab={() => {}} onSubTab={() => {}} />);
  expect(screen.getAllByText('sales.shifts')).toHaveLength(1);
  expect(screen.getByText('sales.current_shift')).toBeTruthy();
  expect(screen.getByText('sales.shifts_record')).toBeTruthy();
});
