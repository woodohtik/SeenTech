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
vi.mock('../../constants/measurementTemplate', async (original) => ({
  ...(await original<typeof import('../../constants/measurementTemplate')>()),
  missingRequired: (_t: unknown, v: any) => (v.length ? [] : [{ key: 'length' }]),
}));
vi.mock('../measurements/ThobeStyleZones', () => ({ useStyleParts: () => ({ parts: ['neck'], counts: {} }) }));
vi.mock('../measurements/RetiredMeasurements', () => ({ RetiredMeasurements: () => <p>retired-list</p>, retiredWithValue: (_t: unknown, v: any) => (v.old ? [{ key: 'old' }] : []) }));
// The measurements: the view's compact arrangement, in a box that never scrolls. What the page gives it is what is checked here.
const compact = vi.fn();
vi.mock('../measurements/compact/CompactMeasurements', () => ({
  CompactMeasurements: (p: any) => {
    compact(p);
    return (
      <div data-testid="compact" data-view={p.view}>
        <button onClick={() => p.onChange({ ...p.values, length: 150 })}>set-length</button>
        <button onClick={() => p.onChange({ ...p.values, length: 0 })}>clear-length</button>
        <button onClick={() => p.onChange({ ...p.values, length: 1500 })}>set-length-odd</button>
        <input aria-label="length" aria-invalid={p.invalid?.has('length') || undefined} />
        {p.styleZones && p.view !== 'data' && <button onClick={() => p.styleZones.onPick('neck')}>press-neck-on-view</button>}
        {p.around && <div data-testid="around" data-filled={p.around.extrasFilled ? '' : undefined}><button onClick={p.around.onAll}>all-from-figure</button>{p.around.extras}</div>}
      </div>
    );
  },
}));
// The piece's thobe with what is chosen on both its sides.
const prefs = vi.fn();
vi.mock('./measure/PrefsStage', () => ({
  PrefsStage: (p: any) => { prefs(p); return (
    <div data-testid="prefs">
      <button onClick={() => p.zones.onPick('neck')}>press-neck-on-own</button>
      <button onClick={p.onAll}>all-from-panel</button>
    </div>
  ); },
}));
vi.mock('../measurements/MakeDefaultView', () => ({ MakeDefaultView: (p: any) => <span data-testid="make-default" data-view={p.view} data-set={p.setKey} data-tenant={p.tenantId} /> }));
let tenant: string | null = 't1';
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ tenantId: tenant }) }));
let speech = true;
vi.mock('../../hooks/useSpeechRecognition', () => ({ isSpeechRecognitionSupported: () => speech }));
vi.mock('../VoiceMeasurementWizard', () => ({
  default: (p: any) => <div role="dialog" aria-label="voice"><button onClick={() => p.onChange({ ...p.values, length: 151 })}>say-length</button><button onClick={p.onClose}>close-voice</button></div>,
}));
vi.mock('./form/OrderWindow', () => ({ OrderWindow: (p: any) => (p.open ? <div role="dialog" aria-label={p.title}>{p.children}</div> : null) }));
vi.mock('../measurements/StylePartDialog', () => ({
  default: (p: any) => <div role="dialog" aria-label={`part-${p.part}`}><button onClick={() => p.onChange('collarType', 'saudi')}>choose-saudi</button><button onClick={p.onClose}>close-part</button></div>,
}));
vi.mock('../VisualMeasurements', () => ({ default: () => <div data-testid="all-options" /> }));
let wide = true;
let low = false;
vi.mock('../../lib/useMediaQuery', () => ({ useMediaQuery: (q: string) => (q.includes('min-width') ? wide : q.includes('max-height') ? low : true) }));

import { OrderLineMeasurePage } from './OrderLineMeasurePage';

afterEach(() => {
  cleanup();
  [toast.error, toast.success, confirm, rpc, requiredOk, compact, prefs].forEach((f) => f.mockReset());
  views.enabledViews = ['data', 'figure', 'data_drawing']; views.defaultView = 'data_drawing';
  wide = true; low = false; tenant = 't1'; speech = true;
});

