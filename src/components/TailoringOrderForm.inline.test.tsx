// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const t = (k: string, o?: any) => (o && typeof o === 'object' && o.count !== undefined ? `${k}:${o.count}` : k);
const i18n = { language: 'ar' };
vi.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => undefined }, useTranslation: () => ({ t, i18n }) }));
const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn(), formError: vi.fn(), clearFormErrors: vi.fn() };
vi.mock('../contexts/ToastContext', () => ({ useToast: () => toast }));
const confirm = vi.fn();
vi.mock('../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const staff = { id: 's1', name: 'خالد', role: 'owner', branchId: 'b1' };
vi.mock('../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: staff }) }));
let canSee = true;
vi.mock('../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: () => true }) }));
vi.mock('../utils/measurementPrivacy', () => ({ canSeeMeasurements: () => canSee }));
const vertical = { loading: false, unavailable: false, tenantId: 't1', vertical: 'mens_tailoring', workflowStages: [], orderItemFields: [], isLegacyVertical: true, capabilities: { body_measurements: 'thobe', fabric_consumption: true } as any };
vi.mock('../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => vertical }));
vi.mock('../hooks/useVerticalTerms', () => ({ useVerticalTerms: () => t }));
vi.mock('../hooks/useMeasurementUnit', () => ({ useMeasurementUnit: () => 'cm' }));
vi.mock('../hooks/useFabricEstimateSettings', () => ({ useFabricEstimateSettings: () => ({ wasteCm: 10 }) }));
vi.mock('../hooks/useGarmentFabricDefaults', () => ({ useGarmentFabricDefaults: () => ({ defaults: {}, reference: {} }) }));
vi.mock('../hooks/useSpeechRecognition', () => ({ isSpeechRecognitionSupported: () => false }));
vi.mock('../hooks/useCartOffers', () => ({ useCartOffers: () => ({ offers: { lineDiscounts: [], applied: [], total: 0, removed: [], nudges: [] }, excluded: [], toggle: () => {} }) }));
vi.mock('./orders/OrderServiceLines', async (original) => ({
  ...(await original<typeof import('./orders/OrderServiceLines')>()),
  useShopServices: () => [{ id: 'svc1', name: 'تقصير', price: 30, addsToUrgent: false }],
  AddServiceButton: (p: any) => <button type="button" onClick={() => p.onAdd(p.services[0])}>add-service</button>,
}));
const template = [{ key: 'length', slot: 1, required: true, kind: 'builtin', storage: 'column', maxCm: 200 }];
const settings = { enabledViews: ['data', 'figure', 'data_drawing'], defaultView: 'data_drawing' };
vi.mock('../hooks/useMeasurementTemplate', () => ({ useMeasurementTemplate: () => ({ template, settings }) }));
vi.mock('../constants/measurementTemplate', async (original) => ({
  ...(await original<typeof import('../constants/measurementTemplate')>()),
  missingRequired: (_t: unknown, v: any) => (v?.length ? [] : [{ key: 'length' }]),
  fieldLabel: (f: any) => f.key,
}));
const fabrics = [{ id: 'f1', name: 'ياباني', category: 'fabric', content_unit: 'meter', fabric_width_cm: 150 }];
vi.mock('../lib/supabase/client', () => {
  const chain = (data: unknown): any => {
    const q: any = { then: (ok: any) => Promise.resolve({ data, error: null }).then(ok), maybeSingle: async () => ({ data: null, error: null }) };
    for (const k of ['select', 'eq', 'or', 'order', 'in']) q[k] = () => q;
    return q;
  };
  return { supabase: { from: (name: string) => chain(name === 'inventory_items' ? fabrics : []) } };
});
vi.mock('../lib/tenantRow', () => ({ readTenantRow: async () => ({ data: { inventory_strategy: 'centralized' } }) }));
vi.mock('../utils/printManager', () => ({}));
const ensure = vi.fn();
vi.mock('./shift/useShiftGate', () => ({ useShiftGate: () => ({ notice: () => null, window: null, ensure }), depositAfterGate: async (_g: unknown, n: number) => n }));
const create = vi.fn();
vi.mock('../services/tailoringOrderService', () => ({ createTailoringOrder: (...a: unknown[]) => create(...a), markOrderSave: () => {} }));
const saveMeasures = vi.fn();
vi.mock('../services/customerMeasurements', () => ({ saveCustomerMeasurements: (...a: unknown[]) => saveMeasures(...a) }));
vi.mock('./orders/useCustomerStylePrefill', () => ({ useCustomerStylePrefill: () => ({ settled: true, filledFor: '', prefs: () => ({}) }), rememberCustomerStylePrefs: async () => undefined }));
let customers: Record<string, any> = {};
vi.mock('./orders/form/useOrderCustomer', async () => {
  const React = await import('react');
  return {
    useOrderCustomer: (_t: string, id: string) => {
      const [rows, setRows] = React.useState(customers);
      const customer = id ? rows[id] : undefined;
      return {
        customer, measured: !!customer, looking: false, remember: () => {}, measuredCustomer: async () => customer,
        setMeasurements: (cid: string, measurements: any) => setRows((r: any) => ({ ...r, [cid]: { ...r[cid], measurements } })),
      };
    },
  };
});
vi.mock('./orders/form/OrderCustomerField', () => ({ OrderCustomerField: (p: any) => <div data-order-customer data-top={p.onTopLine ? '' : undefined}><button type="button" onClick={() => p.onChange('c1')}>pick-c1</button></div> }));
vi.mock('./ui/DatePicker', () => ({ todayYmd: () => '2026-12-16', DatePicker: (p: any) => <button type="button" onClick={() => p.onChange('2026-12-20')}>{p.value || 'pick-date'}</button> }));
vi.mock('./ui/SmartSelect', () => ({
  SmartSelect: (p: any) => <select aria-label={p.label ?? p.placeholder ?? 'select'} value={p.value} onChange={(e) => p.onChange(e.target.value)}><option value="" />{p.options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>,
}));
vi.mock('./measurements/compact/CompactMeasurements', () => ({
  CompactMeasurements: (p: any) => (
    <div data-testid="measures" data-view={p.view}>
      <input aria-label="length" aria-invalid={p.invalid?.has('length') || undefined} value={p.values.length ?? ''} onChange={(e) => p.onChange({ ...p.values, length: e.target.value === '' ? undefined : Number(e.target.value) })} />
      {p.around && p.around.extras}
    </div>
  ),
}));
vi.mock('./measurements/ThobeStyleZones', () => ({ useStyleParts: () => ({ parts: ['neck'], counts: {} }) }));
vi.mock('./orders/measure/PrefsStage', () => ({ PrefsStage: (p: any) => <div data-testid="prefs" data-collar={p.zones.values.collarType ?? ''}><button type="button" onClick={() => p.zones.onPick('neck')}>press-neck</button></div> }));
vi.mock('./measurements/StylePartDialog', () => ({ default: (p: any) => <div role="dialog" aria-label="part"><button type="button" onClick={() => p.onChange('collarType', 'saudi')}>choose-saudi</button><button type="button" onClick={p.onClose}>close-part</button></div> }));
vi.mock('./VisualMeasurements', () => ({ default: () => null }));
vi.mock('./VoiceMeasurementWizard', () => ({ default: () => null }));
vi.mock('./measurements/MakeDefaultView', () => ({ MakeDefaultView: () => null }));
vi.mock('./staff/QuickAddTailor', () => ({ QuickAddTailor: () => null }));
vi.mock('./orders/OrderImagesField', () => ({ OrderImagesField: (p: any) => <button type="button" onClick={() => p.onChange([...p.value, 't1/o/x.jpg'])}>add-photo</button> }));
const additionsBusy = vi.fn();
vi.mock('./orders/form/AdditionsPhotos', () => ({
  AdditionsPhotos: (p: any) => (
    <button type="button" data-order={p.orderId} onClick={() => { additionsBusy(p.onBusyChange); p.onUploaded(`t1/o/add-${p.value.length}.webp`); p.onChange([...p.value, `t1/o/add-${p.value.length}.webp`]); }}>add-additions-photo</button>
  ),
}));
vi.mock('./ui/keepFocusAboveBar', () => ({ scrollToPageTop: () => undefined }));
vi.mock('./orders/form/OrderSavedSummary', () => ({ default: () => <p>saved-summary</p> }));
vi.mock('./orders/form/OrderPieceTabs', async (original) => {
  const { OrderPieceTabs } = await original<typeof import('./orders/form/OrderPieceTabs')>();
  return { OrderPieceTabs: (p: any) => <OrderPieceTabs {...p} room={2000} /> };
});
let windowW = 1366;
vi.mock('../lib/useMediaQuery', () => ({ useMediaQuery: (q: string) => { const m = /min-width: (\d+)/.exec(q); return m ? windowW >= Number(m[1]) : false; } }));
vi.mock('../lib/useElementSize', () => ({ useElementSize: () => ({ w: windowW >= 900 ? 900 : 360, h: 500 }) }));

import TailoringOrderForm from './TailoringOrderForm';

beforeEach(() => {
  customers = { c1: { id: 'c1', name: 'فهد', phone: '05', measurements: { length: 145 } } };
  windowW = 1366; canSee = true;
  Object.assign(vertical, { isLegacyVertical: true, vertical: 'mens_tailoring', capabilities: { body_measurements: 'thobe', fabric_consumption: true } });
  create.mockResolvedValue({ status: 'created', order: { id: 'o1' } });
  saveMeasures.mockResolvedValue('saved');
  (HTMLElement.prototype as any).getClientRects = function rects(this: HTMLElement) { return this.closest('[hidden]') ? [] : [{}]; };
  (HTMLElement.prototype as any).scrollIntoView = () => undefined;
  window.scrollTo = () => undefined;
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const open = async (props: Partial<React.ComponentProps<typeof TailoringOrderForm>> = {}) => {
  const onClose = vi.fn(); const onCustomerChange = vi.fn();
  render(<TailoringOrderForm tenantId="t1" onClose={onClose} onCustomerChange={onCustomerChange} showReceipt initialCustomerId="c1" {...props} />);
  await act(async () => { await Promise.resolve(); });
  return { onClose, onCustomerChange };
};
const save = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'orders.fit.save_order' })); await new Promise((r) => setTimeout(r, 130)); }); };
/** What an order cannot do without: its day and its piece's fabric. */
const fill = async () => {
  await act(async () => { fireEvent.click(screen.getAllByText('pick-date')[0]); });
  await act(async () => { fireEvent.change(screen.getByLabelText('orders.choose_fabric'), { target: { value: 'f1' } }); });
};
const length = () => screen.getByLabelText('length') as HTMLInputElement;
const pieces = () => [...document.querySelectorAll<HTMLElement>('[data-order-piece]')];

// seen-order-measure-inline-task.md, phases 2 and 3.
describe('the order, the measurements and the preferences in one page', () => {
  it('a computer: the measurements, the preferences, the piece\'s card and the payment together; one save, no page of a piece', async () => {
    await open();
    expect(length().value).toBe('145');
    expect(screen.getByTestId('prefs')).toBeTruthy();
    expect(document.querySelector('[data-order-piece-card]')).toBeTruthy();
    expect(document.querySelector('[data-order-money]')).toBeTruthy();
    expect(document.querySelector('[data-order-tabs]')).toBeNull();
    expect(document.querySelector('#order-item-0-measure')).toBeNull();
    expect(document.querySelectorAll('button[type="submit"]')).toHaveLength(1);
    // The customer, the delivery and the tailor are on the first line.
    const top = document.querySelector('[data-order-top]')!;
    expect(top.querySelector('[data-order-customer]')).toBeTruthy();
    expect(top.textContent).toContain('pick-date');
    // seen-order-notes-photos-visible-task.md: no notes or photos icons there, only the ⋯ with «بيانات تجريبية».
    expect(top.querySelector('[data-order-more] #order-is-test')).toBeTruthy();
    expect(top.querySelector('[data-order-extra]')).toBeNull();
    // The notes and the photos under the payment, before the save; the estimated fabric in the card on a short page.
    const side = document.querySelector('[data-order-side]')!;
    expect(side.querySelector('[data-order-money] ~ [data-order-notes-panel]')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('one press saves the changed measurement on the customer, then makes the order with it', async () => {
    const calls: string[] = [];
    saveMeasures.mockImplementation(async () => { calls.push('measures'); return 'saved'; });
    create.mockImplementation(async () => { calls.push('order'); return { status: 'created', order: { id: 'o1' } }; });
    await open();
    await fill();
    fireEvent.change(length(), { target: { value: '150' } });
    await save();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(calls).toEqual(['measures', 'order']);
    expect(saveMeasures).toHaveBeenCalledWith('c1', { length: 150 });
    expect(create.mock.calls[0][0]).toMatchObject({ customer: { id: 'c1', measurements: { length: 150 } }, queueOnly: false });
    expect(screen.getByText('saved-summary')).toBeTruthy();
  });

  // seen-order-invoice-note-task.md, phase 2, and seen-order-notes-photos-visible-task.md: both notes typed on the page go with the order.
  it('the two notes, typed under the payment, go with the order', async () => {
    await open();
    await fill();
    fireEvent.change(document.getElementById('order-notes')!, { target: { value: 'الكبك مزدوج' } });
    fireEvent.change(document.getElementById('order-invoice-note')!, { target: { value: 'الاستلام بعد العيد' } });
    // a short page: the camera says how many, and opens the photos
    fireEvent.click(screen.getByRole('button', { name: 'orders.notes_panel.camera:0' }));
    fireEvent.click(screen.getByText('add-photo'));
    expect(screen.getByRole('button', { name: 'orders.notes_panel.camera:1' })).toBeTruthy();
    await save();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toMatchObject({ invoiceNote: 'الاستلام بعد العيد', notes: 'الكبك مزدوج', images: ['t1/o/x.jpg'] });
  });

  // seen-order-inline-customer-task.md, item 3: a photo of «إضافات أخرى» is the chosen piece's, saved in its attributes.
  it('a photo of «إضافات أخرى» goes with its piece', async () => {
    await open();
    await fill();
    fireEvent.click(screen.getByText('add-additions-photo'));
    expect(screen.getByText('add-additions-photo').getAttribute('data-order'), 'the order\'s own folder').toBeTruthy();
    expect(typeof additionsBusy.mock.calls[0][0], 'the order waits for it too').toBe('function');
    await save();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0].items[0].attributes.additions_images).toEqual(['t1/o/add-0.webp']);
  });

  it('measurements left as they were are not written to the customer', async () => {
    await open();
    await fill();
    await save();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(saveMeasures).not.toHaveBeenCalled();
  });

  it('the measurements could not be saved: it says so, and no order is made', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    saveMeasures.mockRejectedValue(new Error('forbidden'));
    await open();
    await fill();
    fireEvent.change(length(), { target: { value: '150' } });
    await save();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('orders.measurements_update_failed'));
    expect(create).not.toHaveBeenCalled();
    expect(length().value).toBe('150');
  });

  it('no connection: the measurements wait, and the order waits behind them', async () => {
    saveMeasures.mockResolvedValue('queued');
    create.mockResolvedValue({ status: 'queued', order: { id: 'o1' } });
    await open();
    await fill();
    fireEvent.change(length(), { target: { value: '150' } });
    await save();
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].queueOnly).toBe(true);
  });

  it('a required measurement empty: the save stops, the field is marked and has the cursor', async () => {
    customers.c1.measurements = {};
    await open();
    await fill();
    await save();
    expect(create).not.toHaveBeenCalled();
    expect(length().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(length());
    expect(toast.error).toHaveBeenCalledWith('measurements.required_missing');
  });

  it('an unusual one is asked about once; confirmed, the same press goes on to the order', async () => {
    await open();
    await fill();
    fireEvent.change(length(), { target: { value: '1500' } });
    await save();
    expect(create).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(document.querySelector<HTMLButtonElement>('[data-guard-save]')!); await new Promise((r) => setTimeout(r, 30)); });
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(saveMeasures).toHaveBeenCalledWith('c1', { length: 1500 });
  });

  it('Enter in a field makes no order: no field is inside the order\'s form', async () => {
    await open();
    const form = document.querySelector('form')!;
    expect(form.querySelector('input, select, textarea, button')).toBeNull();
    expect((length() as any).form).toBeNull();
  });
});

