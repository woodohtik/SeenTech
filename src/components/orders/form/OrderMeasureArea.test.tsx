// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// seen-order-measure-inline-task.md, phase 2: what a piece's page showed is on the order's page. These cases came
// from OrderLineMeasurePage.test.tsx; what is saved, and the one save, are in TailoringOrderForm.inline.test.tsx.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }), isRtlLang: () => true }));
const views = { enabledViews: ['data', 'figure', 'data_drawing'], defaultView: 'data_drawing' };
const template = [{ key: 'length', slot: 1, required: true, kind: 'builtin', storage: 'column' }];
vi.mock('../../../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: () => ({ template, settings: views }) }));
vi.mock('../../measurements/ThobeStyleZones', () => ({ useStyleParts: () => ({ parts: ['neck'], counts: {} }) }));
vi.mock('../../measurements/RetiredMeasurements', () => ({ RetiredMeasurements: () => <p>retired-list</p>, retiredWithValue: (_t: unknown, v: any) => (v.old ? [{ key: 'old' }] : []) }));
const compact = vi.fn();
vi.mock('../../measurements/compact/CompactMeasurements', () => ({
  CompactMeasurements: (p: any) => {
    compact(p);
    return (
      <div data-testid="compact" data-view={p.view}>
        <button type="button" onClick={() => p.onChange({ ...p.values, length: 150 })}>set-length</button>
        {p.styleZones && p.view !== 'data' && <button type="button" onClick={() => p.styleZones.onPick('neck')}>press-neck-on-view</button>}
        {p.around && <div data-testid="around" data-filled={p.around.extrasFilled ? '' : undefined}><button type="button" onClick={p.around.onAll}>all-from-figure</button>{p.around.extras}</div>}
      </div>
    );
  },
}));
const prefs = vi.fn();
vi.mock('../measure/PrefsStage', () => ({
  PrefsStage: (p: any) => { prefs(p); return <div data-testid="prefs"><button type="button" onClick={() => p.zones.onPick('neck')}>press-neck-on-own</button><button type="button" onClick={p.onAll}>all-from-panel</button></div>; },
}));
vi.mock('../../measurements/MakeDefaultView', () => ({ MakeDefaultView: (p: any) => <span data-testid="make-default" data-view={p.view} data-set={p.setKey} data-tenant={p.tenantId} /> }));
vi.mock('../../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ tenantId: 't1' }) }));
let speech = true;
vi.mock('../../../hooks/useSpeechRecognition', () => ({ isSpeechRecognitionSupported: () => speech }));
vi.mock('../../VoiceMeasurementWizard', () => ({
  default: (p: any) => <div role="dialog" aria-label="voice"><button type="button" onClick={() => p.onChange({ ...p.values, length: 151 })}>say-length</button><button type="button" onClick={p.onClose}>close-voice</button></div>,
}));
vi.mock('./OrderWindow', () => ({ OrderWindow: (p: any) => (p.open ? <div role="dialog" aria-label={p.title}>{p.children}</div> : null) }));
vi.mock('../../measurements/StylePartDialog', () => ({
  default: (p: any) => <div role="dialog" aria-label={`part-${p.part}`}><button type="button" onClick={() => p.onChange('collarType', 'saudi')}>choose-saudi</button><button type="button" onClick={p.onClose}>close-part</button></div>,
}));
vi.mock('../../VisualMeasurements', () => ({ default: () => <div data-testid="all-options" /> }));
let room = { w: 900, h: 470 };
vi.mock('../../../lib/useElementSize', () => ({ useElementSize: () => room }));

import { OrderMeasureArea } from './OrderMeasureArea';

afterEach(() => { cleanup(); vi.clearAllMocks(); views.enabledViews = ['data', 'figure', 'data_drawing']; views.defaultView = 'data_drawing'; speech = true; room = { w: 900, h: 470 }; });

type Props = React.ComponentProps<typeof OrderMeasureArea>;
const onTab = vi.fn();
function Area({ start = { length: 148, shoulder: 46 }, startLine = { collarType: 'classic' }, ...over }: Partial<Props> & { start?: any; startLine?: any }) {
  const [values, setValues] = React.useState<any>(start);
  const [line, setLine] = React.useState<any>(startLine);
  const [tab, setTab] = React.useState<any>(over.tab ?? 'pieces');
  return (
    <OrderMeasureArea wideWindow tab={tab} onTab={(k) => { onTab(k); setTab(k); }} ready="ready" index={0} line={line} service={false} onStyle={(k, v) => setLine((l: any) => ({ ...l, [k]: v }))}
      measures={{ values, setValues, changed: false, invalid: undefined, guard: {} } as any} showMeasurements showStyles set="thobe" unit="cm" pieces={<div data-testid="pieces" />} {...over} />
  );
}
const show = (over: Parameters<typeof Area>[0] = {}) => render(<Area {...over} />);
const press = (name: string) => fireEvent.click(screen.getByText(name));
const given = () => compact.mock.calls.at(-1)![0];
const stage = () => prefs.mock.calls.at(-1)![0];
const viewTabs = () => [...document.querySelectorAll<HTMLElement>('[data-measure-views] [role="tab"]')];
const top = () => screen.getByTestId('pieces').parentElement!;

describe('the measurements on the order\'s page', () => {
  it('the view\'s arrangement with the customer\'s values and the shop\'s unit, beside the piece\'s preferences; two columns of fields', () => {
    show();
    expect(given()).toMatchObject({ dress: false, template, view: 'data_drawing', values: { length: 148, shoulder: 46 }, measurementUnit: 'cm' });
    expect(stage().zones).toMatchObject({ parts: ['neck'], values: { collarType: 'classic' } });
    const fields = document.querySelector('[data-measure-fields]')!;
    const panel = document.querySelector('[data-measure-panel]')!;
    expect(fields.nextElementSibling).toBe(panel);
    expect([fields, panel].map((e) => e.hasAttribute('data-layout-column'))).toEqual([true, true]);
    expect(screen.getByLabelText('orders.embroidery_label').closest('[data-layout-column]')).toBe(panel);
  });

  it('nothing in it is given a scroll', () => {
    show();
    expect(document.querySelector('[data-measure-fields]')!.className).toContain('overflow-hidden');
    expect(document.querySelector('[data-order-measure] [class*="overflow-y-auto"], [data-order-measure] [class*="overflow-auto"], [data-order-measure] [class*="overflow-scroll"]')).toBeNull();
  });

  it('the views, «اجعله الافتراضي» and the voice end the pieces\' line; the shop\'s default is shown first', () => {
    show();
    for (const part of ['[data-measure-views]', '[data-testid="make-default"]', '[data-measure-voice]']) expect(top().querySelector(part), part).toBeTruthy();
    expect(viewTabs().map((b) => b.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
    const make = screen.getByTestId('make-default');
    expect([make.dataset.view, make.dataset.set, make.dataset.tenant]).toEqual(['data_drawing', 'thobe', 't1']);
    fireEvent.click(viewTabs()[1]);
    expect(screen.getByTestId('make-default').dataset.view).toBe('figure');
    cleanup();
    views.defaultView = 'figure';
    show();
    expect(given().view).toBe('figure');
  });

  it('a switch of view keeps what was typed; a shop with one view has no switch', () => {
    show();
    press('set-length');
    fireEvent.click(viewTabs()[0]);
    expect(given()).toMatchObject({ view: 'data', values: { length: 150, shoulder: 46 } });
    cleanup();
    views.enabledViews = ['data']; views.defaultView = 'data';
    show();
    expect(document.querySelector('[data-measure-views]')).toBeNull();
    expect(screen.queryByTestId('make-default')).toBeNull();
  });

  it('the voice fills the same measurements; a browser that cannot listen has no icon', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.voice_fill_button' }));
    press('say-length');
    press('close-voice');
    expect(screen.queryByRole('dialog', { name: 'voice' })).toBeNull();
    expect(given().values).toMatchObject({ length: 151 });
    cleanup();
    speech = false;
    show();
    expect(screen.queryByRole('button', { name: 'measurements.voice_fill_button' })).toBeNull();
  });

  it('the measurements the shop turned off are a window', () => {
    show({ start: { length: 148, old: 12 } });
    fireEvent.click(screen.getByRole('button', { name: /orders\.fit\.retired/ }));
    expect(screen.getByRole('dialog', { name: 'measurements.retired_title' }).textContent).toBe('retired-list');
  });

  it('a press on the thobe, in the view or beside it, opens the part; its choice is the piece\'s at once', () => {
    show();
    press('press-neck-on-view');
    expect(screen.getByRole('dialog', { name: 'part-neck' })).toBeTruthy();
    press('close-part');
    press('press-neck-on-own');
    press('choose-saudi');
    expect(stage().zones.values).toMatchObject({ collarType: 'saudi' });
    expect(given().styleZones.values).toMatchObject({ collarType: 'saudi' });
  });

  it('«عرض كل الخيارات» is a window: the page does not grow', () => {
    show();
    expect(screen.queryByTestId('all-options')).toBeNull();
    press('all-from-panel');
    expect(screen.getByRole('dialog', { name: 'orders.line_page.prefs' }).contains(screen.getByTestId('all-options'))).toBe(true);
  });
});

describe('«رسومي» with room: the preferences are around the measurements\' own thobe', () => {
  it('no box beside it; the whole list and the two extras are reached from it', () => {
    views.defaultView = 'figure';
    show();
    expect(document.querySelector('[data-measure-panel]')).toBeNull();
    expect(screen.queryByTestId('prefs')).toBeNull();
    expect(typeof given().styleZones.markRef).toBe('function');
    expect(screen.getByTestId('around').hasAttribute('data-filled')).toBe(false);
    fireEvent.change(screen.getByLabelText('orders.other_additions'), { target: { value: 'جيب جوال' } });
    expect(screen.getByTestId('around').hasAttribute('data-filled')).toBe(true);
    press('all-from-figure');
    expect(screen.getByTestId('all-options')).toBeTruthy();
    // Back to another view: the box beside it, with the same text.
    fireEvent.click(viewTabs()[0]);
    expect(document.querySelector('[data-measure-panel]')).toBeTruthy();
    expect((screen.getByLabelText('orders.other_additions') as HTMLInputElement).value).toBe('جيب جوال');
  });
});

describe('less room', () => {
  it('a computer\'s window with under 760px for it: the views on their own line, and two tabs', () => {
    room = { w: 560, h: 480 };
    show();
    expect(top().querySelector('[data-measure-views]')).toBeNull();
    expect(viewTabs()).toHaveLength(3);
    const tabs = [...document.querySelectorAll<HTMLElement>('[data-measure-tabs] button')];
    expect(tabs.map((b) => b.dataset.tab)).toEqual(['measures', 'figure']);
    expect([document.querySelector<HTMLElement>('[data-measure-fields]')!.hidden, document.querySelector<HTMLElement>('[data-measure-panel]')!.hidden]).toEqual([false, true]);
    fireEvent.click(tabs[1]);
    expect(onTab).toHaveBeenLastCalledWith('prefs');
    expect([document.querySelector<HTMLElement>('[data-measure-fields]')!.hidden, document.querySelector<HTMLElement>('[data-measure-panel]')!.hidden]).toEqual([true, false]);
    expect(document.querySelector('[data-measure-views]'), 'the views are the measurements\'').toBeNull();
  });

  it('a phone: the page\'s own tabs; the pieces are chosen in «التفضيلات», the views are in «المقاسات»', () => {
    room = { w: 344, h: 477 };
    show({ wideWindow: false, tab: 'measures' });
    expect(document.querySelector('[data-measure-tabs]')).toBeNull();
    expect(screen.queryByTestId('pieces')).toBeNull();
    expect(viewTabs()).toHaveLength(3);
    expect(screen.queryByTestId('make-default')).toBeNull();
    cleanup();
    show({ wideWindow: false, tab: 'prefs' });
    expect(screen.getByTestId('pieces')).toBeTruthy();
    expect(document.querySelector('[data-measure-views]')).toBeNull();
    expect(document.querySelector<HTMLElement>('[data-order-line-styles]')!.hidden, 'the additions and the embroidery with them').toBe(false);
    cleanup();
    show({ wideWindow: false, tab: 'pay' });
    expect(document.querySelector<HTMLElement>('[data-order-measure]')!.hidden).toBe(true);
  });
});

describe('who sees what', () => {
  it('women\'s tailoring: the dress\'s views, no parts, no extras, no voice', () => {
    show({ set: 'womens', showStyles: false });
    expect(given().dress).toBe(true);
    expect(given().styleZones).toBeUndefined();
    expect(screen.getByTestId('make-default').dataset.set).toBe('womens');
    expect(document.querySelector('[data-measure-panel]')).toBeNull();
    expect(screen.queryByLabelText('orders.other_additions')).toBeNull();
    expect(document.querySelector('[data-measure-voice]')).toBeNull();
  });

  it('staff who may not see the measurements: the preferences alone', () => {
    show({ showMeasurements: false });
    expect(screen.queryByTestId('compact')).toBeNull();
    expect(document.querySelector('[data-measure-views], [data-measure-voice], [data-measure-tabs]')).toBeNull();
    expect(screen.getAllByTestId('prefs')).toHaveLength(1);
  });

  it('a service chosen: it says it has no preferences; the measurements stay', () => {
    show({ service: true });
    expect(screen.getByText('orders.fit.service_no_prefs')).toBeTruthy();
    expect(screen.queryByTestId('prefs')).toBeNull();
    expect(screen.queryByLabelText('orders.other_additions')).toBeNull();
    expect(screen.getByTestId('compact')).toBeTruthy();
  });

  it('no customer, or theirs still being read: covered, and nothing on it can be reached', () => {
    show({ ready: 'none' });
    expect(document.querySelector('[data-order-measure-wait]')!.textContent).toBe('orders.customer_field.pick_first');
    expect(screen.getByTestId('compact').closest('[inert]')).toBeTruthy();
    expect(document.querySelector('[data-measure-tools]')!.hasAttribute('inert')).toBe(true);
    cleanup();
    show({ ready: 'loading' });
    expect(document.querySelector('[data-order-measure-wait]')!.textContent).toBe('common.loading');
  });
});

// seen-order-inline-customer-task.md, item 3: the camera is inside «إضافات أخرى» only; its photos are the chosen piece's.
vi.mock('./AdditionsPhotos', () => ({
  AdditionsPhotos: (p: any) => <span data-testid="additions-photos" data-value={p.value.join(',')} data-order={p.orderId}><button type="button" onClick={() => p.onChange([...p.value, 'new'])}>add-photo</button></span>,
}));
describe('a photo for «إضافات أخرى»', () => {
  const photos = { tenantId: 't1', orderId: 'o1', onChange: vi.fn(), onBusyChange: vi.fn(), onUploaded: vi.fn() };
  it('inside the additions\' field, with the piece\'s photos; none in the embroidery\'s', () => {
    show({ photos, startLine: { additions: 'جيب', attributes: { additions_images: ['a', 'b'] } } });
    const camera = screen.getByTestId('additions-photos');
    expect(camera.parentElement!.contains(screen.getByLabelText('orders.other_additions'))).toBe(true);
    expect(camera.parentElement!.contains(screen.getByLabelText('orders.embroidery_label'))).toBe(false);
    expect([camera.dataset.value, camera.dataset.order]).toEqual(['a,b', 'o1']);
    expect(screen.getAllByTestId('additions-photos')).toHaveLength(1);
    press('add-photo');
    expect(photos.onChange).toHaveBeenCalledWith(['a', 'b', 'new']);
  });

  it('left out (a piece\'s own page): no camera', () => {
    show();
    expect(screen.queryByTestId('additions-photos')).toBeNull();
  });
});