const customer = { id: 'c1', name: 'فهد العتيبي', measurements: { length: 148, shoulder: 46, collarType: 'classic' } as any };
const line = { garmentType: 'ثوب', collarType: 'classic', additions: '', embroidery: '' };
const fabric = { wasteCm: 10 } as any;
const show = (over: Partial<React.ComponentProps<typeof OrderLineMeasurePage>> = {}) => {
  const onDone = vi.fn(); const onCancel = vi.fn();
  requiredOk.mockReturnValue(true);
  rpc.mockResolvedValue({ error: null });
  render(<OrderLineMeasurePage title="المقاسات والتفضيلات: ثوب 1" piece="ثوب 1" customer={customer} line={line} set="thobe" showMeasurements showStyles
    measurementUnit="cm" fabricEstimateSettings={fabric} fabricWidthCm={150} onDone={onDone} onCancel={onCancel} {...over} />);
  return { onDone, onCancel };
};
const press = (name: string) => fireEvent.click(screen.getByText(name));
const ok = () => fireEvent.click(screen.getByRole('button', { name: 'orders.line_page.ok' }));
const cancel = () => fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
const given = () => compact.mock.calls.at(-1)![0];
const stage = () => prefs.mock.calls.at(-1)![0];
const viewTabs = () => [...document.querySelectorAll<HTMLElement>('[data-measure-views] [role="tab"]')];

