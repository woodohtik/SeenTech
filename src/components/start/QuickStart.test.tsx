// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, renderHook } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// seen-quick-start-and-no-scroll-order-task.md, phase 1: «الوصول السريع».
let perms: string[] = [];
let config: any;
let staff: any = { id: 's', role: 'owner', name: 'نعمان الخياط' };
let loading = false;
let ready: number | undefined;
let late: string[] | undefined;
const readingsFor = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o && typeof o === 'object' ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar' } }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: staff }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p), loading }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ loading: false, ...config }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }), localeOf: () => 'ar-SA-u-ca-gregory-nu-latn' }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: async () => ({ data: { name: 'خياط الأناقة' } }) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: (o: any) => ({ data: o.enabled ? ready : undefined }) }));
vi.mock('../home/openOrderReadings', () => ({ useOpenOrderReadings: (id: string) => { readingsFor(id); return { data: id && late ? { raw: { late: { ids: late } } } : undefined }; } }));
vi.mock('../PageSkeleton', () => ({ default: () => <p>skeleton</p> }));
const confirm = vi.fn();
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm }) }));
const modalProps = vi.fn();
vi.mock('../orders/form/QuickAddCustomerModal', () => ({
  default: (p: any) => { modalProps(p); return <div role="dialog"><button onClick={() => p.onAdded({ id: 'c9', name: 'فهد' })}>stub-save</button></div>; },
}));

import QuickStart, { looksLikeMobile, searchTarget } from './QuickStart';
import { useQuickTools } from './quickTools';

