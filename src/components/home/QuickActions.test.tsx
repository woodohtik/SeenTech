// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { readFileSync } from 'node:fs';

let perms: string[] = [];
let config: any;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o?.name ? `${k}:${o.name}` : k), i18n: { language: 'ar' } }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => config }));
const confirm = vi.fn();
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));
const modalProps = vi.fn();
vi.mock('../orders/form/QuickAddCustomerModal', () => ({
  default: (p: any) => { modalProps(p); return <div role="dialog"><button onClick={() => p.onAdded({ id: 'c9', name: 'فهد' })}>stub-save</button></div>; },
}));

import { QuickActions } from './QuickActions';

const COUNTER = ['orders.create', 'customers.create', 'sales.view', 'orders.view', 'orders.update_status'];
const mens = { modules: ['pos', 'orders', 'inventory', 'customers'], isLegacyVertical: true, workflowStages: [] };
afterEach(() => { cleanup(); confirm.mockReset(); modalProps.mockClear(); });
function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p>; }
const show = (set: 'counter' | 'warehouse' = 'counter') => render(
  <MemoryRouter initialEntries={['/dashboard']}>
    <Routes>
      <Route path="/dashboard" element={<><QuickActions tenantId="t1" set={set} /><Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);
const names = () => [...screen.getByRole('navigation', { name: 'home.quick.title' }).querySelectorAll('a, button')].map((e) => e.textContent);
const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

// seen-order-flow-customer-first-task.md, phase 5.
describe('the quick tools on «الرئيسية»', () => {
  it('the counter\'s four tools, each going to its place', () => {
    perms = COUNTER; config = mens;
    show();
    expect(names()).toEqual(['home.quick.new_order', 'home.quick.new_customer', 'home.quick.quick_sale', 'home.quick.deliver_order']);
    // «طلب جديد»: the customer first.
    expect(href('home.quick.new_order')).toBe('/orders/new?from=home');
    expect(href('home.quick.quick_sale')).toBe('/sales');
    expect(href('home.quick.deliver_order')).toBe('/orders?stage=ready');
  });

  it('each tool shows only to whoever has its permission', () => {
    perms = ['sales.view', 'orders.view']; config = mens;
    show();
    expect(names()).toEqual(['home.quick.quick_sale']);
  });

  it('and only in a shop that has its module', () => {
    perms = COUNTER; config = { ...mens, modules: ['pos', 'customers'] };
    show();
    expect(names()).toEqual(['home.quick.new_customer', 'home.quick.quick_sale']);
  });

  it('nothing to show: no row at all', () => {
    perms = []; config = mens;
    show();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('another activity: «تسليم طلب» opens the list on its own ready stage', () => {
    perms = COUNTER;
    config = { modules: [], isLegacyVertical: false, workflowStages: [{ stage_key: 'intake', legacy_status: 'pending' }, { stage_key: 'ready_for_pickup', legacy_status: 'ready' }] };
    show();
    expect(href('home.quick.deliver_order')).toBe('/orders?stage=ready_for_pickup');
  });

  it('«عميل جديد»: the short window, then «تسوي له طلب؟» -- yes opens the order with them', async () => {
    perms = COUNTER; config = mens;
    confirm.mockResolvedValue(true);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'home.quick.new_customer' }));
    expect(modalProps.mock.calls.at(-1)![0]).toMatchObject({ tenantId: 't1', forOrder: false });
    fireEvent.click(screen.getByText('stub-save'));
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/orders/new?from=home&customerId=c9'));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ description: 'home.quick.order_for_customer:فهد' }));
  });

  it('no: stays on «الرئيسية», the window closed', async () => {
    perms = COUNTER; config = mens;
    confirm.mockResolvedValue(false);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'home.quick.new_customer' }));
    fireEvent.click(screen.getByText('stub-save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('where').textContent).toBe('/dashboard');
  });

  it('whoever may not create an order is not asked', async () => {
    perms = ['customers.create']; config = mens;
    show();
    fireEvent.click(screen.getByRole('button', { name: 'home.quick.new_customer' }));
    fireEvent.click(screen.getByText('stub-save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(confirm).not.toHaveBeenCalled();
  });

  it('the warehouse keeper: purchase orders, and those waiting to be received', () => {
    perms = ['suppliers.manage']; config = mens;
    show('warehouse');
    expect(names()).toEqual(['home.quick.purchase_order', 'home.quick.receive_goods']);
    expect(href('home.quick.purchase_order')).toBe('/suppliers?tab=purchase_orders');
    expect(href('home.quick.receive_goods')).toBe('/suppliers?tab=purchase_orders&po=draft');
    cleanup();
    perms = ['inventory.view'];
    show('warehouse');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('the shop\'s own «الرئيسية» has the counter\'s tools under its header too', () => {
    const src = readFileSync('src/components/DashboardOwner.tsx', 'utf8');
    expect(src).toMatch(/<\/Header>\n\s*<QuickActions tenantId=\{tenantId\} set="counter" \/>/);
  });

  it('the lists open where the tools send them', () => {
    expect(readFileSync('src/components/Orders.tsx', 'utf8')).toContain("useState<string>(() => new URLSearchParams(window.location.search).get('stage') ?? '')");
    expect(readFileSync('src/components/Suppliers.tsx', 'utf8')).toContain(".get('tab') === 'purchase_orders' ? 'purchase_orders' : 'suppliers'");
    expect(readFileSync('src/components/PurchaseOrders.tsx', 'utf8')).toContain(".get('po') === 'draft' ? 'draft' : 'all'");
  });
});
