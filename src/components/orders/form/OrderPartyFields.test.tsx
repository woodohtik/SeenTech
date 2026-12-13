// @vitest-environment jsdom
import React, { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : k), i18n: { language: 'ar' } }),
}));
vi.mock('../../../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }) }));
// The tailor form itself (its own tests): here, a stand-in that "adds" one.
vi.mock('../../staff/QuickAddTailor', () => ({
  QuickAddTailor: ({ open, onAdded }: { open: boolean; onAdded: () => void }) => (open ? <form onSubmit={(e) => { e.preventDefault(); onAdded(); }}><button type="submit">stub-save-tailor</button></form> : null),
}));

import { customerQueryPrefill } from '../customerPickList';
import { OrderTailorField, OrderTailorWindow } from './OrderTailorField';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
afterEach(() => cleanup());
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

// seen-order-flow-customer-first-task.md: the customer is chosen on the page before
// the order itself, in the strip's field (OrderCustomerField, its own tests --
// seen-order-one-page-customer-task.md). The old dropdown is gone; its rule stays.
describe('the new customer from the search', () => {
  it('what was typed fills the new customer: digits the phone, anything else the name', () => {
    expect(customerQueryPrefill('سلمان العتيبي')).toEqual({ initialName: 'سلمان العتيبي' });
    expect(customerQueryPrefill('+966 50 123 4567')).toEqual({ initialPhone: '+966 50 123 4567' });
    expect(customerQueryPrefill('0501234567')).toEqual({ initialPhone: '0501234567' });
    expect(customerQueryPrefill('  ')).toEqual({});
  });
});

describe('the order tailor field', () => {
  // The window is the parent's to place: outside the order's <form> -- inside
  // it, saving the tailor submitted the page (the order lost, the fields in
  // the address bar). Golden path 5 found it.
  function Harness({ canAdd, reload, onOrderSubmit }: { canAdd: boolean; reload: () => Promise<{ id: string; name: string }[]>; onOrderSubmit?: () => void }) {
    const [value, setValue] = useState('');
    const [adding, setAdding] = useState(false);
    const [tailors, setTailors] = useState([{ id: 't1', name: 'خياط أول' }]);
    return (
      <>
        <form onSubmit={(e) => { e.preventDefault(); onOrderSubmit?.(); }}>
          <OrderTailorField value={value} onChange={setValue} tailors={tailors} onAdd={canAdd ? () => setAdding(true) : undefined} />
        </form>
        <OrderTailorWindow open={adding} onClose={() => setAdding(false)} tailors={tailors} onChoose={setValue} tenantId="tn"
          onReload={async () => { const next = await reload(); setTailors(next); return next; }} />
        <output data-testid="chosen">{value}</output>
      </>
    );
  }

  it('«إضافة خياط» is a row of the list, not a link above it; «بلا تعيين» is the first choice after it', async () => {
    render(<Harness canAdd reload={async () => []} />);
    expect(screen.queryByRole('button', { name: /orders.add_tailor/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'orders.assigned_tailor_none' }));
    const rows = await screen.findAllByRole('option');
    expect(rows[0].textContent).toContain('orders.add_tailor');
    expect(rows[1].textContent).toContain('orders.assigned_tailor_none');
  });

  it('without staff.create: no «إضافة خياط» row', async () => {
    render(<Harness canAdd={false} reload={async () => []} />);
    fireEvent.click(screen.getByRole('button', { name: 'orders.assigned_tailor_none' }));
    const rows = await screen.findAllByRole('option');
    expect(rows.map((r) => r.textContent).join('|')).not.toContain('orders.add_tailor');
  });

  it('the tailor just added is chosen for the order -- and the order itself is not submitted', async () => {
    const reload = vi.fn(async () => [{ id: 't1', name: 'خياط أول' }, { id: 't2', name: 'خياط جديد' }]);
    const onOrderSubmit = vi.fn();
    const { container } = render(<Harness canAdd reload={reload} onOrderSubmit={onOrderSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'orders.assigned_tailor_none' }));
    fireEvent.click((await screen.findAllByRole('option'))[0]);
    const save = await screen.findByRole('button', { name: 'stub-save-tailor' });
    expect(container.querySelector('form')!.contains(save), 'the window is outside the order form').toBe(false);
    fireEvent.click(save);
    await tick();
    expect(reload).toHaveBeenCalled();
    expect(screen.getByTestId('chosen').textContent).toBe('t2');
    expect(onOrderSubmit).not.toHaveBeenCalled();
  });
});