describe('the pieces', () => {
  it('choosing «ثوب 2» shows its preferences and additions; the measurements stay', async () => {
    await open({ initialLines: [{ garmentType: 'ثوب', collarType: 'classic', additions: 'جيب' }, { garmentType: 'ثوب', collarType: 'round' }] });
    expect(screen.getByTestId('prefs').getAttribute('data-collar')).toBe('classic');
    expect((screen.getByLabelText('orders.other_additions') as HTMLInputElement).value).toBe('جيب');
    fireEvent.click(pieces()[1]);
    expect(screen.getByTestId('prefs').getAttribute('data-collar')).toBe('round');
    expect((screen.getByLabelText('orders.other_additions') as HTMLInputElement).value).toBe('');
    expect(length().value).toBe('145');
    fireEvent.click(screen.getByText('press-neck'));
    fireEvent.click(screen.getByText('choose-saudi'));
    expect(screen.getByTestId('prefs').getAttribute('data-collar')).toBe('saudi');
    fireEvent.click(pieces()[0]);
    expect(screen.getByTestId('prefs').getAttribute('data-collar')).toBe('classic');
  });

  it('a new piece is chosen at once; deleting the chosen one leaves the one before it', async () => {
    await open();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'orders.add_tailoring' })); });
    expect(pieces()).toHaveLength(2);
    expect(pieces()[1].getAttribute('aria-pressed')).toBe('true');
    // seen-order-inline-customer-task.md, item 2: the bin is on the chosen piece's button; «تراجع» brings it back.
    expect(screen.queryByRole('button', { name: 'common.delete' }), 'no bin on the card').toBeNull();
    await act(async () => { fireEvent.change(screen.getByLabelText('orders.other_additions'), { target: { value: 'جيب داخلي' } }); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'orders.fit.remove_piece' })); });
    expect(pieces()).toHaveLength(1);
    expect(pieces()[0].getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('orders.fit.piece_removed')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'orders.fit.undo' })); });
    expect(pieces()).toHaveLength(2);
    expect(pieces()[1].getAttribute('aria-pressed'), 'back in its place, chosen').toBe('true');
    expect((screen.getByLabelText('orders.other_additions') as HTMLInputElement).value, 'with what it had').toBe('جيب داخلي');
    expect(screen.queryByText('orders.fit.piece_removed')).toBeNull();
  });

  it('a service has no preferences; the measurements stay', async () => {
    await open();
    await act(async () => { fireEvent.click(screen.getByText('add-service')); });
    expect(screen.getByTestId('order-service-line')).toBeTruthy();
    expect(screen.queryByTestId('prefs')).toBeNull();
    expect(screen.getByText('orders.fit.service_no_prefs')).toBeTruthy();
    expect(length().value).toBe('145');
  });

  it('a piece with its fabric missing is marked and opened by the save', async () => {
    await open({ initialLines: [{ garmentType: 'ثوب', fabric: 'ياباني', fabricId: 'f1' }, { garmentType: 'ثوب' }] });
    await act(async () => { fireEvent.click(screen.getAllByText('pick-date')[0]); });
    await save();
    expect(create).not.toHaveBeenCalled();
    expect(pieces()[1].getAttribute('aria-pressed')).toBe('true');
    expect(pieces()[1].hasAttribute('data-piece-bad')).toBe(true);
    expect(pieces()[0].hasAttribute('data-piece-bad')).toBe(false);
  });

  it('an old address of a piece\'s page opens the order with that piece chosen', async () => {
    await open({ initialPiece: 1, initialLines: [{ garmentType: 'ثوب' }, { garmentType: 'ثوب' }] });
    expect(pieces()[1].getAttribute('aria-pressed')).toBe('true');
  });
});

