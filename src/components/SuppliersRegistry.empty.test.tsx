// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, ت19: with no suppliers, «الموردين» showed the table's header in one card and
// «لا يوجد موردين…» in a second card under it. One card now: its title, then the empty state, no table header.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../contexts/ToastContext', () => ({ useToast: () => ({ handleError: () => {} }) }));
vi.mock('../services/supplierAccountsService', () => ({ getSupplierTransactions: async () => [] }));
vi.mock('./PriceDisplay', () => ({ PriceDisplay: () => null }));
import SuppliersRegistry from './SuppliersRegistry';

afterEach(cleanup);
const noop = () => {};

it('no suppliers: the empty state inside the registry card, with no table', () => {
  const { container } = render(<SuppliersRegistry suppliers={[]} tenantId="t1" searchTerm="" onSelectLedger={noop} onOpenPayout={noop} onEdit={noop} onDelete={noop}
    empty={<p>procurement.no_suppliers_registered</p>} />);
  const card = container.firstElementChild!;
  expect(card.textContent).toContain('procurement.registry_title');
  expect(card.textContent).toContain('procurement.no_suppliers_registered');
  expect(container.querySelector('table')).toBeNull();
  expect(screen.queryByText('procurement.supplier_name_contact')).toBeNull();
});

it('«الموردين» hands the empty state to the registry, not to a card of its own', () => {
  const src = readFileSync('src/components/Suppliers.tsx', 'utf8');
  expect(src).toMatch(/<SuppliersRegistry[\s\S]*?empty=\{/);
  expect(src.match(/procurement\.no_suppliers_registered/g)).toHaveLength(1);
  expect(src).not.toContain('border-dashed border-border">\n                  <Users');
});