const COUNTER = ['orders.create', 'customers.create', 'sales.view', 'orders.view', 'orders.update_status'];
const mens = { modules: ['pos', 'orders', 'inventory', 'customers'], isLegacyVertical: true, workflowStages: [] };
afterEach(() => {
  cleanup(); confirm.mockReset(); modalProps.mockClear(); readingsFor.mockClear();
  staff = { id: 's', role: 'owner', name: 'نعمان الخياط' }; loading = false; ready = undefined; late = undefined;
});
function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}{l.search}</p>; }
const show = () => render(
  <MemoryRouter initialEntries={['/start']}>
    <Routes>
      <Route path="/start" element={<><QuickStart tenantId="t1" /><Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);
const tiles = () => [...document.querySelectorAll('[data-tool]')].map((e) => e.getAttribute('data-tool') as string);
const tile = (key: string) => document.querySelector(`[data-tool="${key}"]`) as HTMLElement;
const where = () => screen.getByTestId('where').textContent;

describe('the tools of «الوصول السريع»', () => {
  it('the counter\'s five tiles, «طلب جديد» first, each going to its place', () => {
    perms = COUNTER; config = mens;
    show();
    // The shop's day, in its order (seen-home-order-login-polish-task.md, decision 1).
    expect(tiles()).toEqual(['new_order', 'deliver_order', 'today_orders', 'new_customer', 'quick_sale']);
    // «طلب جديد»: the customer first, and back here after it.
    expect(tile('new_order').getAttribute('href')).toBe('/orders/new?from=start');
    expect(tile('deliver_order').getAttribute('href')).toBe('/orders?stage=ready');
    expect(tile('quick_sale').getAttribute('href')).toBe('/sales');
    expect(tile('today_orders').getAttribute('href')).toBe('/orders?due=today');
  });

  it('each tile is a link or a button with its name and its line', () => {
    perms = COUNTER; config = mens;
    show();
    expect(screen.getByRole('link', { name: /start\.tools\.new_order\.name.*start\.tools\.new_order\.hint/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /start\.tools\.new_customer\.name/ })).toBeTruthy();
    for (const key of tiles()) expect(tile(key).tabIndex, key).toBe(0);
  });

  it('a tool without its permission is not there, and the rest close up', () => {
    perms = ['sales.view', 'orders.view']; config = mens;
    show();
    expect(tiles()).toEqual(['today_orders', 'quick_sale']);
  });

  it('and only in a shop that has its module', () => {
    perms = COUNTER; config = { ...mens, modules: ['pos', 'customers'] };
    show();
    expect(tiles()).toEqual(['new_customer', 'quick_sale']);
  });

  // seen-remove-pos-mens-tailoring-task.md, phase 5 items 4 and 5.
  it('«بيع سريع» is there only in a shop that has the selling screen', () => {
    perms = COUNTER; config = { ...mens, modules: ['orders', 'inventory', 'invoicing', 'customers'] };
    show();
    expect(tiles()).toEqual(['new_order', 'deliver_order', 'today_orders', 'new_customer']);
    expect(tile('quick_sale')).toBeNull();
  });

  it('the first page knows the selling screen is locked: only when the shop is known to be without it', () => {
    perms = COUNTER;
    const locked = (modules: string[], configLoading = false) => {
      config = { ...mens, modules, loading: configLoading };
      const { result, unmount } = renderHook(() => useQuickTools());
      const answer = result.current.posLocked;
      unmount();
      return answer;
    };
    expect(locked(['orders', 'inventory', 'invoicing', 'customers'])).toBe(true);
    expect(locked(['pos', 'orders', 'inventory', 'invoicing', 'customers'])).toBe(false);
    expect(locked([])).toBe(false); // not known yet: nobody is sent away from the till
    expect(locked(['orders', 'inventory', 'invoicing', 'customers'], true)).toBe(false);
  });

  it('another activity: «تسليم طلب» opens the list on its own ready stage', () => {
    perms = COUNTER;
    config = { modules: [], isLegacyVertical: false, workflowStages: [{ stage_key: 'intake', legacy_status: 'pending' }, { stage_key: 'ready_for_pickup', legacy_status: 'ready' }] };
    show();
    expect(tile('deliver_order').getAttribute('href')).toBe('/orders?stage=ready_for_pickup');
  });

  it('the warehouse keeper: purchase orders, and those waiting to be received', () => {
    staff = { id: 's', role: 'warehouse_manager', name: 'سالم' };
    perms = ['suppliers.manage']; config = mens;
    show();
    expect(tiles()).toEqual(['purchase_order', 'receive_goods']);
    expect(tile('purchase_order').getAttribute('href')).toBe('/suppliers?tab=purchase_orders');
    expect(tile('receive_goods').getAttribute('href')).toBe('/suppliers?tab=purchase_orders&po=draft');
  });

  it('an owner who manages suppliers does not get the keeper\'s two', () => {
    perms = [...COUNTER, 'suppliers.manage']; config = mens;
    show();
    expect(tiles()).not.toContain('purchase_order');
  });
});

describe('who has the screen', () => {
  it('one tool or none: no screen, the first page instead', () => {
    perms = ['sales.view']; config = mens;
    show();
    expect(where()).toBe('/');
  });

  it('the tailor and the accountant have their own first page', () => {
    perms = COUNTER; config = mens;
    staff = { id: 's', role: 'tailor', name: 'خالد' };
    show();
    expect(where()).toBe('/');
    cleanup();
    staff = { id: 's', role: 'accountant', name: 'منى' };
    show();
    expect(where()).toBe('/');
  });

  it('waits for the permissions before deciding', () => {
    perms = []; config = mens; loading = true;
    show();
    expect(screen.getByText('skeleton')).toBeTruthy();
    expect(where()).toBe('/start');
  });
});

describe('the greeting, the numbers and the search', () => {
  it('greets by the first name, with the shop and the day', async () => {
    perms = COUNTER; config = mens;
    show();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^start\.greeting:\{"greeting":"start\.good_(morning|evening)","name":"نعمان"\}$/);
    await waitFor(() => expect(screen.getByText(/خياط الأناقة · /)).toBeTruthy());
  });

  it('«تسليم طلب» carries the ready orders, «طلبات اليوم» the late ones', () => {
    perms = [...COUNTER, 'dashboard.orders']; config = mens; ready = 5; late = ['a', 'b'];
    show();
    expect(tile('deliver_order').querySelector('[data-live="ready"]')!.textContent).toBe('start.live.ready:{"count":5}');
    expect(tile('today_orders').querySelector('[data-live="late"]')!.textContent).toBe('start.live.late:{"count":2}');
    expect(readingsFor).toHaveBeenLastCalledWith('t1');
  });

  it('no number when there is nothing, and no reading for whoever may not read it', () => {
    perms = COUNTER; config = mens; ready = 0; late = ['a'];
    show();
    expect(document.querySelector('[data-live]')).toBeNull();
    expect(readingsFor).toHaveBeenLastCalledWith('');
  });

  it('a mobile number goes to the customers, anything else to the orders', () => {
    expect(looksLikeMobile('0551234567')).toBe(true);
    expect(looksLikeMobile('+966 55 123 4567')).toBe(true);
    expect(looksLikeMobile('551234567')).toBe(true);
    expect(looksLikeMobile('1042')).toBe(false);
    expect(searchTarget('  ')).toBeNull();
    expect(searchTarget('#1042')).toBe('/orders?q=1042');
    expect(searchTarget('055 123 4567')).toBe('/customers?q=055%20123%204567');
  });

  it('the search box sends the order number to the orders', () => {
    perms = COUNTER; config = mens;
    show();
    const box = screen.getByRole('searchbox', { name: 'start.search_label' });
    fireEvent.change(box, { target: { value: '1042' } });
    fireEvent.submit(box.closest('form')!);
    expect(where()).toBe('/orders?q=1042');
  });

  it('an empty search goes nowhere', () => {
    perms = COUNTER; config = mens;
    show();
    fireEvent.submit(screen.getByRole('search'));
    expect(where()).toBe('/start');
  });
});

