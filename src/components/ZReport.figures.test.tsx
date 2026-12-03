// @vitest-environment jsdom
/**
 * seen-live-audit-round4-2026-12-03-task.md, M2, M3 and N4 on the screen: the
 * shift that sold 60, took it back and collected 300 for a tailoring order,
 * in a shop not registered for VAT.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));
vi.mock('../lib/invoiceLayout', () => ({ useInvoiceLayout: () => ({ shopTaxEnabled: false }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn() }) }));
vi.mock('./Branding', () => ({ default: () => null }));

import ZReport from './ZReport';

afterEach(cleanup);

const shift = {
  id: 'ef37fe8f-0000-0000-0000-000000000000', tenantId: 't', staffName: 'محل', startTime: '2026-12-01T22:29:00Z',
  endTime: '2026-12-03T12:56:00Z', openingBalance: 0, actualCash: 290, expectedCash: 300, discrepancy: -10, type: 'shift' as const,
  totals: { cash: 360, card: 0, bank_transfer: 0, credit: 0, cashReturns: 60, totalReturns: 60, returnCount: 1, expenses: 0,
    totalDeposits: 0, taxes: 0, totalSales: 60, grossSales: 60, discounts: 0, orderCollections: 300 },
};

describe('the shift report', () => {
  it('shows net sales after returns, the order payments, and no VAT or English subtitle for an unregistered shop', () => {
    const { container } = render(<ZReport data={shift} />);
    const text = container.textContent || '';
    expect(screen.getByTestId('z-order-collections').textContent).toContain('z_report.order_collections');
    expect(screen.getByTestId('z-order-collections').textContent).toContain('300');
    expect(text).toContain('z_report.returns_line');
    expect(text).not.toContain('z_report.vat_15');
    expect(text).not.toContain('Z-REPORT');
  });
});
