// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : o?.date !== undefined ? `${k}:${o.date}` : k), i18n: { language: 'en' } }),
}));
const pick = vi.fn();
vi.mock('../customerPickList', async (orig) => ({ ...(await orig<typeof import('../customerPickList')>()), useOrderCustomerPick: (...a: unknown[]) => pick(...a) }));
const modalProps = vi.fn();
vi.mock('./QuickAddCustomerModal', () => ({
  default: (p: any) => { modalProps(p); return <div role="dialog"><button onClick={() => p.onAdded({ id: 'new-1', name: 'جديد' })}>stub-save</button></div>; },
}));
const inlineProps = vi.fn();
vi.mock('./InlineNewCustomer', () => ({
  InlineNewCustomer: (p: any) => {
    inlineProps(p);
    return (
      <div role="group" aria-label="inline-new">
        <button type="button" onClick={() => p.onAdded({ id: 'new-1', name: 'جديد', phone: '0500000000' })}>stub-add</button>
        <button type="button" onClick={() => p.onPick({ id: 'c2', name: 'فيصل الحربي', phone: '0509876543' })}>stub-pick</button>
        <button type="button" onClick={p.onCancel}>stub-cancel</button>
      </div>
    );
  },
}));

import { OrderCustomerField, type FieldCustomer } from './OrderCustomerField';

afterEach(() => { cleanup(); pick.mockReset(); modalProps.mockClear(); inlineProps.mockClear(); });
const rows = [
  { id: 'c1', name: 'فيصل العتيبي', phone: '0551234567', lastOrderAt: '2026-12-02T09:00:00Z' },
  { id: 'c2', name: 'فيصل الحربي', phone: '0509876543', lastOrderAt: null },
  { id: 'c3', name: 'فيصل القحطاني', phone: '0533344455', companyName: 'مؤسسة الريان' },
];
const byId: Record<string, FieldCustomer> = Object.fromEntries([...rows, { id: 'new-1', name: 'جديد', phone: '0500000000' }].map((r) => [r.id, r]));
const state = (over: object = {}) => ({ rows, loading: false, offline: false, failed: false, ...over });

/** The field as the order uses it: the chosen id is the form's. */
function Harness({ canAdd = true, start = '', onChange = vi.fn() }: { canAdd?: boolean; start?: string; onChange?: (id: string) => void }) {
  const [id, setId] = useState(start);
  return <OrderCustomerField tenantId="t1" customer={id ? byId[id] : null} canAdd={canAdd} autoFocus={!id} onChange={(next) => { setId(next); onChange(next); }} />;
}
const box = () => screen.getByRole('combobox', { name: 'common.customer' });
const options = () => within(screen.getByRole('listbox')).getAllByRole('option');

