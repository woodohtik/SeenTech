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
