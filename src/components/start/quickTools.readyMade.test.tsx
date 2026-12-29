// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';

// seen-ready-made-vertical-task.md, phase 2 item 3: a ready-made shop's «الوصول السريع» -- «بيع جديد»,
// «إضافة منتج», «المخزون» and «الوردية»; nothing about orders.
let perms: string[] = [];
let config: any;
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role: 'owner' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p), loading: false }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ loading: false, ...config }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: vi.fn() }));
import { useQuickTools } from './quickTools';

afterEach(cleanup);
const OWNER = ['orders.create', 'orders.view', 'orders.update_status', 'customers.create', 'sales.view', 'inventory.view', 'inventory.create', 'shifts.manage'];
const capabilities = (orders_module: boolean, sells_by_length: boolean) => ({
  body_measurements: null, fabric_consumption: false, order_dimensions: false, workshop_term: 'technician', item_term: 'piece', orders_module, sells_by_length,
});
const tools = () => renderHook(() => useQuickTools()).result.current.tools;

describe('a ready-made shop\'s «الوصول السريع»', () => {
  it('sell, add a product, the stock, the shift -- each to its place', () => {
    perms = OWNER;
    config = { modules: ['pos', 'inventory', 'invoicing', 'customers'], isLegacyVertical: false, workflowStages: [], capabilities: capabilities(false, false) };
    expect(tools().map((t) => [t.key, t.to])).toEqual([
      ['new_sale', '/sales'], ['add_product', '/inventory?do=add'], ['stock', '/inventory'], ['shift', '/sales?tab=shifts'],
    ]);
  });

  it('each by its permission', () => {
    perms = ['sales.view', 'inventory.view'];
    config = { modules: ['pos', 'inventory', 'invoicing', 'customers'], isLegacyVertical: false, workflowStages: [], capabilities: capabilities(false, false) };
    expect(tools().map((t) => t.key)).toEqual(['new_sale', 'stock']);
  });

  it('a fabric store (it sells by the metre) keeps its tools as before', () => {
    perms = OWNER;
    config = { modules: ['pos', 'inventory', 'invoicing', 'customers'], isLegacyVertical: false, workflowStages: [], capabilities: capabilities(false, true) };
    expect(tools().map((t) => t.key)).toEqual(['new_customer', 'quick_sale']);
  });

  it('the stock screen opens «إضافة منتج» and the sales screen its shift tab from the link', () => {
    expect(readFileSync('src/components/Inventory/InventoryManager.tsx', 'utf8')).toMatch(/get\('do'\) === 'add'/);
    expect(readFileSync('src/components/Sales.tsx', 'utf8')).toMatch(/get\('tab'\) === 'shifts'/);
  });
});
