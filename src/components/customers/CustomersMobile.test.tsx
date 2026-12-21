// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// seen-mobile-first-task.md, phase 2: «العملاء» on the phone -- chips by balance, ONE button per card (the
// statement for one who owes), every action in the card's sheet with «حذف» last.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <>{amount}</> }));

import { balanceCounts, CustomersMobile, type CustomersMobileProps } from './CustomersMobile';
import type { Customer } from '../../types';

const C = (id: string, name: string) => ({ id, name, phone: '0500000000' } as Customer);
const LIST = [C('a', 'سالم'), C('b', 'فهد'), C('c', 'ماجد')];
const BAL = { a: 120, b: -40 };

function show(more: Partial<CustomersMobileProps> = {}) {
  const on = { details: vi.fn(), statement: vi.fn(), edit: vi.fn(), measure: vi.fn(), remove: vi.fn() };
  render(
    <MemoryRouter>
      <CustomersMobile customers={LIST} shown={LIST} balances={BAL} orderCounts={{}} balance="all" onBalance={vi.fn()} kind="all" onKind={vi.fn()}
        sort="date" onSort={vi.fn()} measurements can={{ create: true, edit: true, remove: true }} on={on} {...more} />
    </MemoryRouter>,
  );
  return on;
}
afterEach(cleanup);

describe('the customers list on the phone', () => {
  it('counts by balance', () => {
    expect(balanceCounts(LIST, BAL)).toEqual({ all: 3, debtor: 1, creditor: 1, balanced: 1 });
  });

  it('one who owes: the card\'s button is the statement', () => {
    const on = show();
    fireEvent.click(screen.getAllByRole('button', { name: 'customers.account_statement' })[0]);
    expect(on.statement).toHaveBeenCalledWith(LIST[0]);
  });

  it('the card\'s sheet: «حذف» last', () => {
    const on = show();
    fireEvent.click(screen.getByRole('button', { name: 'ماجد' }));
    const names = within(screen.getByRole('dialog')).getAllByRole('button').map((b) => b.textContent?.trim()).filter(Boolean);
    expect(names[names.length - 1]).toBe('common.delete');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'common.delete' }));
    expect(on.remove).toHaveBeenCalledWith('c');
  });
});
