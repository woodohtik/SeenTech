// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { resolveStyleOptions } from '../../constants/styleOptions';
import { STYLE_PREF_KEYS } from '../../utils/customerStylePrefs';

/**
 * seen-customer-page-no-scroll-task.md, phase 3 (before it
 * seen-customer-page-style-prefs-home-tab-task.md, phase 4): «إضافة عميل» is a
 * page the window's height -- a top line, a strip, the measurements and the
 * preferences, the save bar; the organisation and the notes in windows; tabs
 * under 900px. What is saved is as before.
 */
const insert = vi.fn();
const update = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count != null ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      insert: async (row: unknown) => { insert(row); return { error: null }; },
      update: (row: unknown) => ({ eq: async (_c: string, id: string) => { update(row, id); return { error: null }; } }),
    }),
    rpc: async () => ({ data: null, error: null }),
  },
}));
const shop = { capabilities: { body_measurements: 'thobe' as string | null }, vertical: 'mens_tailoring', isLegacyVertical: true, tenantId: 't1' };
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => shop }));
vi.mock('../../hooks/useStyleOptions', () => ({ useStyleOptions: () => ({ groups: resolveStyleOptions([], []), rows: [], reload: () => {} }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'موظف' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: () => true, checkPermission: async () => true }) }));
vi.mock('../../hooks/useMeasurementUnit', () => ({ useMeasurementUnit: () => 'cm' }));
// seen-order-inline-customer-task.md, item 4: a shop that chose none opens on «رسومي» (its preferences around the thobe).
// These cases are the preferences' own box beside the measurements: a shop that chose «بيانات ورسم».
vi.mock('../../hooks/useMeasurementTemplate', async (orig) => {
  const real = await orig<typeof import('../../hooks/useMeasurementTemplate')>();
  return { ...real, useMeasurementTemplate: (...a: Parameters<typeof real.useMeasurementTemplate>) => {
    const got = real.useMeasurementTemplate(...a);
    return { ...got, settings: { ...got.settings, defaultView: 'data_drawing' as const } };
  } };
});
vi.mock('../../hooks/useFabricEstimateSettings', () => ({ useFabricEstimateSettings: () => ({}) }));
vi.mock('../../hooks/useSpeechRecognition', () => ({ isSpeechRecognitionSupported: () => false }));
const requiredOk = vi.fn(() => true);
vi.mock('../measurements/useRequiredMeasurements', () => ({ useRequiredMeasurements: () => ({ ok: () => requiredOk() }) }));
vi.mock('../measurements/compact/CompactMeasurements', () => ({
  CompactMeasurements: (p: { values: object; onChange: (v: object) => void }) => (
    <div data-testid="measurements"><button type="button" onClick={() => p.onChange({ ...p.values, chest: 30 })}>set-chest-odd</button></div>
  ),
}));
const celebrate = vi.fn(async (..._a: unknown[]) => null);
vi.mock('../celebrate/celebrate', () => ({ celebrate: (...a: unknown[]) => celebrate(...a) }));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: async () => {} }));
vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ formError: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn(), handleError: vi.fn() }),
}));

const { default: CustomerForm } = await import('./CustomerForm');

/** The window's width: under 900px the page's parts are tabs. */
const narrow = (on: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: on ? !q.includes('min-width: 900px') && !q.includes('max-height') : false, addEventListener: () => {}, removeEventListener: () => {} })) as any;
};
beforeEach(() => {
  insert.mockReset(); update.mockReset(); requiredOk.mockReset(); requiredOk.mockReturnValue(true); localStorage.clear();
  Object.assign(shop, { capabilities: { body_measurements: 'thobe' }, vertical: 'mens_tailoring', isLegacyVertical: true });
  delete (window as any).matchMedia;
});
afterEach(cleanup);

