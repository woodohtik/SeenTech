// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

const toast = { error: vi.fn(), success: vi.fn() };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => toast }));
const save = vi.fn();
vi.mock('../../../services/customerMeasurements', () => ({ saveCustomerMeasurements: (...a: unknown[]) => save(...a) }));
const template = [{ key: 'length', slot: 1, required: true, kind: 'builtin', storage: 'column', maxCm: 200 }, { key: 'chest', slot: 2, required: false, kind: 'builtin', storage: 'column', maxCm: 200 }];
vi.mock('../../../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: () => ({ template, settings: {} }) }));
vi.mock('../../../constants/measurementTemplate', async (original) => ({
  ...(await original<typeof import('../../../constants/measurementTemplate')>()),
  missingRequired: (_t: unknown, v: any) => (v?.length ? [] : [{ key: 'length' }]),
  fieldLabel: (f: any) => f.key,
}));

import { useOrderMeasurements } from './useOrderMeasurements';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const C1 = { id: 'c1', measurements: { length: 145, collarType: 'classic' } as any };
const C2 = { id: 'c2', measurements: { length: 150 } as any };
const start = (over: Record<string, unknown> = {}) => {
  const onConfirm = vi.fn(); const onSaved = vi.fn();
  const base = { customer: C1, show: true, set: 'thobe', unit: 'cm' as const, onConfirm, onSaved };
  const hook = renderHook((p: any) => useOrderMeasurements(p), { initialProps: { ...base, ...over } });
  return { ...hook, onConfirm, onSaved, base };
};

// seen-order-measure-inline-task.md, phase 2 (د, ه): the customer's measurements on the order's own page.
describe("the customer's measurements on the new order", () => {
  it('are theirs as saved, until one is changed', () => {
    const { result } = start();
    expect(result.current.values).toEqual(C1.measurements);
    expect(result.current.changed).toBe(false);
    act(() => result.current.setValues({ ...C1.measurements, length: 146 }));
    expect(result.current.values).toMatchObject({ length: 146, collarType: 'classic' });
    expect(result.current.changed).toBe(true);
    // Back to what it was: nothing to save.
    act(() => result.current.setValues({ ...C1.measurements }));
    expect(result.current.changed).toBe(false);
  });

  it("another customer: their own, and the first one's change is not theirs", () => {
    const { result, rerender, base } = start();
    act(() => result.current.setValues({ ...C1.measurements, length: 146 }));
    rerender({ ...base, customer: C2 });
    expect(result.current.values).toEqual(C2.measurements);
    expect(result.current.changed).toBe(false);
  });

  it('a required one left empty stops the save and is marked; a complete set passes', () => {
    const { result, rerender, base } = start({ customer: { id: 'c1', measurements: {} } });
    expect(result.current.invalid).toBeUndefined();
    act(() => { expect(result.current.check(true)).toBe('missing'); });
    expect([...result.current.invalid!]).toEqual(['length']);
    act(() => result.current.setValues({ length: 145 } as any));
    expect([...result.current.invalid!]).toEqual([]);
    rerender({ ...base });
    act(() => { expect(result.current.check(true)).toBe('ok'); });
  });

  it('an order of services only, nothing changed: the measurements are not asked for', () => {
    const { result } = start({ customer: { id: 'c1', measurements: {} } });
    act(() => { expect(result.current.check(false)).toBe('ok'); });
  });

  it('an unusual one is asked about once; confirmed, the save goes through', () => {
    const { result, onConfirm } = start();
    act(() => result.current.setValues({ ...C1.measurements, length: 1500 }));
    act(() => { expect(result.current.check(true)).toBe('asking'); });
    act(() => result.current.guard.confirmed());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    act(() => { expect(result.current.check(true)).toBe('ok'); });
  });

  it('saved only when changed, and the page is told', async () => {
    save.mockResolvedValue('saved');
    const { result, onSaved } = start();
    await act(async () => { expect(await result.current.save()).toBe('same'); });
    expect(save).not.toHaveBeenCalled();
    act(() => result.current.setValues({ ...C1.measurements, length: 146 }));
    await act(async () => { expect(await result.current.save()).toBe('saved'); });
    expect(save).toHaveBeenCalledWith('c1', { length: 146, collarType: 'classic' });
    expect(onSaved).toHaveBeenCalledWith('c1', { length: 146, collarType: 'classic' });
  });

  it('not saved: it says so, and the save is told to stop', async () => {
    save.mockRejectedValue(new Error('forbidden'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result, onSaved } = start();
    act(() => result.current.setValues({ ...C1.measurements, length: 146 }));
    await act(async () => { expect(await result.current.save()).toBe('failed'); });
    expect(toast.error).toHaveBeenCalledWith('orders.measurements_update_failed');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('a staff member who may not see them: never checked, never saved', async () => {
    const { result } = start({ show: false, customer: { id: 'c1', measurements: {} } });
    act(() => { expect(result.current.check(true)).toBe('ok'); });
    await act(async () => { expect(await result.current.save()).toBe('same'); });
  });
});
