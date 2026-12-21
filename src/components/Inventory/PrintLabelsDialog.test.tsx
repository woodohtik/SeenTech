// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-open-verticals-task.md, wave 1 (fabric stores item 5): labels for a
// product's colours, each with its own barcode and price.
vi.mock('react-barcode', () => ({ default: ({ value }: { value: string }) => <svg data-barcode={value} /> }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => (o && o.count != null ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: vi.fn() }) }));
vi.mock('../../services/variantService', () => ({
  listVariants: vi.fn(async () => [
    { id: 'v1', name: 'أزرق', barcode: '2000000000024', priceAdjustment: 0, priceOverride: 35 },
    { id: 'v2', name: 'أحمر', barcode: '', priceAdjustment: 0, priceOverride: null },
  ]),
}));
const printLabels = vi.fn(async () => true);
vi.mock('../../utils/labelPrint', () => ({
  printLabels: (...a: any[]) => printLabels(...(a as [])),
  readLabelSize: () => '50x30',
  saveLabelSize: vi.fn(),
}));

import { PrintLabelsDialog } from './PrintLabelsDialog';

afterEach(cleanup);

describe('PrintLabelsDialog', () => {
  it('a label per colour by default, with its barcode and price; a missing barcode is said', async () => {
    render(<PrintLabelsDialog item={{ id: 'i1', name: 'كتان', pricePerUnit: 30, barcode: '2000000000017' }} perMeter currency="ر.س" onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('inventory.labels.print:2')).toBeTruthy());
    expect(document.querySelector('[data-barcode="2000000000024"]')).toBeTruthy();
    expect(screen.getByText(/35 ر.س \/ inventory.labels.per_meter/)).toBeTruthy();
    expect(screen.getByText('inventory.labels.missing_barcode')).toBeTruthy();
  });

  it('prints what the preview shows, at the chosen size', async () => {
    render(<PrintLabelsDialog item={{ id: 'i1', name: 'كتان', pricePerUnit: 30, barcode: '2000000000017' }} perMeter={false} currency="ر.س" onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('inventory.labels.print:2')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('أحمر'), { target: { value: '0' } });
    fireEvent.click(screen.getAllByRole('button', { pressed: false })[0]);
    fireEvent.click(screen.getByText('inventory.labels.print:1'));
    await waitFor(() => expect(printLabels).toHaveBeenCalledTimes(1));
    const [html, size, dir] = printLabels.mock.calls[0] as any[];
    expect(html).toContain('data-barcode="2000000000024"');
    expect(html).not.toContain('أحمر');
    expect(size).toBe('40x25');
    expect(dir).toBe('rtl');
  });
  // seen-order-speed-number-fields-task.md, phase 3 (batch 3): a NumberField -- text, and Arabic digits are numbers.
  it('the count is a text field; ٣ typed is 3', async () => {
    render(<PrintLabelsDialog item={{ id: 'i1', name: 'كتان', pricePerUnit: 30, barcode: '2000000000017' }} perMeter={false} currency="ر.س" onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('inventory.labels.print:2')).toBeTruthy());
    const box = screen.getByLabelText('أحمر') as HTMLInputElement;
    expect(box.type).toBe('text');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '٣' } });
    expect(box.value).toBe('3');
    await waitFor(() => expect(screen.getByText('inventory.labels.print:4')).toBeTruthy());
  });
});
