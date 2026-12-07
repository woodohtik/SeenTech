// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }), isRtlLang: () => true }));
vi.mock('../ui/keepFocusAboveBar', () => ({ scrollToPageTop: () => undefined }));
const toast = { error: vi.fn(), success: vi.fn() };
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => toast }));
const confirm = vi.fn();
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));
const rpc = vi.fn();
vi.mock('../../lib/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
const requiredOk = vi.fn();
vi.mock('../measurements/useRequiredMeasurements', () => ({ useRequiredMeasurements: () => ({ ok: requiredOk, missing: () => [] }) }));
const views = { enabledViews: ['data_drawing', 'data'] };
vi.mock('../../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: () => ({ template: [], settings: views }) }));
vi.mock('../measurements/ThobeStyleZones', () => ({ useStyleParts: () => ({ parts: ['collar'], counts: {} }) }));
const selector = vi.fn();
vi.mock('../measurements/MeasurementSelector', () => ({
  MeasurementSelector: (p: any) => { selector(p); return (
    <div data-testid="selector">
      <button onClick={() => p.onChange({ ...p.values, length: 150 })}>set-length</button>
      {p.styleZones && <button onClick={() => p.styleZones.onPick('collar')}>press-collar</button>}
    </div>
  ); },
}));
vi.mock('../measurements/StylePartDialog', () => ({
  default: (p: any) => <div role="dialog" aria-label={`part-${p.part}`}><button onClick={() => p.onChange('collarType', 'saudi')}>choose-saudi</button><button onClick={p.onClose}>close-part</button></div>,
}));
vi.mock('../measurements/StyleCallouts', () => ({ StylePrefsStrip: (p: any) => <p data-testid="strip">{JSON.stringify(p.zones.values.collarType ?? null)}</p> }));
vi.mock('../measurements/StyleFigurePicker', () => ({ default: (p: any) => <div data-testid="own-figure"><button onClick={() => p.onChange('cuffType', 'round')}>own-cuff</button></div> }));
vi.mock('../VisualMeasurements', () => ({ default: () => <div data-testid="all-options" /> }));

import { OrderLineMeasurePage } from './OrderLineMeasurePage';

afterEach(() => { cleanup(); [toast.error, toast.success, confirm, rpc, requiredOk, selector].forEach((f) => f.mockReset()); views.enabledViews = ['data_drawing', 'data']; });

const customer = { id: 'c1', name: 'فهد العتيبي', measurements: { length: 148, shoulder: 46, collarType: 'classic' } };
const line = { garmentType: 'ثوب', collarType: 'classic', additions: '', embroidery: '' };
const show = (over: Partial<React.ComponentProps<typeof OrderLineMeasurePage>> = {}) => {
  const onDone = vi.fn(); const onCancel = vi.fn();
  requiredOk.mockReturnValue(true);
  rpc.mockResolvedValue({ error: null });
  render(<OrderLineMeasurePage title="المقاسات والتفضيلات: ثوب 1" customer={customer} line={line} set="thobe" showMeasurements showStyles
    measurementUnit="cm" fabricEstimateSettings={{} as any} onDone={onDone} onCancel={onCancel} {...over} />);
  return { onDone, onCancel };
};
const press = (name: string) => fireEvent.click(screen.getByText(name));
const ok = () => fireEvent.click(screen.getByRole('button', { name: 'orders.line_page.ok' }));
const cancel = () => fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));