// seen-order-one-page-customer-task.md, phases 1 and 4.
describe('the order\'s customer field', () => {
  it('opens on the page with the cursor in it and the list open (Q1): «عميل جديد» first, then the customers', () => {
    pick.mockReturnValue(state());
    render(<Harness />);
    expect(document.activeElement).toBe(box());
    expect(box().getAttribute('aria-expanded')).toBe('true');
    expect(box().getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
    const list = options();
    expect(list).toHaveLength(4);
    expect(list[0].textContent).toBe('orders.pick.new_customer');
    expect(list[1].textContent).toContain('0551234567');
    expect(list[1].textContent).toContain('orders.pick.last_order:');
    expect(list[3].textContent).toContain('مؤسسة الريان');
  });

  it('searches by name and by mobile: what is typed is what the list is asked for', () => {
    pick.mockReturnValue(state());
    render(<Harness />);
    fireEvent.change(box(), { target: { value: 'فيص' } });
    expect(pick).toHaveBeenLastCalledWith('t1', 'فيص');
    fireEvent.change(box(), { target: { value: '0551' } });
    expect(pick).toHaveBeenLastCalledWith('t1', '0551');
  });

  it('chooses with the mouse: the card takes the field\'s place', () => {
    pick.mockReturnValue(state());
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(options()[2]);
    expect(onChange).toHaveBeenCalledWith('c2');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('group', { name: 'common.customer' }).textContent).toContain('فيصل الحربي');
  });

  it('chooses with the keyboard: ↓ to the first customer, then Enter; ↑ reaches «عميل جديد»', () => {
    pick.mockReturnValue(state());
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    expect(box().getAttribute('aria-activedescendant')).toBe(options()[1].id);
    expect(options()[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(box(), { key: 'ArrowUp' });
    expect(box().getAttribute('aria-activedescendant')).toBe(options()[0].id);
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('c1');
  });

  it('Esc closes the list, and is the list\'s (the page does not leave)', () => {
    pick.mockReturnValue(state());
    render(<Harness />);
    const page = vi.fn((e: KeyboardEvent) => e.defaultPrevented);
    window.addEventListener('keydown', page);
    fireEvent.keyDown(box(), { key: 'Escape' });
    window.removeEventListener('keydown', page);
    expect(box().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(page).not.toHaveBeenCalled();
  });

  // seen-order-inline-customer-task.md, item 1: no window -- the box itself becomes the new customer's fields.
  it('«أضف "…" كعميل جديد» turns the box into the new customer\'s fields with what was typed; the one added is chosen', () => {
    pick.mockReturnValue(state({ rows: [] }));
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.change(box(), { target: { value: 'سالم' } });
    expect(screen.getByText('orders.pick.not_found')).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: /orders.customer_field.add_typed:سالم/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(modalProps).not.toHaveBeenCalled();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(inlineProps).toHaveBeenLastCalledWith(expect.objectContaining({ tenantId: 't1', query: 'سالم' }));
    fireEvent.click(screen.getByRole('button', { name: 'stub-add' }));
    expect(onChange).toHaveBeenCalledWith('new-1');
    expect(screen.getByRole('group', { name: 'common.customer' }).textContent).toContain('جديد');
  });

  it('«اختره» on a mobile another customer has: that customer is chosen', () => {
    pick.mockReturnValue(state());
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(options()[0]);
    fireEvent.click(screen.getByRole('button', { name: 'stub-pick' }));
    expect(onChange).toHaveBeenCalledWith('c2');
  });

  it('× on the new customer: back to the search, with what was typed, the cursor in it', () => {
    pick.mockReturnValue(state());
    render(<Harness />);
    fireEvent.change(box(), { target: { value: 'سال' } });
    fireEvent.click(options()[0]);
    fireEvent.click(screen.getByRole('button', { name: 'stub-cancel' }));
    expect(box().getAttribute('value') ?? (box() as HTMLInputElement).value).toBe('سال');
    expect(document.activeElement).toBe(box());
  });

  it('without customers.create: no «عميل جديد» in the list', () => {
    pick.mockReturnValue(state());
    render(<Harness canAdd={false} />);
    expect(options()).toHaveLength(3);
    expect(screen.queryByText(/orders.pick.new_customer|add_typed/)).toBeNull();
  });

  it('(×) clears the customer and puts the cursor back in the search (Q4)', () => {
    pick.mockReturnValue(state());
    const onChange = vi.fn();
    render(<Harness start="c1" onChange={onChange} />);
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'orders.customer_field.clear' }));
    expect(onChange).toHaveBeenCalledWith('');
    expect(document.activeElement).toBe(box());
    expect(box().getAttribute('aria-expanded')).toBe('true');
  });

  it('offline: the device\'s list, and says so', () => {
    pick.mockReturnValue(state({ offline: true }));
    render(<Harness />);
    expect(screen.getByText('orders.pick.offline')).toBeTruthy();
    expect(options()).toHaveLength(4);
  });

  it('an error colours the field and says what is missing (Q5)', () => {
    pick.mockReturnValue(state());
    const { container } = render(<OrderCustomerField tenantId="t1" customer={null} canAdd error="orders.required" onChange={() => {}} />);
    expect(container.querySelector('[data-order-customer]')!.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('orders.required')).toBeTruthy();
  });
});
