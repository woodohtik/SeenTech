// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-open-verticals-task.md, wave 1 (fabric stores items 2 and 5): a
// cloth's rolls, what is left of each, a roll recorded, a label per roll.
vi.mock('react-barcode', () => ({ default: ({ value }: { value: string }) => <svg data-barcode={value} /> }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => (o && o.count != null ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn(), error: vi.fn() }) }));
vi.mock('../../services/variantService', () => ({ listVariants: vi.fn(async () => []) }));
vi.mock('../../utils/labelPrint', () => ({ printLabels: vi.fn(async () => true), readLabelSize: () => '50x30' }));
const rpc = vi.fn(async () => ({ data: 'r3', error: null }));
const rows = [
  { id: 'r1', barcode: '2000000000017', variant_id: null, original_meters: 50, remaining_meters: 0, received_at: '2026-11-01' },
  { id: 'r2', barcode: '2000000000024', variant_id: null, original_meters: 50, remaining_meters: 37, received_at: '2026-11-02' },
];
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: rows, error: null }) }) }) }),
    rpc: (...a: any[]) => rpc(...(a as [])),
  },
}));

import { StockRollsDialog } from './StockRollsDialog';

afterEach(cleanup);

describe('StockRollsDialog', () => {
  it('the open rolls with what is left, a label for each; a finished roll hidden', async () => {
    render(<StockRollsDialog item={{ id: 'i1', name: 'كتان', pricePerUnit: 20 }} currency="ر.س" canEdit onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('inventory.labels.print:1')).toBeTruthy());
    expect(screen.getByText('37 / 50 inventory.rolls.meters_short')).toBeTruthy();
    expect(screen.queryByText('0 / 50 inventory.rolls.meters_short')).toBeNull();
    expect(document.querySelector('[data-barcode="2000000000024"]')).toBeTruthy();
  });

  it('records a roll already in stock', async () => {
    render(<StockRollsDialog item={{ id: 'i1', name: 'كتان', pricePerUnit: 20 }} currency="ر.س" canEdit onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('inventory.labels.print:1')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('inventory.rolls.length'), { target: { value: '25' } });
    fireEvent.click(screen.getByText('inventory.rolls.add'));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('add_stock_roll', { p_item_id: 'i1', p_variant_id: null, p_meters: 25 }));
  });
  // seen-order-speed-number-fields-task.md, phase 3 (batch 3): a NumberField -- text, and Arabic digits are numbers.
  it('a roll of ٢٥ metres is 25', async () => {
    render(<StockRollsDialog item={{ id: 'i1', name: 'كتان', pricePerUnit: 20 }} currency="ر.س" canEdit onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText('inventory.labels.print:1')).toBeTruthy());
    const box = screen.getByLabelText('inventory.rolls.length') as HTMLInputElement;
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '٢٥' } });
    expect(box.value).toBe('25');
    fireEvent.click(screen.getByText('inventory.rolls.add'));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('add_stock_roll', { p_item_id: 'i1', p_variant_id: null, p_meters: 25 }));
  });
});
