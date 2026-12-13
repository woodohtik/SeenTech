// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 3 (ف12): «الرئيسية» by job.
let role: string | undefined = 'owner';
vi.mock('../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: role ? { id: 's', role } : null }) }));
vi.mock('./home/OwnerHome', () => ({ OwnerHome: () => <div>owner-page</div> }));
vi.mock('./home/ManagerHome', () => ({ ManagerHome: () => <div>manager-page</div> }));
vi.mock('./home/AccountantHome', () => ({ AccountantHome: () => <div>accountant-page</div> }));
vi.mock('./home/WarehouseHome', () => ({ WarehouseHome: () => <div>warehouse-page</div> }));
vi.mock('./sales/StaleShiftBanner', () => ({ StaleShiftNotice: () => <div>stale-shift-notice</div> })); // its own test: sales/StaleShiftBanner.test.tsx

import Dashboard from './Dashboard';
afterEach(() => cleanup());

test('the owner opens the shop\'s page', async () => {
  role = 'owner';
  render(<Dashboard tenantId="T" />);
  expect(await screen.findByText('owner-page')).toBeTruthy();
});

test('the manager and the branch manager open today\'s operations', async () => {
  for (const r of ['manager', 'branch_manager']) {
    role = r;
    render(<Dashboard tenantId="T" />);
    expect(await screen.findByText('manager-page')).toBeTruthy();
    cleanup();
  }
});

test("the admin opens the owner's page too (seen-role-readings-gaps-task.md, Q1)", async () => {
  role = 'admin';
  render(<Dashboard tenantId="T" />);
  expect(await screen.findByText('owner-page')).toBeTruthy();
});

test('with no staff row (the shop\'s owner account) the shop\'s page', async () => {
  role = undefined;
  render(<Dashboard tenantId="T" />);
  expect(await screen.findByText('owner-page')).toBeTruthy();
});

test('the accountant opens the money', async () => {
  role = 'accountant';
  render(<Dashboard tenantId="T" />);
  expect(await screen.findByText('accountant-page')).toBeTruthy();
});

test('the warehouse keeper opens the stock', async () => {
  role = 'warehouse_manager';
  render(<Dashboard tenantId="T" />);
  expect(await screen.findByText('warehouse-page')).toBeTruthy();
});

// seen-full-live-test-2026-12-13-task.md, م3: a shift left open is said on «الرئيسية», not to the warehouse keeper.
test('the open-shift notice: on every home but the warehouse keeper\'s', async () => {
  for (const r of ['owner', 'manager', 'accountant']) {
    role = r;
    render(<Dashboard tenantId="T" />);
    expect(await screen.findByText('stale-shift-notice')).toBeTruthy();
    cleanup();
  }
  role = 'warehouse_manager';
  render(<Dashboard tenantId="T" />);
  await screen.findByText('warehouse-page');
  expect(screen.queryByText('stale-shift-notice')).toBeNull();
});