describe('the digits 1 to 5', () => {
  it('open the tool in that place, in the new order of the tools', () => {
    perms = COUNTER; config = mens;
    show();
    expect(tiles().map((key) => tile(key).getAttribute('aria-keyshortcuts'))).toEqual(['1', '2', '3', '4', '5']);
    fireEvent.keyDown(window, { key: '5' });
    expect(where()).toBe('/sales');
  });

  it('2 is «تسليم طلب» now', () => {
    perms = COUNTER; config = mens;
    show();
    fireEvent.keyDown(window, { key: '2' });
    expect(where()).toBe('/orders?stage=ready');
  });

  it('4 opens the short «عميل جديد» window', () => {
    perms = COUNTER; config = mens;
    show();
    fireEvent.keyDown(window, { key: '4' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    // And a digit typed while a window is open is that window's.
    fireEvent.keyDown(window, { key: '5' });
    expect(where()).toBe('/start');
  });

  it('do nothing while a box is being typed in: the barcode reader types digits', () => {
    perms = COUNTER; config = mens;
    show();
    const box = screen.getByRole('searchbox');
    box.focus();
    fireEvent.keyDown(box, { key: '5' });
    expect(where()).toBe('/start');
  });

  it('do nothing with Ctrl, and a digit past the tools is nothing', () => {
    perms = ['sales.view', 'orders.view']; config = mens;
    show();
    fireEvent.keyDown(window, { key: '1', ctrlKey: true });
    fireEvent.keyDown(window, { key: '5' });
    expect(where()).toBe('/start');
  });

  // seen-quickstart-settings-invoice-numbers-task.md, phase 1: the line under the tools that told how to come
  // back and about these digits is gone; the digits still work (above).
  it('no tip line under the tools', () => {
    perms = COUNTER; config = mens;
    show();
    expect(document.body.textContent).not.toContain('start.tip');
  });

  it('only on this screen: off it, a digit is a digit', () => {
    perms = COUNTER; config = mens;
    show();
    fireEvent.keyDown(window, { key: '5' });
    expect(where()).toBe('/sales');
    fireEvent.keyDown(window, { key: '1' });
    expect(where()).toBe('/sales');
  });
});

// seen-home-order-login-polish-task.md, phase 1, item 6: after the selling screen left the men's shop the tools
// are four, and the grid had a row with a hole in it.
describe('the grid has no empty cell', () => {
  const grid = () => document.querySelector('[data-quick-grid]') as HTMLElement;
  const wideOnes = () => [...document.querySelectorAll('[data-tile-wide]')].map((e) => e.getAttribute('data-tool'));

  it('four tools: «طلب جديد» a column as tall as the rows, two beside it, and the fourth across the two columns', () => {
    perms = COUNTER; config = { ...mens, modules: ['orders', 'inventory', 'invoicing', 'customers'] };
    show();
    expect(grid().getAttribute('data-quick-grid')).toBe('lead');
    // Three beside «طلب جديد»: two rows.
    expect(grid().style.getPropertyValue('--rows')).toBe('2');
    expect(tile('new_order').className).toContain('[grid-row:1/-1]');
    expect(tile('new_order').className).toContain('col-start-1');
    expect(wideOnes()).toEqual(['new_customer']);
    expect(tile('new_customer').className).toContain('col-span-2');
    expect(tile('today_orders').className).not.toContain('col-span-2');
  });

  it('five tools: four beside «طلب جديد» fill two rows, none wider than its column', () => {
    perms = COUNTER; config = mens;
    show();
    expect(grid().style.getPropertyValue('--rows')).toBe('2');
    expect(wideOnes()).toEqual([]);
  });

  it('without «طلب جديد»: two tools side by side, one row', () => {
    perms = ['sales.view', 'orders.view']; config = mens;
    show();
    expect(grid().getAttribute('data-quick-grid')).toBe('2');
    expect(grid().style.getPropertyValue('--rows')).toBe('1');
    expect(wideOnes()).toEqual([]);
  });
});

describe('«عميل جديد» from the screen', () => {
  it('the short window, then «تسوي له طلب؟» -- yes opens the order with them, from here', async () => {
    perms = COUNTER; config = mens;
    confirm.mockResolvedValue(true);
    show();
    fireEvent.click(tile('new_customer'));
    expect(modalProps.mock.calls.at(-1)![0]).toMatchObject({ tenantId: 't1', forOrder: false });
    fireEvent.click(screen.getByText('stub-save'));
    await waitFor(() => expect(where()).toBe('/orders/new?from=start&customerId=c9'));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ description: 'home.quick.order_for_customer:{"name":"فهد"}' }));
  });

  it('no: stays on the screen, the window closed', async () => {
    perms = COUNTER; config = mens;
    confirm.mockResolvedValue(false);
    show();
    fireEvent.click(tile('new_customer'));
    fireEvent.click(screen.getByText('stub-save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(where()).toBe('/start');
  });

  it('whoever may not create an order is not asked', async () => {
    perms = ['customers.create', 'sales.view']; config = mens;
    show();
    fireEvent.click(tile('new_customer'));
    fireEvent.click(screen.getByText('stub-save'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(confirm).not.toHaveBeenCalled();
  });
});
