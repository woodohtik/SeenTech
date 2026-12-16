// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { resolveStyleOptions } from '../../constants/styleOptions';

// seen-splash-pickers-style-groups-google-signup-task.md, question 5: the
// shop hid «نوع الرقبة» -- choosing a customer fills the rest, not that.
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../../hooks/useStyleOptions', () => ({
  useStyleOptions: () => ({ groups: resolveStyleOptions([], [{ group_key: 'collarType', hidden: true }]), rows: [], reload: () => {} }),
}));

import { useCustomerStylePrefill } from './useCustomerStylePrefill';

it("a customer's preference in a hidden group is not filled into the order; the others are", () => {
  const setLineValue = vi.fn();
  const { result } = renderHook(() => useCustomerStylePrefill({
    customer: { id: 'c1', name: 'فيصل', measurements: { collarType: 'classic', pocketType: 'visible' } },
    lineCount: 1,
    setLineValue,
  }));
  expect(setLineValue).toHaveBeenCalledWith(0, 'pocketType', 'visible');
  expect(setLineValue).not.toHaveBeenCalledWith(0, 'collarType', expect.anything());
  // A line added afterwards: the same.
  expect(result.current.prefs()).toEqual({ pocketType: 'visible' });
});

// The piece's page reads its line once, when it opens (golden path 23 at 1024x704 opened it in
// the very render the customer arrived in: the whole-list window had no choice marked, and
// «موافق» would have saved the piece without the customer's preferences).
it("says the preferences are settled only once they are in the lines", () => {
  const setLineValue = vi.fn();
  const seen: Array<{ settled: boolean; filled: number }> = [];
  renderHook(() => {
    const prefill = useCustomerStylePrefill({
      customer: { id: 'c1', name: 'فيصل', measurements: { pocketType: 'visible' } },
      lineCount: 1,
      setLineValue,
    });
    seen.push({ settled: prefill.settled, filled: setLineValue.mock.calls.length });
    return prefill;
  });
  expect(seen[0]).toEqual({ settled: false, filled: 0 });
  expect(seen[seen.length - 1]).toEqual({ settled: true, filled: 1 });
  expect(seen.every((s) => !s.settled || s.filled > 0)).toBe(true);
});

it('a customer with no saved preference is settled too, and no customer is not', () => {
  const none = renderHook(() => useCustomerStylePrefill({ customer: { id: 'c2', name: 'سعد', measurements: {} }, lineCount: 1, setLineValue: vi.fn() }));
  expect(none.result.current.settled).toBe(true);
  const nobody = renderHook(() => useCustomerStylePrefill({ customer: undefined, lineCount: 1, setLineValue: vi.fn() }));
  expect(nobody.result.current.settled).toBe(false);
});

it('a customer chosen after another is not settled before their own preferences are filled', () => {
  const setLineValue = vi.fn();
  const seen: Array<{ id: string; settled: boolean; filled: number }> = [];
  const { rerender } = renderHook(({ id }: { id: string }) => {
    const prefill = useCustomerStylePrefill({ customer: { id, name: id, measurements: { pocketType: 'visible' } }, lineCount: 1, setLineValue });
    seen.push({ id, settled: prefill.settled, filled: setLineValue.mock.calls.length });
    return prefill;
  }, { initialProps: { id: 'c1' } });
  rerender({ id: 'c2' });
  expect(seen.filter((s) => s.id === 'c2')[0]).toMatchObject({ settled: false, filled: 1 });
  expect(seen[seen.length - 1]).toEqual({ id: 'c2', settled: true, filled: 2 });
});

it('the order form opens the measurements and the preferences only when the customer is settled', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/components/TailoringOrderForm.tsx', 'utf8');
  const ready = source.split('\n').find((l) => l.includes('const measureReady ='));
  expect(ready).toContain('stylePrefill.settled');
  expect(source.indexOf('const stylePrefill = useCustomerStylePrefill(')).toBeLessThan(source.indexOf('const measureReady ='));
});

// seen-order-one-page-customer-task.md, Q2: the customer may be chosen after the pieces --
// their preferences fill the empty slots only; what the staff member chose stays.
it("fills only the empty slots: a choice already on the piece stays", () => {
  const setLineValue = vi.fn();
  const line: Record<string, string> = { pocketType: 'hidden' };
  renderHook(() => useCustomerStylePrefill({
    customer: { id: 'c1', name: 'فيصل', measurements: { pocketType: 'visible', cuffType: 'french' } },
    lineCount: 1,
    setLineValue,
    getLineValue: (_index, key) => line[key],
  }));
  expect(setLineValue).not.toHaveBeenCalledWith(0, 'pocketType', expect.anything());
  expect(setLineValue).toHaveBeenCalledWith(0, 'cuffType', 'french');
});
