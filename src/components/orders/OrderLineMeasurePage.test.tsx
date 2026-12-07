// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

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
const views = { enabledViews: ['data', 'figure', 'data_drawing'], defaultView: 'data_drawing' };
const template = [{ key: 'length', slot: 1, required: true, kind: 'builtin', storage: 'column' }];
vi.mock('../../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: () => ({ template, settings: views }) }));
vi.mock('../../constants/measurementTemplate', () => ({ missingRequired: (_t: unknown, v: any) => (v.length ? [] : [{ key: 'length' }]) }));
vi.mock('../measurements/ThobeStyleZones', () => ({ useStyleParts: () => ({ parts: ['neck'], counts: {} }) }));
vi.mock('../measurements/StyleCallouts', () => ({ StylePrefsStrip: () => <p>chosen-in-a-line</p> }));
vi.mock('../measurements/RetiredMeasurements', () => ({ RetiredMeasurements: () => <p>retired-list</p>, retiredWithValue: (_t: unknown, v: any) => (v.old ? [{ key: 'old' }] : []) }));
// The measurements: the shop's views, by the customer page's own component. What the page gives it is what is checked here.
const selector = vi.fn();
vi.mock('../measurements/MeasurementSelector', () => ({
  MeasurementSelector: (p: any) => {
    selector(p);
    // As the real one: it says which view it shows, at first and on a switch.
    const [view, setView] = React.useState<string>(views.enabledViews.includes(views.defaultView) ? views.defaultView : views.enabledViews[0]);
    React.useEffect(() => { p.onView?.(view); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
      <div data-testid="selector" data-view={view}>
        {views.enabledViews.map((v) => <button key={v} role="tab" aria-selected={v === view} onClick={() => setView(v)}>{`view-${v}`}</button>)}
        <button onClick={() => p.onChange({ ...p.values, length: 150 })}>set-length</button>
        <button onClick={() => p.onChange({ ...p.values, length: 0 })}>clear-length</button>
        <input aria-label="length" aria-invalid={p.invalid?.has('length') || undefined} />
        {p.styleZones && view !== 'data' && <button onClick={() => p.styleZones.onPick('neck')}>press-neck-on-view</button>}
      </div>
    );
  },
}));
const figure = vi.fn();
vi.mock('./measure/MeasureFigure', () => ({
  MeasureFigure: (p: any) => { figure(p); return (
    <div data-testid="own-thobe">
      <button onClick={() => p.zones.onPick('neck')}>press-neck-on-own</button>
      <span data-testid="drawn">{JSON.stringify(p.zones.values.collarType ?? null)}</span>
    </div>
  ); },
}));
vi.mock('./measure/MeasureParts', () => ({ MeasureParts: (p: any) => <div data-testid="parts" data-cols={p.cols ?? ''} data-compact={String(!!p.compact)}><button onClick={() => p.zones.onPick('neck')}>part-neck</button><button onClick={p.onAll}>all-from-panel</button></div> }));
vi.mock('./form/OrderWindow', () => ({ OrderWindow: (p: any) => (p.open ? <div role="dialog" aria-label={p.title}>{p.children}</div> : null) }));
vi.mock('../measurements/StylePartDialog', () => ({
  default: (p: any) => <div role="dialog" aria-label={`part-${p.part}`}><button onClick={() => p.onChange('collarType', 'saudi')}>choose-saudi</button><button onClick={p.onClose}>close-part</button></div>,
}));
vi.mock('../VisualMeasurements', () => ({ default: () => <div data-testid="all-options" /> }));
let wide = true;
vi.mock('../../lib/useMediaQuery', () => ({ useMediaQuery: (q: string) => (q.includes('min-width') ? wide : true) }));
vi.mock('../../lib/useElementSize', () => ({ useElementSize: () => ({ w: 800, h: 500 }) }));

import { OrderLineMeasurePage } from './OrderLineMeasurePage';

afterEach(() => {
  cleanup();
  [toast.error, toast.success, confirm, rpc, requiredOk, figure, selector].forEach((f) => f.mockReset());
  views.enabledViews = ['data', 'figure', 'data_drawing']; views.defaultView = 'data_drawing';
  wide = true;
});

const customer = { id: 'c1', name: 'فهد العتيبي', measurements: { length: 148, shoulder: 46, collarType: 'classic' } as any };
const line = { garmentType: 'ثوب', collarType: 'classic', additions: '', embroidery: '' };
const fabric = { wasteCm: 10 } as any;
const show = (over: Partial<React.ComponentProps<typeof OrderLineMeasurePage>> = {}) => {
  const onDone = vi.fn(); const onCancel = vi.fn();
  requiredOk.mockReturnValue(true);
  rpc.mockResolvedValue({ error: null });
  render(<OrderLineMeasurePage title="المقاسات والتفضيلات: ثوب 1" customer={customer} line={line} set="thobe" showMeasurements showStyles
    measurementUnit="cm" fabricEstimateSettings={fabric} fabricWidthCm={150} onDone={onDone} onCancel={onCancel} {...over} />);
  return { onDone, onCancel };
};
const press = (name: string) => fireEvent.click(screen.getByText(name));
const ok = () => fireEvent.click(screen.getByRole('button', { name: 'orders.line_page.ok' }));
const cancel = () => fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
const given = () => selector.mock.calls.at(-1)![0];

// seen-piece-measure-views-restore-task.md: the shop's three views are back on a piece's page.
describe('a piece\'s measurements are the shop\'s views, as on the customer\'s page', () => {
  it('the measurements are shown by the customer page\'s own selector, with what it was given before', () => {
    show();
    expect(given()).toMatchObject({
      set: 'thobe', values: customer.measurements, measurementUnit: 'cm',
      fabricEstimate: { settings: fabric, fabricWidthCm: 150 },
    });
    expect(given().styleZones).toMatchObject({ parts: ['neck'], values: { collarType: 'classic' } });
    expect(typeof given().onChange).toBe('function');
    // No copy of the fields is drawn by the page itself.
    expect(document.querySelectorAll('[data-measure-fields] input')).toHaveLength(1);
  });

  it('the three views\' switch is in the page, and the first one shown is the shop\'s default', () => {
    show();
    expect(screen.getAllByRole('tab').map((b) => b.textContent)).toEqual(['view-data', 'view-figure', 'view-data_drawing']);
    expect(screen.getByTestId('selector').getAttribute('data-view')).toBe('data_drawing');
    cleanup();
    views.defaultView = 'figure';
    show();
    expect(screen.getByTestId('selector').getAttribute('data-view')).toBe('figure');
  });

  it('a view with a drawing takes the presses on its own thobe; the piece draws none of its own', () => {
    show();
    expect(screen.queryByTestId('own-thobe')).toBeNull();
    expect(typeof given().styleZones.markRef).toBe('function');
    press('press-neck-on-view');
    expect(screen.getByRole('dialog', { name: 'part-neck' })).toBeTruthy();
  });

  it('«بيانات» has no drawing: the piece brings its own small thobe, and takes it away on leaving the view', () => {
    show();
    press('view-data');
    expect(screen.getByTestId('own-thobe')).toBeTruthy();
    // One thobe takes the presses' marks at a time.
    expect(given().styleZones.markRef).toBeUndefined();
    press('press-neck-on-own');
    expect(screen.getByRole('dialog', { name: 'part-neck' })).toBeTruthy();
    press('close-part');
    press('view-figure');
    expect(screen.queryByTestId('own-thobe')).toBeNull();
  });

  it('a shop that shows «بيانات» only: the small thobe from the start', () => {
    views.enabledViews = ['data']; views.defaultView = 'data';
    show();
    expect(screen.getByTestId('own-thobe')).toBeTruthy();
  });

  it('the list of the measurements the shop turned off is not under the view: it is a window from the top line', () => {
    show({ customer: { ...customer, measurements: { ...customer.measurements, old: 12 } } });
    expect(given().retired).toBe(false);
    expect(screen.queryByText('retired-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /orders\.fit\.retired/ }));
    expect(screen.getByRole('dialog', { name: 'measurements.retired_title' }).textContent).toBe('retired-list');
  });
});

describe('the page is the window\'s height', () => {
  it('two columns: the measurements, then the side column -- the parts, what is chosen in a line, the two extras; the bar is the page\'s last part', () => {
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    expect(page.querySelector('h2')!.textContent).toBe('المقاسات والتفضيلات: ثوب 1');
    expect(screen.getByText('فهد العتيبي')).toBeTruthy();
    expect(page.className).toContain('min-h-0');
    expect(page.className).toContain('flex-1');
    const bar = page.querySelector('[data-order-actions]')!;
    expect(bar.className).not.toContain('sticky');
    expect(bar.nextElementSibling).toBeNull();
    const fields = page.querySelector('[data-measure-fields]')!;
    const panel = page.querySelector('[data-measure-panel]')!;
    expect(fields.nextElementSibling).toBe(panel);
    expect(panel.querySelector('[data-testid="parts"]')).toBeTruthy();
    expect(panel.textContent).toContain('chosen-in-a-line');
    expect(screen.getByLabelText('orders.other_additions')).toBeTruthy();
    expect(screen.getByLabelText('orders.embroidery_label')).toBeTruthy();
    expect(document.querySelector('[data-measure-tabs]')).toBeNull();
  });

  // The layout guard (e2e/golden/zz-layout-guard.spec.ts) reads the fields at one height as one row, unless they are
  // in columns marked so. The measurements and the side column stand side by side now: a measurement's field and
  // «نوع التطريز» are not one row (the guard went red on it at 1024, 1280 and 1440).
  it('the measurements and the side column are two columns of fields, each with its own rows', () => {
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    const fields = page.querySelector('[data-measure-fields]')!;
    const panel = page.querySelector('[data-measure-panel]')!;
    expect(fields.hasAttribute('data-layout-column')).toBe(true);
    expect(panel.hasAttribute('data-layout-column')).toBe(true);
    expect(screen.getByLabelText('orders.embroidery_label').closest('[data-layout-column]')).toBe(panel);
  });

  it('the view\'s drawing is told its room: it stays in view, no taller than the measurements\' box', () => {
    show();
    expect(given().stickyFigure).toBe(true);
    expect(given().compactTabs).toBe(false);
    // The box is 500px tall here (the stub): less its own padding.
    expect((document.querySelector('[data-measure-fields]') as HTMLElement).style.getPropertyValue('--figure-room')).toBe('476px');
  });

  it('beside a view with a drawing the side column gives way: the parts in rows of three; beside the small thobe of «بيانات» it keeps its width', () => {
    show();
    const grid = () => (document.querySelector('[data-measure-fields]') as HTMLElement).parentElement!;
    expect(grid().className).toContain('clamp(17rem,calc(100%-863px),23.75rem)');
    expect(screen.getByTestId('parts').getAttribute('data-cols')).toBe('3');
    press('view-data');
    expect(grid().className).toContain('clamp(20rem,28%,23.75rem)');
    expect(screen.getByTestId('parts').getAttribute('data-cols')).toBe('');
  });

  it('under 900px: a tab each -- «المقاسات» (with the views\' switch), «التفضيلات» (the small thobe and the parts), «إضافات»', () => {
    wide = false;
    show();
    const tabs = [...document.querySelectorAll('[data-measure-tabs] button')];
    expect(tabs.map((b) => b.getAttribute('data-tab'))).toEqual(['measures', 'figure', 'extras']);
    const fields = document.querySelector('[data-measure-fields]') as HTMLElement;
    const panel = document.querySelector('[data-measure-panel]') as HTMLElement;
    expect(fields.hidden).toBe(false);
    expect(fields.querySelectorAll('[role="tab"]')).toHaveLength(3);
    // The three views' names in one line on a phone.
    expect(given().compactTabs).toBe(true);
    expect(panel.hidden).toBe(true);
    fireEvent.click(tabs[1]);
    expect(fields.hidden).toBe(true);
    expect(panel.hidden).toBe(false);
    expect(screen.getByTestId('own-thobe')).toBeTruthy();
    expect((document.querySelector('[data-order-line-styles]') as HTMLElement).hidden).toBe(true);
    fireEvent.click(tabs[2]);
    expect((document.querySelector('[data-measure-prefs]') as HTMLElement).hidden).toBe(true);
    expect((document.querySelector('[data-order-line-styles]') as HTMLElement).hidden).toBe(false);
  });

  it('«عرض كل الخيارات» opens the whole list in a window: the page does not grow', () => {
    show();
    expect(screen.queryByTestId('all-options')).toBeNull();
    press('all-from-panel');
    const all = screen.getByRole('dialog', { name: 'orders.line_page.prefs' });
    expect(all.contains(screen.getByTestId('all-options'))).toBe(true);
  });

  it('the bar holds the fabric estimate, «إلغاء» and «موافق»', () => {
    show();
    const bar = document.querySelector('[data-order-actions]')!;
    expect(bar.querySelector('[data-measure-fabric]')!.textContent).toMatch(/^orders\.fit\.fabric_est/);
    expect([...bar.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['common.cancel', 'orders.line_page.ok']);
  });
});

describe('what is saved is what it was', () => {
  it('a part\'s choice changes this piece only, on «موافق»; the customer is not written to', async () => {
    const { onDone } = show();
    press('part-neck');
    press('choose-saudi');
    press('close-part');
    expect(given().styleZones.values).toMatchObject({ collarType: 'saudi' });
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ line: { collarType: 'saudi' }, measurements: undefined }));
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

  it('a required measurement left empty stops «موافق» (the shop\'s rule names it); its field is marked and gone to', async () => {
    const { onDone } = show();
    expect(given().invalid).toBeUndefined();
    requiredOk.mockReturnValue(false);
    press('clear-length');
    ok();
    await act(async () => { await Promise.resolve(); });
    expect(requiredOk).toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect([...given().invalid]).toEqual(['length']);
    const field = screen.getByLabelText('length');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field);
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
    press('part-neck');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('«إلغاء» after a change asks once: refused stays, accepted goes back without saving', async () => {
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
});

describe('the other activities and staff', () => {
  it('women\'s tailoring: the same selector with the dress\'s set, no parts, no extras, no fabric estimate', () => {
    show({ set: 'womens', showStyles: false });
    expect(given().set).toBe('womens');
    expect(given().styleZones).toBeUndefined();
    expect(document.querySelector('[data-measure-panel]')).toBeNull();
    expect(screen.queryByLabelText('orders.other_additions')).toBeNull();
    expect(document.querySelector('[data-measure-fabric]')!.textContent).toBe('');
  });

  it('measurements this staff member may not see: the small thobe and the preferences alone, nothing written to the customer', async () => {
    const { onDone } = show({ showMeasurements: false });
    expect(screen.queryByTestId('selector')).toBeNull();
    expect(screen.getAllByTestId('own-thobe')).toHaveLength(1);
    press('press-neck-on-own');
    press('choose-saudi');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ line: { collarType: 'saudi' }, measurements: undefined }));
    expect(rpc).not.toHaveBeenCalled();
  });
});