// seen-order-flow-customer-first-task.md, phase 4.
describe('a piece\'s measurements and preferences, as a page', () => {
  it('is named for the piece, under it the customer; the measurements are the customer\'s and the thobe is this piece\'s', () => {
    show();
    expect(screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' })).toBeTruthy();
    expect(screen.getByText('فهد العتيبي')).toBeTruthy();
    const p = selector.mock.calls.at(-1)![0];
    expect(p.set).toBe('thobe');
    expect(p.values).toEqual(customer.measurements);
    expect(p.styleZones.values).toMatchObject({ collarType: 'classic' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pressing a part of the thobe opens its window; the choice changes this piece only, on «موافق»', async () => {
    const { onDone } = show();
    press('press-collar');
    expect(screen.getByRole('dialog', { name: 'part-collar' })).toBeTruthy();
    press('choose-saudi');
    expect(screen.getByTestId('strip').textContent).toBe('"saudi"');
    press('close-part');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone).toHaveBeenCalledWith({ line: { collarType: 'saudi' }, measurements: undefined });
    // The measurements did not change: nothing is written to the customer.
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a changed measurement is saved on the customer, as the order page did', async () => {
    const { onDone } = show();
    press('set-length');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith('save_customer_measurements', { p_customer_id: 'c1', p_measurements: { ...customer.measurements, length: 150 } });
    expect(onDone).toHaveBeenCalledWith({ line: {}, measurements: { ...customer.measurements, length: 150 } });
    expect(toast.success).toHaveBeenCalledWith('orders.measurements_updated_success');
  });

  it('a required measurement left empty stops «موافق» (the shop\'s rule names it)', async () => {
    const { onDone } = show();
    requiredOk.mockReturnValue(false);
    press('set-length');
    ok();
    await Promise.resolve();
    expect(requiredOk).toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('the measurements could not be saved: it says so and stays, the piece unchanged', async () => {
    const { onDone } = show();
    rpc.mockResolvedValue({ error: { message: 'offline' } });
    press('set-length');
    ok();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('orders.measurements_update_failed'));
    expect(onDone).not.toHaveBeenCalled();
  });

  it('the additions and the embroidery are the piece\'s too', async () => {
    const { onDone } = show();
    fireEvent.change(screen.getByLabelText('orders.other_additions'), { target: { value: 'جيب جوال' } });
    fireEvent.change(screen.getByLabelText('orders.embroidery_label'), { target: { value: 'على الصدر' } });
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0][0].line).toEqual({ additions: 'جيب جوال', embroidery: 'على الصدر' });
  });

  it('«إلغاء» with nothing changed goes back at once', () => {
    const { onCancel } = show();
    cancel();
    expect(confirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalled();
  });

  it('«إلغاء» after a change asks once (question 7): refused stays, accepted goes back without saving', async () => {
    const { onCancel, onDone } = show();
    press('set-length');
    confirm.mockResolvedValueOnce(false);
    cancel();
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(onCancel).not.toHaveBeenCalled();
    confirm.mockResolvedValueOnce(true);
    cancel();
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(rpc).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    // The header's way back is the same «إلغاء».
    expect(screen.getByRole('button', { name: 'orders.back_to_order' })).toBeTruthy();
  });

  it('«عرض كل الخيارات» shows the whole list, and back', () => {
    show();
    expect(screen.queryByTestId('all-options')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.show_all' }));
    expect(screen.getByTestId('all-options')).toBeTruthy();
  });

  it('a shop that shows the data view only has no drawing to press: the piece brings its own small thobe', async () => {
    views.enabledViews = ['data'];
    const { onDone } = show();
    expect(selector.mock.calls.at(-1)![0].styleZones).toBeUndefined();
    press('own-cuff');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ line: { cuffType: 'round' }, measurements: undefined }));
  });

  it('women\'s tailoring: the same page with its own drawing, and no parts to press', () => {
    show({ set: 'womens', showStyles: false });
    const p = selector.mock.calls.at(-1)![0];
    expect(p.set).toBe('womens');
    expect(p.styleZones).toBeUndefined();
    expect(screen.queryByTestId('strip')).toBeNull();
    expect(screen.queryByLabelText('orders.other_additions')).toBeNull();
  });

  it('measurements this staff member may not see: the preferences alone, nothing written to the customer', async () => {
    const { onDone } = show({ showMeasurements: false });
    expect(screen.queryByTestId('selector')).toBeNull();
    press('own-cuff');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(rpc).not.toHaveBeenCalled();
  });
});
