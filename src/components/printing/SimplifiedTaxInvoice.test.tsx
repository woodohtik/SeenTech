// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// react-barcode draws on a canvas, which jsdom lacks: an svg stands in.
vi.mock('react-barcode', () => ({ default: ({ value }: { value: string }) => <svg data-barcode={value} /> }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, d?: any) => (typeof d === 'string' ? d : k), i18n: { language: 'ar' } }),
}));

import SimplifiedTaxInvoice from './SimplifiedTaxInvoice';

// seen-readiness-fixes-task.md P3.2 (RELIABILITY-02): an offline sale with no
// reserved invoice number prints a provisional receipt -- never a tax invoice.
const props = {
  invoiceNumber: 'INV-501',
  issueDate: '2026-11-22T10:15:30.000Z',
  paymentMethod: 'نقداً',
  seller: { name: 'مشغل', vatNumber: '300000000000003', address: 'الرياض' },
  customerName: 'عميل',
  items: [{ id: 1, name: 'ثوب', quantity: 1, unitPrice: 115 }],
  totals: { subtotal: 100, vatAmount: 15, grandTotal: 115 },
  hidePrintButton: true,
} as any;

afterEach(cleanup);

const svgCount = (c: HTMLElement) => c.querySelectorAll('svg').length;

test('a provisional receipt says it is not a tax invoice and has no QR; a tax invoice has both', () => {
  const invoice = render(<SimplifiedTaxInvoice {...props} />);
  expect(screen.getByText('فاتورة ضريبية مبسطة')).toBeTruthy();
  const withQr = svgCount(invoice.container);
  cleanup();
  const receipt = render(<SimplifiedTaxInvoice {...props} provisional />);
  expect(screen.getByText('إيصال مؤقت — ليس فاتورة ضريبية')).toBeTruthy();
  expect(screen.queryByText('فاتورة ضريبية مبسطة')).toBeNull();
  expect(svgCount(receipt.container)).toBe(withQr - 1); // the QR is the one gone
});

// P6 (MONEY-21): the printed line total agrees with the server's total --
// a line priced before VAT is not printed as if VAT were inside it.
test('a line priced before VAT prints with its VAT, under the same total', () => {
  const { container } = render(
    <SimplifiedTaxInvoice
      {...props}
      items={[{ id: 1, name: 'ثوب', quantity: 1, unitPrice: 100 }]}
      totals={{ subtotal: 100, discount: 0, taxableAmount: 100, vatAmount: 15, grandTotal: 115 }}
    />,
  );
  const text = container.textContent || '';
  expect(text).toContain('115.00');
  expect(text).not.toContain('86.96'); // 100 / 1.15: the old "VAT is inside" reading of the line
});

test('a line priced with VAT inside still prints as it did', () => {
  const { container } = render(<SimplifiedTaxInvoice {...props} />); // 115, totals 100 / 15 / 115
  const text = container.textContent || '';
  expect(text).toContain('115.00');
  expect(text).not.toContain('132.25'); // 115 * 1.15
});

// P6 (ZATCA-16): layout settings kept in the browser do not change who the
// seller is on the printed tax invoice.
test("the printed VAT number and name are the shop's official ones, whatever the browser's layout settings say", () => {
  localStorage.setItem('pos_invoice_settings', JSON.stringify({ header: { facilityName: 'اسم مزوّر', taxId: '399999999900003', address: 'عنوان آخر' } }));
  try {
    const { container } = render(<SimplifiedTaxInvoice {...props} />);
    const text = container.textContent || '';
    expect(text).toContain('300000000000003');
    expect(text).not.toContain('399999999900003');
    expect(text).not.toContain('اسم مزوّر');
  } finally {
    localStorage.removeItem('pos_invoice_settings');
  }
});

// seen-merchant-trial-test-2026-11-26.md: the number read "INV-23#" -- the
// mark landed on the wrong side in the Arabic line. Isolated as left-to-right.
test('the invoice number reads left-to-right, the mark before it', () => {
  const { container } = render(<SimplifiedTaxInvoice {...props} />);
  const number = Array.from(container.querySelectorAll('bdi')).find((el) => el.textContent?.includes('INV-501'));
  expect(number, 'the number sits in its own left-to-right island').toBeTruthy();
  expect(number!.getAttribute('dir')).toBe('ltr');
  expect(number!.textContent).toBe('#INV-501');
});

// seen-full-live-test-2026-12-13-task.md, the staging trial of م1: «نقدي 50.00 + شبكة 100.00 / Cash 50.00 + Card 100.00»
// in one run of text came out scrambled (the Arabic, the figures and the English mixed). Each language is isolated.
test('the payment line: the Arabic and the English each in its own direction', () => {
  const { container } = render(<SimplifiedTaxInvoice {...props} paymentMethod="نقدي 50.00 + شبكة 100.00" paymentMethodEn="Cash 50.00 + Card 100.00" />);
  const ar = container.querySelector('bdi[dir="rtl"][data-pay-ar]')!;
  const en = container.querySelector('bdi[dir="ltr"][data-pay-en]')!;
  expect(ar.textContent).toBe('نقدي 50.00 + شبكة 100.00');
  expect(en.textContent).toBe('Cash 50.00 + Card 100.00');
  // On staging the 80mm column broke «Cash 50.00 + Card» from its «100.00»: a line breaks only at « / ».
  expect(ar.className).toMatch(/\bwhitespace-nowrap\b/);
  expect(en.className).toMatch(/\bwhitespace-nowrap\b/);
});
