// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : o?.name !== undefined ? `${k}:${o.name}` : k) }),
}));

import { OrderCustomerCard } from './OrderCustomerCard';
import { OrderLineMeasureButton, lineMeasureState } from './OrderLineMeasureButton';

afterEach(() => cleanup());

// seen-order-flow-customer-first-task.md, phase 3.
describe('the order\'s customer card', () => {
  it('shows the name, the mobile and the organisation, and «تغيير العميل»', () => {
    const onChange = vi.fn();
    render(<OrderCustomerCard customer={{ id: 'c1', name: 'مؤسسة الأناقة', phone: '+966560001122', companyName: 'الأناقة للزي الموحد' }} onChange={onChange} />);
    const card = screen.getByRole('group', { name: 'common.customer' });
    expect(card.textContent).toContain('مؤسسة الأناقة');
    expect(card.textContent).toContain('+966560001122');
    expect(card.textContent).toContain('الأناقة للزي الموحد');
    fireEvent.click(screen.getByRole('button', { name: 'orders.customer_card.change' }));
    expect(onChange).toHaveBeenCalled();
  });

  it('while the customer loads it says so; with none, it asks for one and is marked', () => {
    const { rerender } = render(<OrderCustomerCard customer={null} loading onChange={() => {}} />);
    expect(screen.getByRole('status').textContent).toBe('common.loading');
    rerender(<OrderCustomerCard customer={null} error="required" onChange={() => {}} />);
    expect(screen.getByRole('group', { name: 'common.customer' }).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('button', { name: 'orders.customer_card.choose' })).toBeTruthy();
    expect(screen.getByText('required')).toBeTruthy();
  });
});

describe('a piece\'s «المقاسات والتفضيلات» button', () => {
  it('says the measurements are not filled, or complete with how many preferences', () => {
    expect(lineMeasureState({ takesMeasurements: true, hasAny: false, missing: 0, prefs: 0 })).toEqual({ key: 'orders.line_measure.empty', tone: 'warn' });
    expect(lineMeasureState({ takesMeasurements: true, hasAny: true, missing: 2, prefs: 3 })).toEqual({ key: 'orders.line_measure.empty', tone: 'warn' });
    expect(lineMeasureState({ takesMeasurements: true, hasAny: true, missing: 0, prefs: 3 })).toEqual({ key: 'orders.line_measure.complete_prefs', tone: 'ok', count: 3 });
    expect(lineMeasureState({ takesMeasurements: true, hasAny: true, missing: 0, prefs: 0 })).toEqual({ key: 'orders.line_measure.complete', tone: 'ok' });
    // No measurements to take here (or not this staff member's to see): the preferences alone.
    expect(lineMeasureState({ takesMeasurements: false, hasAny: false, missing: 0, prefs: 2 })).toEqual({ key: 'orders.line_measure.prefs', tone: 'ok', count: 2 });
    expect(lineMeasureState({ takesMeasurements: false, hasAny: false, missing: 0, prefs: 0 })).toEqual({ key: 'orders.line_measure.no_prefs', tone: 'muted' });
  });

  it('opens the piece\'s page, and its state is read with it', () => {
    const onOpen = vi.fn();
    render(<OrderLineMeasureButton index={1} state={{ key: 'orders.line_measure.complete_prefs', tone: 'ok', count: 3 }} onOpen={onOpen} />);
    const button = screen.getByRole('button', { name: /orders\.line_measure\.button/ });
    expect(button.id).toBe('order-item-1-measure');
    expect(button.getAttribute('aria-describedby')).toBe('order-item-1-measure-state');
    expect(document.getElementById('order-item-1-measure-state')!.textContent).toBe('orders.line_measure.short_complete_prefs:3');
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalled();
  });
});
