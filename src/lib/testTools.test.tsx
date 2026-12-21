// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ supabase: {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { setTestTools } from './tenantRow';
import CustomersFilters from '../components/customers/CustomersFilters';

afterEach(() => { cleanup(); setTestTools(false); });

// seen-full-live-audit-2026-12-02-task.md, M9 (question 2): the test-data
// tools were shown to every shop.
describe('the test-data tools', () => {
  it('the stylesheet hides everything marked data-test-tool unless the page is flagged', () => {
    const css = readFileSync('src/index.css', 'utf8').replace(/\s+/g, ' ');
    expect(css).toContain('html:not(.seen-test-tools) [data-test-tool] { display: none !important; }');
  });

  it('the flag is off until a shop flagged for trials turns it on, and off again for the next shop', () => {
    expect(document.documentElement.classList.contains('seen-test-tools')).toBe(false);
    setTestTools(true);
    expect(document.documentElement.classList.contains('seen-test-tools')).toBe(true);
    setTestTools(false);
    expect(document.documentElement.classList.contains('seen-test-tools')).toBe(false);
  });

  it('the customers\' «بيانات تجريبية» filter is marked, and no other filter is', () => {
    render(<CustomersFilters {...({
      voiceSupported: false, search: '', setSearch: () => {}, t: (k: string) => k, showAdvancedFilters: true, setShowAdvancedFilters: () => {},
      balanceFilter: 'all', setBalanceFilter: () => {}, filter: 'all', setFilter: () => {}, sortBy: 'date', setSortBy: () => {}, filteredCustomers: [],
    } as any)} />);
    const marked = [...document.querySelectorAll('[data-test-tool]')];
    expect(marked.length).toBeGreaterThan(0);
    for (const el of marked) expect(el.textContent).toMatch(/test_data/);
    expect(screen.getAllByRole('button').some((b) => !b.hasAttribute('data-test-tool'))).toBe(true);
  });

  it('the order\'s box (in the page\'s ⋯), the customer forms\' boxes and the dashboard\'s delete button are marked', () => {
    const marked = (file: string, near: string) => {
      const src = readFileSync(file, 'utf8');
      const i = src.indexOf(near);
      expect(i, `${file}: ${near}`).toBeGreaterThan(-1);
      return src.slice(Math.max(0, i - 700), i + 200).includes('data-test-tool');
    };
    expect(marked('src/components/orders/form/OrderExtras.tsx', 'id="order-is-test"')).toBe(true);
    expect(marked('src/components/customers/CustomerPageParts.tsx', 'id="isTest"')).toBe(true); // the customer page's notes window (seen-customer-page-no-scroll-task.md)
    expect(marked('src/components/orders/form/QuickAddCustomerModal.tsx', 'id="quick-customer-test"')).toBe(true);
    expect(marked('src/components/home/owner/DeleteTestDataButton.tsx', "{t('dashboard.delete_test_data')}\n      </button>")).toBe(true);
  });
});