const page = (customer: any = null) => {
  const onBack = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CustomerForm tenantId="t1" customer={customer} onBack={onBack} />
    </QueryClientProvider>,
  );
  return onBack;
};
const fill = () => {
  fireEvent.change(screen.getByLabelText(/login\.full_name/), { target: { value: 'عميل جديد' } });
  fireEvent.change(screen.getByLabelText(/onboarding\.fields\.phone/), { target: { value: '0551234567' } });
};
const save = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'common.save' })); }); };
const allPrefs = () => { fireEvent.click(document.querySelector('[data-prefs-all]')!); return screen.getByRole('dialog'); };

describe('the customer page, the window\'s height', () => {
  it('a page: its title, its way back, no window and no ×; Esc and «إلغاء» go back', () => {
    const onBack = page();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('pos.add_new_customer');
    fireEvent.click(screen.getByRole('button', { name: 'orders.back_to_customers' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledTimes(3);
  });

  it('the order of its parts: the top line, the strip, the measurements and the preferences, the bar', () => {
    page();
    const form = document.querySelector('form[data-customer-form]')!;
    const parts = [...form.children].map((el) => (el.matches('[data-order-top]') ? 'top' : el.matches('[data-customer-strip]') ? 'strip'
      : el.querySelector('[data-measure-fields]') ? 'work' : el.matches('[data-customer-actions]') ? 'bar' : null)).filter(Boolean);
    expect(parts).toEqual(['top', 'strip', 'work', 'bar']);
    expect(form.querySelector('[data-measure-panel]')).not.toBeNull();
    // No scrolling helpers left: the page never scrolls.
    expect(form.className).not.toContain('scroll-mb');
  });

  it('a new customer with the name and the mobile: saved, none of the 13 preferences in it', async () => {
    const onBack = page();
    fill();
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    const row = insert.mock.calls[0][0];
    expect(row).toMatchObject({ name: 'عميل جديد' });
    for (const key of STYLE_PREF_KEYS) expect(row.measurements, key).not.toHaveProperty(key);
    await waitFor(() => expect(onBack).toHaveBeenCalled());
  });

  it('a new customer saved: «مبروك» asked for the first customer (seen-first-time-celebrations-task.md)', async () => {
    celebrate.mockClear();
    page();
    fill();
    await save();
    await waitFor(() => expect(celebrate).toHaveBeenCalledWith('first_customer'));
  });

  it('editing a customer: no «مبروك»', async () => {
    celebrate.mockClear();
    page({ id: 'c1', name: 'قديم', phone: '0551234567', measurements: {}, styles: {} });
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('«قلاب» and «سعودي» chosen in «عرض كل الخيارات» are saved', async () => {
    page();
    fill();
    const all = allPrefs();
    fireEvent.click(within(all).getByRole('button', { name: 'measurements.style.collarType.classic' }));
    fireEvent.click(within(all).getByRole('button', { name: 'measurements.style.cuttingType.saudi' }));
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0].measurements).toMatchObject({ collarType: 'classic', cuttingType: 'saudi' });
  });

  it('editing: its preferences counted, a rename keeps them; taken back ones go, «مسح» clears them all', async () => {
    const customer = { id: 'c1', name: 'قديم', phone: '0551234567', measurements: { length: 150, collarType: 'mandarin', pocketType: 'visible', closureType: 'buttons' }, styles: {} };
    page(customer);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('customers.edit_customer');
    expect(screen.getByText('customers.fit.prefs_title:3')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/login\.full_name/), { target: { value: 'جديد' } });
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][0].measurements).toMatchObject({ length: 150, collarType: 'mandarin', pocketType: 'visible' });
    expect(update.mock.calls[0][1]).toBe('c1');

    cleanup(); update.mockReset();
    page(customer);
    const all = allPrefs();
    fireEvent.click(within(all).getByRole('button', { name: 'measurements.style.collarType.mandarin' })); // pressed again: taken back
    fireEvent.click(within(all).getByRole('button', { name: 'measurements.style.closureType.buttons' }));
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][0].measurements).not.toHaveProperty('collarType');
    expect(update.mock.calls[0][0].measurements).not.toHaveProperty('closureType');
    expect(update.mock.calls[0][0].measurements).toHaveProperty('pocketType', 'visible');

    cleanup(); update.mockReset();
    page(customer);
    fireEvent.click(screen.getByRole('button', { name: 'customers.fit.clear' }));
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    for (const key of STYLE_PREF_KEYS) expect(update.mock.calls[0][0].measurements, key).not.toHaveProperty(key);
    expect(update.mock.calls[0][0].measurements.length).toBe(150);
  });

  it('«بيانات المنشأة» in a window: saved with the customer, its name on the button; a wrong VAT number opens it', async () => {
    page();
    fill();
    fireEvent.click(document.querySelector('[data-customer-org]')!);
    const org = screen.getByRole('dialog');
    fireEvent.change(within(org).getByLabelText(/customers\.trn_company/), { target: { value: '12345' } });
    fireEvent.click(within(org).getByRole('button', { name: 'orders.fit.done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await save();
    expect(insert).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('dialog').querySelector('[data-order-window="org"]')).not.toBeNull());

    fireEvent.change(screen.getByLabelText(/customers\.company_name_full/), { target: { value: 'مؤسسة الريان' } });
    fireEvent.change(screen.getByLabelText(/customers\.trn_company/), { target: { value: '300000000000003' } });
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.done' }));
    expect(document.querySelector('[data-customer-org]')!.textContent).toContain('مؤسسة الريان');
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0]).toMatchObject({ company_name: 'مؤسسة الريان', vat_number: '300000000000003' });
  });

  it('the notes and «بيانات تجريبية» in a window from the top line: saved; the icon shows there are notes', async () => {
    page();
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'common.notes' }));
    fireEvent.change(screen.getByLabelText('customers.additional_notes'), { target: { value: 'يحب الواسع' } });
    fireEvent.click(screen.getByLabelText(/common\.test_data/));
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.done' }));
    expect(screen.getByRole('button', { name: 'common.notes: orders.fit.has_notes' })).toBeTruthy();
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0]).toMatchObject({ notes: 'يحب الواسع', is_test: true });
  });

  it('editing: the measurements link\'s icons in the top line; a new customer has none', () => {
    page({ id: 'c1', name: 'قديم', phone: '0551234567', measurements: {}, styles: {}, measurementsToken: 'tok' });
    expect(screen.getByRole('button', { name: 'customers.send_measurements_link' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'customers.revoke_measurements_link' })).toBeTruthy();
    cleanup();
    page();
    expect(screen.queryByRole('button', { name: 'customers.revoke_measurements_link' })).toBeNull();
  });

  it('the preferences\' box folds to a strip with the count, from a button in its frame, kept for next time', () => {
    page({ id: 'c1', name: 'قديم', phone: '0551234567', measurements: { collarType: 'mandarin' }, styles: {}, notes: 'واسع' });
    const fold = screen.getByRole('button', { name: 'customers.style_prefs.fold_side' });
    expect(fold.closest('[data-measure-panel]')).not.toBeNull();
    fireEvent.click(fold);
    expect(document.querySelector('[data-measure-panel]')).toBeNull();
    const strip = screen.getByRole('button', { name: 'customers.style_prefs.open_side' });
    expect(strip.textContent).toContain('1');
    expect(screen.getByTitle('customers.style_prefs.notes_written')).toBeTruthy();
    expect(localStorage.getItem('seen.customerPage.sideFolded.s1')).toBe('1');
    expect(document.activeElement).toBe(strip);
    fireEvent.click(strip);
    expect(document.querySelector('[data-measure-panel]')).not.toBeNull();
    expect(localStorage.getItem('seen.customerPage.sideFolded.s1')).toBe('0');
  });

  // seen-measure-guard-task.md, phase 3: an unusual measurement does not stop the save; it is asked about once.
  it('an unusual measurement is asked about at the save, and «المقاسات صحيحة، احفظ» saves it as it is', async () => {
    page();
    fill();
    fireEvent.click(screen.getByText('set-chest-odd'));
    await save();
    await waitFor(() => expect(document.querySelector('[data-guard-row="chest"]')).not.toBeNull());
    expect(insert).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(document.querySelector('[data-guard-save]')!); });
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0].measurements.chest).toBe(30);
  });
});

