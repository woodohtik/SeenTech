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
const views = { enabledViews: ['data_drawing', 'data', 'figure'], defaultView: 'data_drawing' };
vi.mock('../../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: () => ({ template: [], settings: views }) }));
vi.mock('../measurements/ThobeStyleZones', () => ({ useStyleParts: () => ({ parts: ['neck'], counts: {} }) }));
vi.mock('../measurements/StyleCallouts', () => ({ chosenStyleGroups: () => [] }));
vi.mock('../measurements/RetiredMeasurements', () => ({ RetiredMeasurements: () => <p>retired-list</p>, retiredWithValue: (_t: unknown, v: any) => (v.old ? [{ key: 'old' }] : []) }));
// The measurements: one hook, whose values and change the grid and the drawing share.
let typed: any;
vi.mock('../measurements/useMeasurementInputs', () => ({
  useMeasurementInputs: (o: any) => { typed = o; return { entered: [], shown: [], fieldOf: {}, active: null, setActive: () => undefined, inputs: { current: {} } }; },
}));
const figure = vi.fn();
vi.mock('./measure/MeasureFigure', () => ({
  onThobe: () => true,
  MeasureFigure: (p: any) => { figure(p); return (
    <div data-testid="figure">
      {p.zones && <button onClick={() => p.zones.onPick('neck')}>press-neck</button>}
      <span data-testid="drawn">{JSON.stringify(p.values.collarType ?? null)}</span>
    </div>
  ); },
}));
const grid = vi.fn();
vi.mock('./measure/MeasureGrid', () => ({
  MeasureGrid: (p: any) => { grid(p); return <div data-testid="grid"><button onClick={() => typed.onChange({ ...typed.values, length: 150 })}>set-length</button></div>; },
}));
vi.mock('./measure/MeasureParts', () => ({ MeasureParts: (p: any) => <button onClick={p.onAll}>all-from-panel</button> }));
vi.mock('./form/OrderWindow', () => ({ OrderWindow: (p: any) => (p.open ? <div role="dialog" aria-label={p.title}>{p.children}</div> : null) }));
vi.mock('../measurements/StylePartDialog', () => ({
  default: (p: any) => <div role="dialog" aria-label={`part-${p.part}`}><button onClick={() => p.onChange('collarType', 'saudi')}>choose-saudi</button><button onClick={p.onClose}>close-part</button></div>,
}));
vi.mock('../VisualMeasurements', () => ({ default: () => <div data-testid="all-options" /> }));

import { OrderLineMeasurePage } from './OrderLineMeasurePage';

afterEach(() => {
  cleanup();
  [toast.error, toast.success, confirm, rpc, requiredOk, figure, grid].forEach((f) => f.mockReset());
  views.enabledViews = ['data_drawing', 'data', 'figure']; views.defaultView = 'data_drawing';
});

const customer = { id: 'c1', name: 'فهد العتيبي', measurements: { length: 148, shoulder: 46, collarType: 'classic' } as any };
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
const lastFigure = () => figure.mock.calls.at(-1)![0];
const lastGrid = () => grid.mock.calls.at(-1)![0];

// seen-order-flow-customer-first-task.md (phase 4), in one screen since
// seen-quick-start-and-no-scroll-order-task.md (phase 4).
describe('a piece\'s measurements and preferences, as a page', () => {
  it('is named for the piece, beside it the customer; the measurements are the customer\'s and the thobe is this piece\'s', () => {
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    expect(page.querySelector('h2')!.textContent).toBe('المقاسات والتفضيلات: ثوب 1');
    expect(screen.getByText('فهد العتيبي')).toBeTruthy();
    expect(typed.values).toEqual(customer.measurements);
    expect(lastFigure().kind).toBe('thobe');
    expect(lastFigure().zones.values).toMatchObject({ collarType: 'classic' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('one screen: the drawing and the panel side by side, the bar its own part of the page -- nothing is sticky and nothing scrolls', () => {
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    expect(page.className).toContain('min-h-0');
    expect(page.className).toContain('flex-1');
    expect(page.className).not.toMatch(/overflow-y-auto|sticky/);
    const bar = page.querySelector('[data-order-actions]')!;
    expect(bar.className).not.toContain('sticky');
    expect(page.lastElementChild === bar || bar.nextElementSibling === null).toBe(true);
    // The drawing's column, then the panel: the measurements, the parts, the two extras.
    expect(page.querySelector('[data-measure-figure]')!.nextElementSibling).toBe(page.querySelector('[data-measure-panel]'));
    const panel = page.querySelector('[data-measure-panel]')!;
    expect([...panel.children].map((c) => c.getAttribute('aria-label') ?? c.textContent)).toEqual(['measurements.title', 'all-from-panel', 'orders.other_additionsorders.embroidery_label']);
    expect(panel.className).toContain('overflow-hidden');
  });

  it('pressing a part of the thobe opens its window; the choice changes this piece only, on «موافق»', async () => {
    const { onDone } = show();
    press('press-neck');
    expect(screen.getByRole('dialog', { name: 'part-neck' })).toBeTruthy();
    press('choose-saudi');
    expect(screen.getByTestId('drawn').textContent).toBe('"saudi"');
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

  it('a required measurement left empty stops «موافق» (the shop\'s rule names it), and the empty ones are marked', async () => {
    const { onDone } = show();
    expect(lastGrid().invalid).toBeUndefined();
    requiredOk.mockReturnValue(false);
    press('set-length');
    ok();
    await Promise.resolve();
    expect(requiredOk).toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(lastGrid().invalid).toBeInstanceOf(Set);
    expect(lastFigure().missing).toBe(lastGrid().invalid);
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

  it('«إلغاء» with nothing changed goes back at once; so does Esc', () => {
    const { onCancel } = show();
    cancel();
    expect(confirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('Esc with a window open closes the window, not the page', () => {
    const { onCancel } = show();
    press('press-neck');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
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

  it('«عرض كل الخيارات» opens the whole list in a window: the page does not grow', () => {
    show();
    expect(screen.queryByTestId('all-options')).toBeNull();
    press('all-from-panel');
    const all = screen.getByRole('dialog', { name: 'orders.line_page.prefs' });
    expect(all.contains(screen.getByTestId('all-options'))).toBe(true);
  });

  it('whatever view the shop shows, the thobe is there to press; its «رسومي» view is asked for only where its thobe fits', () => {
    views.enabledViews = ['data']; views.defaultView = 'data';
    show();
    expect(lastFigure().zones).toBeDefined();
    expect(lastFigure().board).toBeNull();
    cleanup();
    // «رسومي» is the shop's view, but the drawing has no room here (not laid out): the measurements stay in the panel.
    views.enabledViews = ['figure', 'data']; views.defaultView = 'figure';
    show();
    expect(lastFigure().board).toBeNull();
    expect(screen.getByTestId('grid')).toBeTruthy();
    expect(screen.queryByText('orders.fit.on_drawing')).toBeNull();
  });

  it('measurements the shop turned off that this customer still has: a button in the top line opens them', () => {
    show({ customer: { ...customer, measurements: { ...customer.measurements, old: 12 } } });
    expect(screen.queryByText('retired-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /orders\.fit\.retired/ }));
    expect(screen.getByRole('dialog', { name: 'measurements.retired_title' }).textContent).toBe('retired-list');
  });

  it('the bar holds the fabric estimate, «إلغاء» and «موافق»', () => {
    show();
    const bar = document.querySelector('[data-order-actions]')!;
    expect(bar.querySelector('[data-measure-fabric]')!.textContent).toMatch(/^orders\.fit\.fabric_est/);
    expect([...bar.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['common.cancel', 'orders.line_page.ok']);
  });

  it('women\'s tailoring: the same page with its own drawing, and no parts to press', () => {
    show({ set: 'womens', showStyles: false });
    expect(lastFigure().kind).toBe('dress');
    expect(lastFigure().zones).toBeUndefined();
    expect(lastGrid().numbered).toBe(true);
    expect(screen.queryByText('all-from-panel')).toBeNull();
    expect(screen.queryByLabelText('orders.other_additions')).toBeNull();
    expect(document.querySelector('[data-measure-fabric]')!.textContent).toBe('');
  });

  it('measurements this staff member may not see: the preferences alone, nothing written to the customer', async () => {
    const { onDone } = show({ showMeasurements: false });
    expect(screen.queryByTestId('grid')).toBeNull();
    expect(lastFigure().inputs).toBeUndefined();
    press('press-neck');
    press('choose-saudi');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ line: { collarType: 'saudi' }, measurements: undefined }));
    expect(rpc).not.toHaveBeenCalled();
  });
});
