// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { resolveStyleOptions } from '../../constants/styleOptions';
import { STYLE_PREF_KEYS } from '../../utils/customerStylePrefs';

/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 4: «إضافة عميل» is a
 * page with a header and a way back (no window, no ×); its preferences are
 * saved as chosen; an edited customer keeps its own; the side panel folds.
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
vi.mock('../../hooks/useVerticalConfig', () => ({
  useVerticalConfig: () => ({ capabilities: { body_measurements: 'thobe' }, vertical: 'mens_tailoring', isLegacyVertical: true, tenantId: 't1' }),
}));
vi.mock('../../hooks/useStyleOptions', () => ({ useStyleOptions: () => ({ groups: resolveStyleOptions([], []), rows: [], reload: () => {} }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', name: 'موظف' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: () => true, checkPermission: async () => true }) }));
vi.mock('../../hooks/useMeasurementUnit', () => ({ useMeasurementUnit: () => 'cm' }));
vi.mock('../../hooks/useFabricEstimateSettings', () => ({ useFabricEstimateSettings: () => ({}) }));
vi.mock('../../hooks/useSpeechRecognition', () => ({ isSpeechRecognitionSupported: () => false }));
vi.mock('../measurements/useRequiredMeasurements', () => ({ useRequiredMeasurements: () => ({ ok: () => true }) }));
vi.mock('../measurements/MeasurementSelector', () => ({
  MeasurementSelector: (p: { values: object; onChange: (v: object) => void }) => (
    <div data-testid="measurements"><button type="button" onClick={() => p.onChange({ ...p.values, chest: 30 })}>set-chest-odd</button></div>
  ),
}));
vi.mock('../../services/employeeAuditService', () => ({ logEmployeeAction: async () => {} }));
vi.mock('../../contexts/ToastContext', () => ({
  useToast: () => ({ formError: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn(), handleError: vi.fn() }),
}));

const keepAboveBar = vi.fn();
const scrollToPageTop = vi.fn();
vi.mock('../ui/keepFocusAboveBar', () => ({ keepAboveBar: (f: HTMLElement, b: HTMLElement | null) => keepAboveBar(f, b), scrollToPageTop: (el: HTMLElement) => scrollToPageTop(el) }));

const { default: CustomerForm } = await import('./CustomerForm');

beforeEach(() => { insert.mockReset(); update.mockReset(); localStorage.clear(); });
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
const prefsToggle = () => screen.getByRole('button', { name: /customers\.style_prefs\.title/ });
const fill = () => {
  fireEvent.change(screen.getByLabelText(/login\.full_name/), { target: { value: 'عميل جديد' } });
  fireEvent.change(screen.getByLabelText(/onboarding\.fields\.phone/), { target: { value: '0551234567' } });
};
const save = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'common.save' })); }); };

describe('the customer page', () => {
  it('a page: its title, its way back, no window and no ×; Esc and «إلغاء» go back', () => {
    const onBack = page();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('pos.add_new_customer');
    fireEvent.click(screen.getByRole('button', { name: 'orders.back_to_customers' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('button', { name: /إغلاق|close/i })).toBeNull();
  });

  it('a new customer with nothing chosen: none of the 13 saved', async () => {
    const onBack = page();
    expect(prefsToggle().getAttribute('aria-expanded')).toBe('false');
    fill();
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    const row = insert.mock.calls[0][0];
    for (const key of STYLE_PREF_KEYS) expect(row.measurements, key).not.toHaveProperty(key);
    await waitFor(() => expect(onBack).toHaveBeenCalled()); // back to the list after the save
  });

  it('«قلاب» and «سعودي» chosen are saved', async () => {
    page();
    fill();
    fireEvent.click(prefsToggle());
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.cuttingType.saudi' }));
    await save();
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    expect(insert.mock.calls[0][0].measurements).toMatchObject({ collarType: 'classic', cuttingType: 'saudi' });
  });

  it('editing: its preferences shown folded, a rename keeps them; taken back and cleared ones go', async () => {
    const customer = { id: 'c1', name: 'قديم', phone: '0551234567', measurements: { length: 150, collarType: 'mandarin', pocketType: 'visible', closureType: 'buttons' }, styles: {} };
    page(customer);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('customers.edit_customer');
    expect(screen.getByText('customers.style_prefs.count:3')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/login\.full_name/), { target: { value: 'جديد' } });
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][0].measurements).toMatchObject({ length: 150, collarType: 'mandarin', pocketType: 'visible' });
    expect(update.mock.calls[0][1]).toBe('c1');

    cleanup(); update.mockReset();
    page(customer);
    fireEvent.click(prefsToggle());
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.mandarin' })); // pressed again: taken back
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.closureType.buttons' })); // a group that takes only its own values
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][0].measurements).not.toHaveProperty('collarType');
    expect(update.mock.calls[0][0].measurements).not.toHaveProperty('closureType');
    expect(update.mock.calls[0][0].measurements).toHaveProperty('pocketType', 'visible');

    cleanup(); update.mockReset();
    page(customer);
    fireEvent.click(prefsToggle());
    fireEvent.click(screen.getByRole('button', { name: 'customers.style_prefs.clear' }));
    await save();
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    for (const key of STYLE_PREF_KEYS) expect(update.mock.calls[0][0].measurements, key).not.toHaveProperty(key);
    expect(update.mock.calls[0][0].measurements.length).toBe(150);
  });

  it('the side panel folds to a strip with the count, kept for next time; the strip opens it back', () => {
    page({ id: 'c1', name: 'قديم', phone: '0551234567', measurements: { collarType: 'mandarin' }, styles: {}, notes: 'واسع' });
    const panel = document.getElementById(screen.getByRole('button', { name: 'customers.style_prefs.fold_side' }).getAttribute('aria-controls')!)!;
    expect(panel.className).not.toContain('main-1024:hidden');
    fireEvent.click(screen.getByRole('button', { name: 'customers.style_prefs.fold_side' }));
    expect(panel.className).toContain('main-1024:hidden');
    const strip = screen.getByRole('button', { name: 'customers.style_prefs.open_side' });
    expect(strip.textContent).toContain('1');
    expect(screen.getByTitle('customers.style_prefs.notes_written')).toBeTruthy();
    expect(document.querySelector('[data-cols]')!.className).toContain('main-1024:grid-cols-[minmax(0,1fr)_56px]');
    expect(localStorage.getItem('seen.customerPage.sideFolded.s1')).toBe('1');
    fireEvent.click(strip);
    expect(panel.className).not.toContain('main-1024:hidden');
    expect(screen.queryByRole('button', { name: 'customers.style_prefs.open_side' })).toBeNull();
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

  it('a field reached with Tab is kept above the save bar', () => {
    page();
    const notes = document.getElementById('customer-notes')!;
    act(() => notes.focus());
    expect(keepAboveBar).toHaveBeenLastCalledWith(notes, document.querySelector('[data-customer-actions]'));
  });

  it('opens at its top, not at the scroll of the list it came from', () => {
    page();
    expect(scrollToPageTop).toHaveBeenCalledWith(document.querySelector('form[data-customer-form]'));
  });
});
