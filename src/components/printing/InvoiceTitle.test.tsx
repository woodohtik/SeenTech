// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { InvoiceTitle } from './InvoiceTitle';

// seen-simplified-invoice-no-trn-task.md, phase 3: the four kinds.
const text = (kind: any, vatNumber: string) => render(<InvoiceTitle kind={kind} vatNumber={vatNumber} />).container.textContent ?? '';

describe('InvoiceTitle', () => {
  test('tax: the simplified tax invoice with its number', () => {
    const t = text('tax', '300000000000003');
    expect(t).toContain('فاتورة ضريبية مبسطة');
    expect(t).toContain('الرقم الضريبي:');
    expect(t).toContain('300000000000003');
  });
  test('tax_no_trn: the same title, «الرقم الضريبي:» and nothing after it', () => {
    const { container } = render(<InvoiceTitle kind="tax_no_trn" vatNumber="" />);
    const t = container.textContent ?? '';
    expect(t).toContain('فاتورة ضريبية مبسطة');
    expect(t).toContain('Simplified Tax Invoice');
    expect(t).toContain('الرقم الضريبي:');
    expect(t).not.toMatch(/\d/);
    expect(t).not.toContain('—');
    expect(t).not.toContain('-');
    expect(container.querySelector('[data-testid="vat-number-blank"]')).not.toBeNull();
  });
  test('tax_no_trn never prints a number handed to it by mistake', () => {
    expect(text('tax_no_trn', '000000000000000')).not.toContain('000000000000000');
  });
  test('receipt: no tax title, no VAT number line', () => {
    const t = text('receipt', '300000000000003');
    expect(t).toContain('إيصال');
    expect(t).not.toContain('ضريبية');
    expect(t).not.toContain('الرقم الضريبي');
  });
  test('provisional: not a tax invoice', () => {
    expect(text('provisional', '')).toContain('ليس فاتورة ضريبية');
  });
});