describe('before a customer, and leaving', () => {
  it('no customer yet: the measurements and the preferences are covered, and say who comes first', async () => {
    await open({ initialCustomerId: undefined });
    expect(document.querySelector('[data-order-measure-wait]')!.textContent).toContain('orders.customer_field.pick_first');
    expect(length().closest('[inert]')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText('pick-c1')); });
    expect(document.querySelector('[data-order-measure-wait]')).toBeNull();
    expect(length().closest('[inert]')).toBeNull();
    expect(length().value).toBe('145');
  });

  it('leaving with nothing changed asks nothing; after a measurement or a preference it asks first', async () => {
    const { onClose } = await open();
    const back = () => fireEvent.click(document.querySelector('[data-order-top] button')!);
    await act(async () => { back(); });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.change(length(), { target: { value: '150' } });
    confirm.mockResolvedValueOnce(false);
    await act(async () => { back(); });
    expect(confirm).toHaveBeenCalledWith('orders.fit.discard_confirm');
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.change(length(), { target: { value: '145' } });
    fireEvent.change(screen.getByLabelText('orders.embroidery_label'), { target: { value: 'على الصدر' } });
    confirm.mockResolvedValueOnce(true);
    await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('Esc with a window open is the window\'s, not the page\'s', async () => {
    const { onClose } = await open();
    fireEvent.click(screen.getByText('press-neck'));
    await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('a phone: four tabs', () => {
  const tabs = () => [...document.querySelectorAll<HTMLElement>('[data-order-tabs] [data-tab]')];
  const tab = (key: string) => document.querySelector<HTMLElement>(`[data-order-tabs] [data-tab="${key}"]`)!;
  const visible = (selector: string) => { const el = document.querySelector(selector); return !!el && !el.closest('[hidden]'); };

  it('the pieces, the measurements, the preferences, the payment: one at a time, the save always there', async () => {
    windowW = 390;
    await open();
    expect(tabs().map((b) => b.dataset.tab)).toEqual(['pieces', 'measures', 'prefs', 'pay']);
    expect([visible('[data-order-piece-card]'), visible('[data-testid="measures"]'), visible('[data-order-money]')]).toEqual([true, false, false]);
    expect(visible('[data-order-notes-panel]'), 'the notes and the photos are in the payment tab').toBe(false);
    fireEvent.click(tab('measures'));
    expect([visible('[data-order-piece-card]'), visible('[data-testid="measures"]'), visible('[data-testid="prefs"]')]).toEqual([false, true, false]);
    fireEvent.click(tab('prefs'));
    expect([visible('[data-testid="measures"]'), visible('[data-testid="prefs"]'), visible('[data-order-line-styles]')]).toEqual([false, true, true]);
    fireEvent.click(tab('pay'));
    expect([visible('[data-order-money]'), visible('[data-order-when]'), visible('[data-order-notes-panel]')]).toEqual([true, true, true]);
    expect(screen.getByRole('button', { name: 'orders.fit.save_order' })).toBeTruthy();
    expect(document.querySelector('[data-order-bar-total]')).toBeTruthy();
  });

  it('the save opens the first tab with something missing, and marks them', async () => {
    windowW = 390;
    customers.c1.measurements = {};
    await open();
    await fill();
    fireEvent.click(tab('prefs'));
    await save();
    expect(tab('measures').getAttribute('aria-pressed')).toBe('true');
    expect(tab('measures').hasAttribute('data-tab-bad')).toBe(true);
    expect(document.activeElement).toBe(length());
    cleanup();
    await open();
    fireEvent.click(tab('pay'));
    await save();
    // The delivery's day is missing in the open tab: it stays; the pieces' tab is marked.
    expect(tab('pay').getAttribute('aria-pressed')).toBe('true');
    expect(tab('pieces').hasAttribute('data-tab-bad')).toBe(true);
    fireEvent.click(tab('prefs'));
    await save();
    expect(tab('pieces').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('who and what sees it', () => {
  it('staff who may not see the measurements: the preferences alone', async () => {
    canSee = false;
    await open();
    expect(screen.queryByTestId('measures')).toBeNull();
    expect(screen.getByTestId('prefs')).toBeTruthy();
  });

  it('an activity with neither measurements nor preferences keeps the page it had', async () => {
    Object.assign(vertical, { isLegacyVertical: false, vertical: 'furniture', capabilities: { body_measurements: null, fabric_consumption: true } });
    await open();
    expect(document.querySelector('[data-order-measure]')).toBeNull();
    expect(document.querySelector('[data-order-row]')).toBeTruthy();
    expect(document.querySelector('[data-order-strip] [data-order-customer]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'orders.confirm_create_order' })).toBeTruthy();
  });
});
