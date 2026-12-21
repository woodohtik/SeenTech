// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-readiness-fixes-task.md P4 (UX-14): the public invoice shows the
// order's own tax rate and the invoice's own QR, and a shop that is not
// tax-registered issues a receipt.
// seen-simplified-invoice-no-trn-task.md (the founder, 10 December): the API sends
// isTaxEnabled and the number; without a number the link is still the simplified
// tax invoice (Q5), «الرقم الضريبي» empty; only a shop that turned tax off shows «إيصال».
vi.mock('react-router-dom', () => ({ useParams: () => ({ id: 'o1' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }), localeOf: () => 'ar-SA-u-ca-gregory-nu-latn' }));
vi.mock('../components/CurrencySymbol', () => ({ CurrencySymbol: () => null }));

import PublicInvoice from './PublicInvoice';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const answer = (tenant: any, invoice: any, order: any = {}) => vi.spyOn(global, 'fetch').mockResolvedValueOnce({
  ok: true,
  json: async () => ({
    order: { orderNumber: 7, orderDate: '2026-11-22T08:00:00Z', totalAmount: 105, vatAmount: 5, taxRatePercent: 5, items: [], ...order },
    invoice, tenant, customer: null,
  }),
} as any);

test('a registered shop: its rate (not a printed 15%) and its invoice QR', async () => {
  answer({ storeName: 'مشغل', vatNumber: '300000000000003', isTaxEnabled: true }, { invoiceNumber: 'INV-7', qr: 'AQRBQkNE' });
  const { container } = render(<PublicInvoice />);
  expect(await screen.findByText('فاتورة ضريبية مبسطة')).toBeTruthy();
  expect(screen.getByText('ضريبة القيمة المضافة (5%):')).toBeTruthy();
  expect(screen.queryByText(/\(15%\)/)).toBeNull();
  expect(container.querySelectorAll('svg').length).toBeGreaterThan(0);
});

test('a shop that turned tax off issues a receipt with no tax line and no QR', async () => {
  answer({ storeName: 'مشغل', vatNumber: null, isTaxEnabled: false }, null, { totalAmount: 100, vatAmount: 0, taxRatePercent: 0 });
  render(<PublicInvoice />);
  expect(await screen.findByText('إيصال')).toBeTruthy();
  expect(screen.queryByText('فاتورة ضريبية مبسطة')).toBeNull();
  expect(screen.queryByText(/ضريبة القيمة المضافة/)).toBeNull();
});

test('tax on without a VAT number: the simplified tax invoice, the tax, the QR, the number empty', async () => {
  answer({ storeName: 'مشغل', vatNumber: null, isTaxEnabled: true }, { invoiceNumber: 'INV-8', qr: null },
    { totalAmount: 115, vatAmount: 15, taxRatePercent: 15 });
  const { container } = render(<PublicInvoice />);
  expect(await screen.findByText('فاتورة ضريبية مبسطة')).toBeTruthy();
  expect(screen.getByText('ضريبة القيمة المضافة (15%):')).toBeTruthy();
  const vatLine = container.querySelector('[data-vat-number-line]');
  expect(vatLine?.textContent).toContain('الرقم الضريبي');
  expect(vatLine?.textContent).not.toMatch(/\d/);
  expect(container.textContent).not.toContain('000000000000000');
  expect(container.querySelectorAll('svg').length).toBeGreaterThan(0);
});

// seen-full-live-test-2026-12-13-task.md, م1: the customer's link says every way it was paid, as the printed invoice does.
// seen-split-payment-task.md (the founder, 15 December): the ways' names only, «شبكة» printed «شبكة خارجية».
test('paid 50 cash then 100 by card: the link says both ways, without amounts', async () => {
  answer({ storeName: 'مشغل', vatNumber: null, isTaxEnabled: true }, { invoiceNumber: 'INV-162', qr: null },
    { totalAmount: 150, vatAmount: 19.57, taxRatePercent: 15, payments: [{ method: 'cash', amount: 50 }, { method: 'network', amount: 100 }] });
  const { container } = render(<PublicInvoice />);
  await screen.findByText('فاتورة ضريبية مبسطة');
  const line = container.querySelector('[data-payment-line]');
  expect(line?.textContent).toContain('common.payment_methods.cash + common.payment_methods.network_printed');
  expect(line?.textContent).toContain('Cash + Card');
  expect(line?.textContent).not.toMatch(/50\.00|100\.00/);
});

test('nothing paid yet: no payment line', async () => {
  answer({ storeName: 'مشغل', vatNumber: null, isTaxEnabled: false }, null, { totalAmount: 100, vatAmount: 0, taxRatePercent: 0, payments: [] });
  const { container } = render(<PublicInvoice />);
  await screen.findByText('إيصال');
  expect(container.querySelector('[data-payment-line]')).toBeNull();
});
