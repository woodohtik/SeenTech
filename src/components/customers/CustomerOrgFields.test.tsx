// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-open-verticals-task.md, wave 3 (item 1): an organisation customer's fields.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o?.n ? `${k}:${o.n}` : k) }) }));
import { CustomerOrgFields, type OrgFields } from './CustomerOrgFields';

afterEach(cleanup);
const base: OrgFields = { contactName: '', contactPhone: '', deliveryAddresses: ['أ', 'ب', 'ج', 'د'], depositPercent: '', dueDays: '' };

describe('CustomerOrgFields', () => {
  it('a fifth address, then no more', () => {
    const onChange = vi.fn();
    const { rerender } = render(<CustomerOrgFields value={base} onChange={onChange} />);
    fireEvent.click(screen.getByText('customers.org.add_address'));
    expect(onChange).toHaveBeenLastCalledWith({ deliveryAddresses: ['أ', 'ب', 'ج', 'د', ''] });
    rerender(<CustomerOrgFields value={{ ...base, deliveryAddresses: ['أ', 'ب', 'ج', 'د', 'هـ'] }} onChange={onChange} />);
    expect(screen.queryByText('customers.org.add_address')).toBeNull();
  });
  it('the terms stay in range: deposit up to 100%, days up to 365', () => {
    const onChange = vi.fn();
    render(<CustomerOrgFields value={base} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('customers.org.deposit_percent'), { target: { value: '150' } });
    expect(onChange).toHaveBeenLastCalledWith({ depositPercent: 100 });
    fireEvent.change(screen.getByLabelText('customers.org.due_days'), { target: { value: '30.7' } });
    expect(onChange).toHaveBeenLastCalledWith({ dueDays: 30 });
  });
  // seen-order-speed-number-fields-task.md, phase 3 (batch 4): NumberFields -- text, Arabic digits, empty stays empty.
  it('٣٠ days is 30; emptied is empty, not 0', () => {
    const onChange = vi.fn();
    render(<CustomerOrgFields value={{ ...base, dueDays: 10 }} onChange={onChange} />);
    const days = screen.getByLabelText('customers.org.due_days') as HTMLInputElement;
    expect(days.type).toBe('text');
    fireEvent.focus(days);
    fireEvent.change(days, { target: { value: '٣٠' } });
    expect(onChange).toHaveBeenLastCalledWith({ dueDays: 30 });
    fireEvent.change(days, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ dueDays: '' });
  });
});
