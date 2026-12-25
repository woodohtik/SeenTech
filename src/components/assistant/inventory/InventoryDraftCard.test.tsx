// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';

// seen-salem-actions-inventory-task.md, phase 3: the draft card. Nothing is saved before «احفظ»; the save is
// the inventory screen's own (createInventoryItem), once; «عدّل» opens the add form filled in.
const createInventoryItem = vi.fn();
vi.mock('../../../services/inventoryCreate', async (orig) => ({
  ...(await orig<typeof import('../../../services/inventoryCreate')>()),
  createInventoryItem: (...a: unknown[]) => createInventoryItem(...a),
}));
vi.mock('../../../lib/supabase/client', () => ({ supabase: { from: vi.fn() } }));
const loadBranches = vi.fn(async () => [{ id: 'b1', is_main: true }]);
vi.mock('./useInventoryActionContext', () => ({
  useInventoryActionContext: () => ({
    tenantId: 't1', currentStaff: { id: 's1', name: 'فهد' },
    categories: [{ category_key: 'fabric', measure_kind: 'length' }, { category_key: 'ready_made' }],
    categoryOptions: [], loadBranches, loadTaken: vi.fn(),
  }),
}));
const handleError = vi.fn();
const toastError = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ handleError, error: toastError, success: vi.fn() }) }));
const reportCardOutcome = vi.fn();
vi.mock('./reportOutcome', () => ({ reportCardOutcome: (...a: unknown[]) => reportCardOutcome(...a) }));

import { InventoryDraftCard } from './InventoryDraftCard';
import { useSalemEdit } from '../../Inventory/salemEdit';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => { createInventoryItem.mockReset(); handleError.mockReset(); toastError.mockReset(); loadBranches.mockClear(); });
afterEach(cleanup);

const ready = {
  ready: true, missing: [], duplicates: [], supplier: null,
  draft: { name: 'ياباني أبيض', kind: 'fabric', unit: 'roll', rollContent: 30, contentUnit: 'yard', pricePerUnit: 45, openingQuantity: 4, taxType: 'exclusive', minThreshold: 0 },
};
const show = (props: Partial<React.ComponentProps<typeof InventoryDraftCard>> = {}) => {
  const onOutcome = vi.fn();
  render(<MemoryRouter><InventoryDraftCard result={ready as any} onOutcome={onOutcome} {...props} /></MemoryRouter>);
  return onOutcome;
};
const button = (name: string) => screen.getByRole('button', { name });

describe('InventoryDraftCard', () => {
  it('shows what was said, and nothing is saved before «احفظ»', () => {
    show();
    expect(screen.getByText('ياباني أبيض')).toBeTruthy();
    expect(screen.getByText(/45/)).toBeTruthy();
    expect(screen.getByText(/30/)).toBeTruthy();
    expect(screen.queryByText(ar.ai.inventory.supplier)).toBeNull(); // empty: not shown
    expect(createInventoryItem).not.toHaveBeenCalled();
  });

  it('not ready (something to ask first): no card', () => {
    const { container } = render(<MemoryRouter><InventoryDraftCard result={{ ...ready, ready: false, missing: ['pricePerUnit'] } as any} onOutcome={vi.fn()} /></MemoryRouter>);
    expect(container.textContent).toBe('');
  });

  it('«احفظ» saves once through createInventoryItem, then «انضاف ✓» and the button stays off', async () => {
    createInventoryItem.mockResolvedValue({ item: { id: 'i1' }, openingSaved: true });
    const onOutcome = show();
    await act(async () => { fireEvent.click(button(ar.ai.inventory.save)); });
    await waitFor(() => expect(onOutcome).toHaveBeenCalledWith({ status: 'saved', note: 'انحفظ: ياباني أبيض' }));
    expect(createInventoryItem).toHaveBeenCalledTimes(1);
    const [, form, ctx] = createInventoryItem.mock.calls[0];
    expect(form).toMatchObject({ name: 'ياباني أبيض', category: 'fabric', unit: 'roll', rollContent: 30, pricePerUnit: 45, openingBalance: 4 });
    expect(ctx).toMatchObject({ tenantId: 't1', branches: [{ id: 'b1', is_main: true }], currentStaff: { id: 's1', name: 'فهد' } });
    expect(reportCardOutcome).toHaveBeenCalledWith({ tool: 'draftInventoryItem', status: 'saved', itemId: 'i1' });
  });

  it('once saved (the outcome kept on the message): «انضاف ✓», a link to the inventory, no save button', () => {
    show({ outcome: { status: 'saved', note: 'انحفظ: ياباني أبيض' } });
    expect(screen.getByText(ar.ai.inventory.saved)).toBeTruthy();
    expect(screen.getByRole('link', { name: ar.ai.inventory.open_inventory }).getAttribute('href')).toBe('/inventory');
    expect((button(ar.ai.inventory.save) as HTMLButtonElement).disabled).toBe(true);
  });

  it('the save failed: the friendly error, and the button comes back', async () => {
    createInventoryItem.mockRejectedValue({ code: '42501' });
    const onOutcome = show();
    await act(async () => { fireEvent.click(button(ar.ai.inventory.save)); });
    await waitFor(() => expect(handleError).toHaveBeenCalled());
    expect(onOutcome).not.toHaveBeenCalled();
    expect((button(ar.ai.inventory.save) as HTMLButtonElement).disabled).toBe(false);
  });

  it('«عدّل» goes to «المخزون», which opens its add screen filled with the draft; its save ends the card', async () => {
    function InventoryScreen() {
      const { edit } = useSalemEdit();
      return <button type="button" data-testid="add-form" onClick={() => edit?.onSaved({ id: 'i2' })}>{edit?.form.name}|{edit?.form.pricePerUnit}|{edit?.form.category}</button>;
    }
    const onOutcome = vi.fn();
    render(
      <MemoryRouter initialEntries={['/orders']}>
        <Routes>
          <Route path="/orders" element={<InventoryDraftCard result={ready as any} onOutcome={onOutcome} />} />
          <Route path="/inventory" element={<InventoryScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(button(ar.ai.inventory.edit));
    const form = await screen.findByTestId('add-form');
    expect(form.textContent).toBe('ياباني أبيض|45|fabric');
    expect(createInventoryItem).not.toHaveBeenCalled();
    fireEvent.click(form);
    expect(onOutcome).toHaveBeenCalledWith({ status: 'saved', note: 'انحفظ بعد التعديل: ياباني أبيض' });
    expect(reportCardOutcome).toHaveBeenCalledWith({ tool: 'draftInventoryItem', status: 'saved', itemId: 'i2' });
  });

  it('«إلغاء»: the outcome is said, nothing saved', () => {
    const onOutcome = show();
    fireEvent.click(button(ar.ai.inventory.cancel));
    expect(onOutcome).toHaveBeenCalledWith({ status: 'cancelled', note: 'ألغى الموظف المسودة: ياباني أبيض' });
    expect(createInventoryItem).not.toHaveBeenCalled();
  });
});
