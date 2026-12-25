// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useFirstOrderGuideForm } from './useFirstOrderGuideForm';
import { openGuideTab, resetGuideForm, useGuideSnapshot } from './guideState';

// seen-first-order-guide-task.md, plan 3: TailoringOrderForm tells the guide where the order is.
const base = {
  customer: false, line: { garmentType: 'ثوب', fabric: '', price: 0 }, measures: {}, shown: true, set: 'thobe',
  missing: () => [] as string[], date: '', saved: false, setTab: vi.fn(),
};

describe('useFirstOrderGuideForm', () => {
  afterEach(() => { cleanup(); resetGuideForm(); });

  it('reports the order as the guide reads it, and nothing once the form closes', () => {
    const { result: snap } = renderHook(() => useGuideSnapshot());
    const { rerender, unmount } = renderHook((p: typeof base) => useFirstOrderGuideForm(p), { initialProps: base });
    expect(snap.current.form).toMatchObject({ customer: false, garment: true, fabric: false, measured: false, price: false, date: false });
    rerender({ ...base, customer: true, line: { garmentType: 'ثوب', fabric: 'custom', price: 250 }, date: '2027-01-10', measures: { length: 140, collarType: 'classic' } });
    expect(snap.current.form).toMatchObject({ customer: true, fabric: true, measured: true, price: true, date: true });
    unmount();
    expect(snap.current.form).toBeNull();
  });

  it('a preference alone is no measurement; the required ones counted', () => {
    const { result: snap } = renderHook(() => useGuideSnapshot());
    const missing = (v: unknown) => ((v as Record<string, unknown>)?.length ? [] : ['الطول']);
    renderHook(() => useFirstOrderGuideForm({ ...base, measures: { collarType: 'classic' }, missing }));
    expect(snap.current.form).toMatchObject({ measured: false, measuresRequired: true, measuresMissing: 1 });
  });

  it('the saved order is kept for the guide after the form goes; the phone\'s tab opens through it', () => {
    const setTab = vi.fn();
    const { result: snap } = renderHook(() => useGuideSnapshot());
    const { unmount } = renderHook(() => useFirstOrderGuideForm({ ...base, saved: true, setTab }));
    openGuideTab('pay');
    expect(setTab).toHaveBeenCalledWith('pay');
    unmount();
    expect(snap.current.saved).toBe(true);
  });
});

describe('the order\'s page, wired to the guide', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

  it('TailoringOrderForm reports its customer, first piece, measurements, date, save and tabs', () => {
    const src = read('TailoringOrderForm.tsx');
    expect(src).toMatch(/useFirstOrderGuideForm\(\{[^}]*customer: !!selectedCustomer/);
    expect(src).toMatch(/useFirstOrderGuideForm\(\{[^\n]*line: watchItems\[0\][^\n]*saved: !!savedOrder[^\n]*setTab \}\)/);
  });

  it('the price and the delivery date carry the places the guide points at', () => {
    expect(read('orders/form/OrderPieceCard.tsx')).toMatch(/<div data-order-price=""/);
    expect(read('orders/form/OrderInlinePage.tsx')).toMatch(/data-order-date=\{date \? '' : undefined\}/);
    expect(read('TailoringOrderForm.tsx')).toMatch(/<TopLineField date /);
    expect(read('TailoringOrderForm.tsx')).toMatch(/data-order-date="" aria-invalid=\{!!errors.deliveryDate\}/);
  });
});