describe('under 900px: «البيانات», «المقاسات», «التفضيلات»', () => {
  const tabButton = (key: string) => document.querySelector<HTMLButtonElement>(`[data-measure-tabs] [data-tab="${key}"]`)!;
  it('three tabs, «البيانات» first; each shows its own part', () => {
    narrow(true);
    page();
    expect([...document.querySelectorAll('[data-measure-tabs] [data-tab]')].map((b) => b.getAttribute('data-tab'))).toEqual(['data', 'measures', 'figure']);
    expect(document.querySelector('[data-customer-strip]')).not.toBeNull();
    fireEvent.click(tabButton('measures'));
    expect(document.querySelector('[data-customer-strip]')).toBeNull();
    expect((document.querySelector('[data-measure-fields]') as HTMLElement).hidden).toBe(false);
    expect((document.querySelector('[data-measure-panel]') as HTMLElement).hidden).toBe(true);
    fireEvent.click(tabButton('figure'));
    expect((document.querySelector('[data-measure-panel]') as HTMLElement).hidden).toBe(false);
  });

  it('a save with no name opens «البيانات»; a required measurement left empty opens «المقاسات»', async () => {
    narrow(true);
    page();
    fireEvent.click(tabButton('figure'));
    await save();
    await waitFor(() => expect(tabButton('data').getAttribute('aria-pressed')).toBe('true'));
    expect(insert).not.toHaveBeenCalled();

    fill();
    requiredOk.mockReturnValue(false);
    await save();
    expect(tabButton('measures').getAttribute('aria-pressed')).toBe('true');
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('an activity without measurements', () => {
  it('a fabric shop: one box with its fields and the notes on the page, no measurements and no notes window', async () => {
    Object.assign(shop, { capabilities: { body_measurements: null }, vertical: 'fabric_store', isLegacyVertical: false });
    page();
    expect(document.querySelector('[data-measure-fields]')).toBeNull();
    expect(document.querySelector('[data-customer-details]')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'common.notes' })).toBeNull();
    fill();
    fireEvent.change(screen.getByLabelText('customers.additional_notes'), { target: { value: 'جملة' } });
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0]).toMatchObject({ notes: 'جملة' });
  });
});

