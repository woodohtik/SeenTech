// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-full-live-test-2026-12-13-task.md, ت13: «الظهور في POS» was a column of «المخزون» in a men's tailoring shop
// whose selling screen is off. It shows only while the selling screen is on (isPosOn), in the table and the cards.
vi.mock('../PriceDisplay', () => ({ PriceDisplay: () => <span>0</span> }));
vi.mock('./InventoryBranchExpandedRow', () => ({ default: () => null }));
vi.mock('./VariantThumbs', () => ({ VariantThumbs: () => null }));
vi.mock('./ConvertToRemnantDialog', () => ({ remnantAgeDays: () => 0 }));
import InventoryCatalogTable from './InventoryCatalogTable';
import InventoryCatalogCards from './InventoryCatalogCards';

afterEach(cleanup);
const item = { id: 'i1', name: 'ثوب', category: 'ready_made', unit: 'piece', pricePerUnit: 100, showInPos: true, minThreshold: 0, stock: {} } as never;
const t = ((k: string) => k) as never;
const noop = () => {};
const common = {
  t, pagedItems: [item], filteredItems: [item], getTotalStock: () => 5, expandedItem: null, setExpandedItem: noop, selectedItemIds: [], setSelectedItemIds: noop,
  tenantVariantsByItem: new Map(), categoryLabels: new Map(), setEditingItem: noop, setShowEditModal: noop, hasPermission: () => true,
  setSelectedItemForAdjustment: noop, setShowAdjustmentModal: noop, setRollsItem: noop, setLabelsItem: noop, vertical: 'mens_tailoring',
  setRemnantItem: noop, setSelectedItemForConversion: noop, setShowConversionModal: noop, handleDeleteItem: noop, branches: [], getStockForBranch: () => 0,
};
const T = common as unknown as React.ComponentProps<typeof InventoryCatalogTable>;
const C = common as unknown as React.ComponentProps<typeof InventoryCatalogCards>;

describe('«الظهور في POS»', () => {
  it('no column and no line while the selling screen is off', () => {
    render(<><InventoryCatalogTable {...T} posOn={false} /><InventoryCatalogCards {...C} posOn={false} /></>);
    expect(screen.queryByText('inventory.visible_in_pos')).toBeNull();
    expect(screen.queryByText('inventory.status_visible')).toBeNull();
  });
  it('shown, as before, while it is on', () => {
    render(<><InventoryCatalogTable {...T} posOn /><InventoryCatalogCards {...C} posOn /></>);
    expect(screen.getAllByText('inventory.visible_in_pos')).toHaveLength(2);
  });
});
