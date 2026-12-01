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
  QuickAddTailor: ({ open, onAdded }: { open: boolean; onAdded: () => void }) => (open ? <button type="button" onClick={onAdded}>stub-save-tailor</button> : null),
}));

import { OrderCustomerField, customerQueryPrefill } from './OrderCustomerField';
import { OrderTailorField } from './OrderTailorField';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
afterEach(() => cleanup());
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

// seen-splash-pickers-style-groups-google-signup-task.md, phase 3.
describe('the order customer field', () => {
  const customers = [{ id: 'c1', name: 'فيصل' }, { id: 'c2', name: 'سالم' }];

  it('«إنشاء عميل جديد» is the first row of the list, and no button beside it', async () => {
    const onCreate = vi.fn(); const onChange = vi.fn();
    render(<OrderCustomerField value="" onChange={onChange} customers={customers} loading={false} onCreate={onCreate} />);
    expect(screen.queryByRole('button', { name: 'orders.add_new_customer' })).toBeNull();
    const field = screen.getByRole('button', { name: 'orders.choose_customer' });
    fireEvent.click(field);
    const rows = await screen.findAllByRole('option');
    expect(rows[0].textContent).toContain('orders.create_customer');
    // «اختر عميل...» is the field's hint, not a row.
    expect(rows.map((r) => r.textContent)).not.toContain('orders.choose_customer');
    fireEvent.click(rows[0]);
    expect(onCreate).toHaveBeenCalledWith('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('while the customers load, the field says so', () => {
    render(<OrderCustomerField value="" onChange={() => {}} customers={[]} loading onCreate={() => {}} />);
    expect(screen.getByRole('button', { name: 'common.loading' })).toBeTruthy();
  });

  it('a long list: a name not found offers «إنشاء عميل: <the name>»', async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, name: `عميل ${i}` }));
    const onCreate = vi.fn();
    render(<OrderCustomerField value="" onChange={() => {}} customers={many} loading={false} onCreate={onCreate} />);
    const input = screen.getByRole('combobox');
    input.focus();
    fireEvent.change(input, { target: { value: 'سلمان' } });
    await tick();
    expect(screen.getAllByRole('option')[1].textContent).toContain('orders.create_customer_named:سلمان');
  });

  it('what was typed fills the new customer: digits the phone, anything else the name', () => {
    expect(customerQueryPrefill('سلمان العتيبي')).toEqual({ initialName: 'سلمان العتيبي' });
    expect(customerQueryPrefill('+966 50 123 4567')).toEqual({ initialPhone: '+966 50 123 4567' });
    expect(customerQueryPrefill('0501234567')).toEqual({ initialPhone: '0501234567' });
    expect(customerQueryPrefill('  ')).toEqual({});
  });
});

describe('the order tailor field', () => {
  function Harness({ canAdd, reload }: { canAdd: boolean; reload: () => Promise<{ id: string; name: string }[]> }) {
    const [value, setValue] = useState('');
    const [tailors, setTailors] = useState([{ id: 't1', name: 'خياط أول' }]);
    return (
      <>
        <OrderTailorField value={value} onChange={setValue} tailors={tailors} canAdd={canAdd} tenantId="tn"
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

  it('the tailor just added is chosen for the order', async () => {
    const reload = vi.fn(async () => [{ id: 't1', name: 'خياط أول' }, { id: 't2', name: 'خياط جديد' }]);
    render(<Harness canAdd reload={reload} />);
    fireEvent.click(screen.getByRole('button', { name: 'orders.assigned_tailor_none' }));
    fireEvent.click((await screen.findAllByRole('option'))[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'stub-save-tailor' }));
    await tick();
    expect(reload).toHaveBeenCalled();
    expect(screen.getByTestId('chosen').textContent).toBe('t2');
  });
});