// seen-piece-measure-fit-screen-task.md: the shop's three views stay on a piece's page, each in a box that never
// scrolls. It replaces «the view scrolls inside its box» of seen-piece-measure-views-restore-task.md.
describe('a piece\'s measurements are the shop\'s views, in a box that never scrolls', () => {
  it('the measurements are shown in the view\'s compact arrangement, with the customer\'s values and the shop\'s unit', () => {
    show();
    expect(given()).toMatchObject({ dress: false, template, view: 'data_drawing', values: customer.measurements, measurementUnit: 'cm' });
    expect(given().styleZones).toMatchObject({ parts: ['neck'], values: { collarType: 'classic' } });
    expect(typeof given().onChange).toBe('function');
    expect(document.querySelectorAll('[data-measure-fields] input')).toHaveLength(1);
  });

  it('nothing on the page is given a scroll of its own: the measurements\' box cuts what leaves it', () => {
    show();
    expect(document.querySelector('[data-measure-fields]')!.className).toContain('overflow-hidden');
    expect(document.querySelector('[data-measure-panel]')!.className).toContain('overflow-hidden');
    expect(document.querySelector('[data-order-line-page] [class*="overflow-y-auto"], [data-order-line-page] [class*="overflow-auto"], [data-order-line-page] [class*="overflow-scroll"], [data-order-line-page] [class*="overflow-y-scroll"]')).toBeNull();
  });

  it('the three views\' switch is in the top line, the shop\'s default marked and shown first', () => {
    show();
    const top = document.querySelector('[data-order-top]')!;
    expect(top.querySelector('[data-measure-views]')).toBeTruthy();
    expect(viewTabs().map((b) => b.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
    expect(viewTabs()[2].textContent).toContain('measurements.default_view_mark');
    expect(viewTabs()[0].textContent).not.toContain('measurements.default_view_mark');
    cleanup();
    views.defaultView = 'figure';
    show();
    expect(given().view).toBe('figure');
  });

  it('a switch of view keeps what was typed: the same values go to the other view', () => {
    show();
    press('set-length');
    fireEvent.click(viewTabs()[0]);
    expect(given().view).toBe('data');
    expect(given().values).toMatchObject({ length: 150, shoulder: 46 });
    expect(viewTabs().map((b) => b.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });

  it('a shop that shows one view only has no switch', () => {
    views.enabledViews = ['data']; views.defaultView = 'data';
    show();
    expect(document.querySelector('[data-measure-views]')).toBeNull();
    expect(screen.queryByTestId('make-default')).toBeNull();
    expect(given().view).toBe('data');
  });

  it('«اجعله الافتراضي» is beside the switch, for the view shown and the piece\'s set', () => {
    show();
    const make = screen.getByTestId('make-default');
    expect(document.querySelector('[data-order-top]')!.contains(make)).toBe(true);
    expect(make.getAttribute('data-view')).toBe('data_drawing');
    expect(make.getAttribute('data-set')).toBe('thobe');
    expect(make.getAttribute('data-tenant')).toBe('t1');
    fireEvent.click(viewTabs()[1]);
    expect(screen.getByTestId('make-default').getAttribute('data-view')).toBe('figure');
  });

  it('the top line names the piece and the customer; the page keeps its whole title for a screen reader', () => {
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    expect(page.querySelector('h2')!.textContent).toBe('ثوب 1');
    expect(page.querySelector('[data-order-top-sub]')!.textContent).toBe('فهد العتيبي');
    // The old header of the views («محدد المقاسات البصري») is not on this page.
    expect(page.textContent).not.toContain('measurements.visual_title');
  });

  it('a view with a drawing takes the presses on its own thobe; the marks\' focus stays with the side thobe', () => {
    show();
    expect(given().styleZones.markRef).toBeUndefined();
    expect(typeof stage().zones.markRef).toBe('function');
    press('press-neck-on-view');
    expect(screen.getByRole('dialog', { name: 'part-neck' })).toBeTruthy();
  });

  it('the voice fill is an icon in the top line: what it hears goes to the same measurements', async () => {
    const { onDone } = show();
    const voice = screen.getByRole('button', { name: 'measurements.voice_fill_button' });
    expect(document.querySelector('[data-order-top]')!.contains(voice)).toBe(true);
    expect(voice.textContent).toBe('');
    fireEvent.click(voice);
    press('say-length');
    press('close-voice');
    expect(screen.queryByRole('dialog', { name: 'voice' })).toBeNull();
    expect(given().values).toMatchObject({ length: 151 });
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith('save_customer_measurements', { p_customer_id: 'c1', p_measurements: { ...customer.measurements, length: 151 } });
  });

  it('a browser that cannot listen has no voice icon', () => {
    speech = false;
    show();
    expect(screen.queryByRole('button', { name: 'measurements.voice_fill_button' })).toBeNull();
  });

  it('the list of the measurements the shop turned off is a window from the top line', () => {
    show({ customer: { ...customer, measurements: { ...customer.measurements, old: 12 } } });
    expect(screen.queryByText('retired-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /orders\.fit\.retired/ }));
    expect(screen.getByRole('dialog', { name: 'measurements.retired_title' }).textContent).toBe('retired-list');
  });
});

// The update of 8 December, phase 3-أ: «رسومي» on a computer has no side column.
describe('«رسومي» from 900px: the preferences are around the measurements\' own thobe', () => {
  const figure = () => { views.defaultView = 'figure'; };

  it('no side column: the measurements\' box is the page\'s width, and it is given the preferences to put around its thobe', () => {
    figure();
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    expect(page.querySelector('[data-measure-panel]')).toBeNull();
    expect(screen.queryByTestId('prefs')).toBeNull();
    const fields = page.querySelector('[data-measure-fields]')!;
    expect(fields.parentElement!.className).not.toContain('grid-cols-[');
    expect(given().view).toBe('figure');
    expect(typeof given().around.onAll).toBe('function');
    // With no side thobe, the parts' own buttons are this thobe's: a part's window gives the focus back to them.
    expect(typeof given().styleZones.markRef).toBe('function');
  });

  it('«عرض كل الخيارات» opens the whole list from the box\'s top line', () => {
    figure();
    show();
    press('all-from-figure');
    expect(screen.getByRole('dialog', { name: 'orders.line_page.prefs' })).toBeTruthy();
    expect(screen.getByTestId('all-options')).toBeTruthy();
  });

  it('«إضافات وتطريز» holds the same two fields, saved as before; the button is told when one has something', async () => {
    figure();
    const { onDone } = show();
    expect(document.querySelector('[data-order-line-styles]')).toBeNull();
    expect(screen.getByTestId('around').hasAttribute('data-filled')).toBe(false);
    fireEvent.change(screen.getByLabelText('orders.other_additions'), { target: { value: 'جيب جوال' } });
    fireEvent.change(screen.getByLabelText('orders.embroidery_label'), { target: { value: 'على الصدر' } });
    expect(screen.getByTestId('around').hasAttribute('data-filled')).toBe(true);
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(onDone.mock.calls[0][0].line).toEqual({ additions: 'جيب جوال', embroidery: 'على الصدر' });
  });

  it('the other two views keep the side column; a switch to «رسومي» takes it away and keeps what was typed', () => {
    show();
    expect(document.querySelector('[data-measure-panel]')).toBeTruthy();
    expect(given().around).toBeUndefined();
    fireEvent.change(screen.getByLabelText('orders.other_additions'), { target: { value: 'جيب جوال' } });
    press('set-length');
    fireEvent.click(viewTabs()[1]);
    expect(given().view).toBe('figure');
    expect(document.querySelector('[data-measure-panel]')).toBeNull();
    expect(given().values.length).toBe(150);
    expect((screen.getByLabelText('orders.other_additions') as HTMLInputElement).value).toBe('جيب جوال');
    // And back: the side column again, with the same text.
    fireEvent.click(viewTabs()[0]);
    expect(document.querySelector('[data-measure-panel]')).toBeTruthy();
    expect(given().around).toBeUndefined();
    expect((screen.getByLabelText('orders.other_additions') as HTMLInputElement).value).toBe('جيب جوال');
  });

  it('under 900px «رسومي» keeps its tabs: the preferences stay in their own tab, with the scissors marks on the measurements\' thobe', () => {
    figure();
    wide = false;
    show();
    expect(given().around).toBeUndefined();
    expect(given().styleZones.markRef).toBeUndefined();
    expect(document.querySelector('[data-measure-tabs]')).toBeTruthy();
    expect(document.querySelector('[data-measure-panel]')).toBeTruthy();
  });

  it('measurements this staff member may not see: the piece\'s thobe and its preferences keep their own box', () => {
    figure();
    show({ showMeasurements: false });
    expect(document.querySelector('[data-measure-panel]')).toBeTruthy();
    expect(screen.getByTestId('prefs')).toBeTruthy();
  });
});

describe('the page is the window\'s height', () => {
  it('two columns: the measurements, then the side column -- the piece\'s thobe with what is chosen, the two extras side by side; the bar is the page\'s last part', () => {
    show();
    const page = screen.getByRole('region', { name: 'المقاسات والتفضيلات: ثوب 1' });
    expect(page.className).toContain('min-h-0');
    expect(page.className).toContain('flex-1');
    const bar = page.querySelector('[data-order-actions]')!;
    expect(bar.className).not.toContain('sticky');
    expect(bar.nextElementSibling).toBeNull();
    const fields = page.querySelector('[data-measure-fields]')!;
    const panel = page.querySelector('[data-measure-panel]')!;
    expect(fields.nextElementSibling).toBe(panel);
    expect(fields.parentElement!.className).toContain('grid-cols-[minmax(0,1fr)_clamp(380px,32vw,480px)]');
    expect(panel.querySelector('[data-testid="prefs"]')).toBeTruthy();
    expect(stage().zones).toMatchObject({ parts: ['neck'], values: { collarType: 'classic' } });
    const extras = panel.querySelector('[data-order-line-styles]')!;
    expect(extras.className).toContain('min-[900px]:grid-cols-2');
    expect(extras.contains(screen.getByLabelText('orders.other_additions'))).toBe(true);
    expect(extras.contains(screen.getByLabelText('orders.embroidery_label'))).toBe(true);
    expect(document.querySelector('[data-measure-tabs]')).toBeNull();
    expect(document.querySelector('[data-measure-switch-line]')).toBeNull();
  });

  // The layout guard (e2e/golden/zz-layout-guard.spec.ts) reads the fields at one height as one row, unless they are
  // in columns marked so. The measurements and the side column stand side by side: a measurement's field and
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

  it('under 900px: a tab each -- «المقاسات» (the views\' switch on its own line), «التفضيلات» (the piece\'s thobe), «إضافات»', () => {
    wide = false;
    show();
    const tabs = [...document.querySelectorAll('[data-measure-tabs] button')];
    expect(tabs.map((b) => b.getAttribute('data-tab'))).toEqual(['measures', 'figure', 'extras']);
    const fields = document.querySelector('[data-measure-fields]') as HTMLElement;
    const panel = document.querySelector('[data-measure-panel]') as HTMLElement;
    expect(fields.hidden).toBe(false);
    expect(panel.hidden).toBe(true);
    // The switch: a line of its own, not in the top line; no mark and no «اجعله الافتراضي» on a phone.
    const line = document.querySelector('[data-measure-switch-line]')!;
    expect(line.querySelectorAll('[role="tab"]')).toHaveLength(3);
    expect(document.querySelector('[data-order-top] [data-measure-views]')).toBeNull();
    expect(line.textContent).not.toContain('measurements.default_view_mark');
    expect(screen.queryByTestId('make-default')).toBeNull();
    // The voice icon ends the tabs' line.
    expect(tabs[0].parentElement!.parentElement!.contains(screen.getByRole('button', { name: 'measurements.voice_fill_button' }))).toBe(true);
    fireEvent.click(tabs[1]);
    expect(fields.hidden).toBe(true);
    expect(panel.hidden).toBe(false);
    expect(document.querySelector('[data-measure-switch-line]')).toBeNull();
    expect((document.querySelector('[data-measure-prefs]') as HTMLElement).hidden).toBe(false);
    expect((document.querySelector('[data-order-line-styles]') as HTMLElement).hidden).toBe(true);
    fireEvent.click(tabs[2]);
    expect((document.querySelector('[data-measure-prefs]') as HTMLElement).hidden).toBe(true);
    expect((document.querySelector('[data-order-line-styles]') as HTMLElement).hidden).toBe(false);
  });

  it('a short phone has no line to spare: the switch shares the top line with the piece\'s name', () => {
    wide = false; low = true;
    show();
    expect(document.querySelector('[data-order-top] [data-measure-views]')).toBeTruthy();
    expect(document.querySelector('[data-measure-switch-line]')).toBeNull();
    // The customer's name gives its room to the switch.
    expect(document.querySelector('[data-order-top-sub]')).toBeNull();
    expect(document.querySelector('[data-order-top] h2')!.textContent).toBe('ثوب 1');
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
    // A narrow phone shows a short label in its place, so the number is never cut: one of the two is shown at a time.
    const [whole, short] = [...bar.querySelectorAll('[data-measure-fabric] span')];
    expect(whole.className).toBe('max-[399px]:hidden');
    expect(short.className).toBe('min-[400px]:hidden');
    expect([...bar.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['common.cancel', 'orders.line_page.ok']);
  });
});

describe('what is saved is what it was', () => {
  it('a part\'s choice changes this piece only, on «موافق»; the customer is not written to', async () => {
    const { onDone } = show();
    press('press-neck-on-own');
    press('choose-saudi');
    press('close-part');
    expect(given().styleZones.values).toMatchObject({ collarType: 'saudi' });
    expect(stage().zones.values).toMatchObject({ collarType: 'saudi' });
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
    press('press-neck-on-own');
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
  it('women\'s tailoring: the same views with the dress, no parts, no extras, no voice, no fabric estimate', () => {
    show({ set: 'womens', showStyles: false, piece: 'فستان 1' });
    expect(given().dress).toBe(true);
    expect(given().styleZones).toBeUndefined();
    expect(viewTabs()).toHaveLength(3);
    expect(screen.getByTestId('make-default').getAttribute('data-set')).toBe('womens');
    expect(document.querySelector('[data-measure-panel]')).toBeNull();
    expect(screen.queryByTestId('prefs')).toBeNull();
    expect(screen.queryByLabelText('orders.other_additions')).toBeNull();
    expect(screen.queryByRole('button', { name: 'measurements.voice_fill_button' })).toBeNull();
    expect(document.querySelector('[data-measure-fabric]')!.textContent).toBe('');
    // One column: the measurements take the page's width.
    expect(document.querySelector('[data-measure-fields]')!.parentElement!.className).not.toContain('grid-cols-');
  });

  it('measurements this staff member may not see: the piece\'s thobe and its preferences alone, nothing written to the customer', async () => {
    const { onDone } = show({ showMeasurements: false });
    expect(screen.queryByTestId('compact')).toBeNull();
    expect(document.querySelector('[data-measure-views]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'measurements.voice_fill_button' })).toBeNull();
    expect(screen.getAllByTestId('prefs')).toHaveLength(1);
    press('press-neck-on-own');
    press('choose-saudi');
    ok();
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ line: { collarType: 'saudi' }, measurements: undefined }));
    expect(rpc).not.toHaveBeenCalled();
  });
});

// seen-measure-guard-task.md, phase 4: an unusual measurement asks, never refuses; the required ones still come first.
describe('an unusual measurement at «موافق»', () => {
  it('opens one window instead of saving; «المقاسات صحيحة، احفظ» saves the number as it is', async () => {
    const { onDone } = show();
    press('set-length-odd');
    ok();
    await act(async () => { await Promise.resolve(); });
    expect(rpc).not.toHaveBeenCalled();
    expect(document.querySelector('[data-guard-row="length"]')).not.toBeNull();
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-guard-save]')!);
    await act(async () => { await Promise.resolve(); });
    expect(rpc).toHaveBeenCalledWith('save_customer_measurements', expect.objectContaining({ p_measurements: expect.objectContaining({ length: 1500 }) }));
    expect(onDone).toHaveBeenCalled();
  });
  it('fixed from the window, it is saved straight away with the fix', async () => {
    show();
    press('set-length-odd');
    ok();
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-guard-fix="length"]')!);
    await act(async () => { await Promise.resolve(); });
    expect(rpc).toHaveBeenCalledWith('save_customer_measurements', expect.objectContaining({ p_measurements: expect.objectContaining({ length: 150 }) }));
  });
  it('a required measurement left empty still stops «موافق» first, with no window', async () => {
    show();
    requiredOk.mockReturnValue(false);
    press('set-length-odd');
    ok();
    await act(async () => { await Promise.resolve(); });
    expect(document.querySelector('[data-guard-row]')).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});