// seen-order-measure-inline-task.md, phase 1: the measurements' boxes may decide by their own room (the new order's
// page); the customer's page keeps deciding by the window -- the same on both sides of the change.
describe('the customer page decides by the window, as before', () => {
  it('a computer\'s window: two columns, the preferences\' one clamp(380px, 32vw, 480px), no tabs', () => {
    page();
    const work = document.querySelector('[data-measure-fields]')!.parentElement!;
    expect(work.className).toContain('grid-cols-[minmax(0,1fr)_clamp(380px,32vw,480px)]');
    expect(document.querySelector('[data-measure-tabs]')).toBeNull();
    expect((document.querySelector('[data-measure-panel]') as HTMLElement).hidden).toBe(false);
  });
  it('under 900px: tabs, one part at a time', () => {
    narrow(true);
    page();
    expect(document.querySelector('[data-measure-tabs]')).not.toBeNull();
    const work = document.querySelector('[data-measure-fields]')!.parentElement!;
    expect(work.className).not.toContain('grid-cols-');
  });
  it('the page gives its measurements no box of their own to measure', async () => {
    const src = (await import('node:fs')).readFileSync('src/components/customers/CustomerForm.tsx', 'utf8');
    expect(src).toMatch(/useMeasureViews\(\{ dress, showMeasurements: hasBodyMeasurements \}\)/);
  });
});
