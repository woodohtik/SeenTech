// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-permissions-audit-2026-12-10-task.md, phase 3: the edit window saves to
// inventory_items and inventory_variants, which ask for inventory.edit. An
// employee who only sees the stock (a cashier) does not get the edit button.
vi.mock('../PriceDisplay', () => ({ PriceDisplay: () => null }));
vi.mock('./VariantThumbs', () => ({ VariantThumbs: () => null }));
vi.mock('./ConvertToRemnantDialog', () => ({ remnantAgeDays: () => 0 }));

import InventoryCatalogCards from './InventoryCatalogCards';
import InventoryCatalogTable from './InventoryCatalogTable';

afterEach(cleanup);

const item: any = {
  id: 'i1', name: 'قماش', sku: 'Q-1', category: 'other', unit: 'piece', baseUnit: 'piece', conversionRate: 1,
  pricePerUnit: 10, minThreshold: 0, showInPos: true,
};
const t: any = (k: string) => k;
function props(perms: string[], it: any = item): any {
  const noop = () => {};
  return {
    t, pagedItems: [it], filteredItems: [it], getTotalStock: () => 5, expandedItem: null, setExpandedItem: noop,
    selectedItemIds: [], setSelectedItemIds: noop, tenantVariantsByItem: {}, categoryLabels: new Map(),
    setEditingItem: noop, setShowEditModal: noop, hasPermission: (k: string) => perms.includes(k),
    setSelectedItemForAdjustment: noop, setShowAdjustmentModal: noop, setRollsItem: noop, setLabelsItem: noop,
    vertical: 'tailoring', setRemnantItem: noop, setSelectedItemForConversion: noop, setShowConversionModal: noop,
    handleDeleteItem: noop, branches: [], getStockForBranch: () => 0,
  };
}

describe('the stock list: the edit button needs inventory.edit', () => {
  it('cards: shown with inventory.edit, hidden with only inventory.view', () => {
    render(<InventoryCatalogCards {...props(['inventory.view', 'inventory.edit'])} />);
    expect(screen.getByLabelText('common.edit')).toBeTruthy();
    cleanup();
    render(<InventoryCatalogCards {...props(['inventory.view'])} />);
    expect(screen.queryByLabelText('common.edit')).toBeNull();
  });

  it('table: shown with inventory.edit, hidden with only inventory.view', () => {
    render(<table><tbody><InventoryCatalogTable {...props(['inventory.view', 'inventory.edit'])} /></tbody></table>);
    expect(screen.getByTitle('common.edit')).toBeTruthy();
    cleanup();
    render(<table><tbody><InventoryCatalogTable {...props(['inventory.view'])} /></tbody></table>);
    expect(screen.queryByTitle('common.edit')).toBeNull();
  });
});

// The unit conversion (record_uom_conversion) asks for inventory.edit (Q4): its
// menu entry follows the same key, not inventory.create.
describe('the stock list: «فك وتحويل يدوي» needs inventory.edit', () => {
  const cloth = { ...item, id: 'i2', category: 'fabric', unit: 'roll', baseUnit: 'meter', conversionRate: 50 };
  const convert = 'inventory.manual_convert_action';
  for (const [name, view] of [
    ['cards', (p: any) => <InventoryCatalogCards {...p} />],
    ['table', (p: any) => <table><tbody><InventoryCatalogTable {...p} /></tbody></table>],
  ] as const) {
    it(`${name}: with inventory.edit alone it is there; with inventory.create alone it is not`, () => {
      render(view(props(['inventory.view', 'inventory.edit'], cloth)));
      fireEvent.click(screen.getByLabelText('common.actions'));
      expect(screen.getByText(convert)).toBeTruthy();
      cleanup();
      render(view(props(['inventory.view', 'inventory.create'], cloth)));
      fireEvent.click(screen.getByLabelText('common.actions'));
      expect(screen.queryByText(convert)).toBeNull();
    });
  }
});
