// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// seen-quick-start-and-no-scroll-order-task.md, phase 1. CI run 47847414136: at the app's outer
// "/" the rule waited for ever -- the shop's activity is loaded by the shell (Layout), which is
// not drawn there, so "known" never came and everyone stayed on a skeleton at "/".
// Here the rule runs with the real tools and the real activity settings, outside any shell.
const staff = { id: 's1', role: 'owner' };
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: staff }) }));
const granted = ['orders.create', 'customers.create', 'orders.view', 'sales.view'];
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (k: string) => granted.includes(k), loading: false }) }));
vi.mock('../PageSkeleton', () => ({ default: () => <p>skeleton</p> }));
const getTenantVertical = vi.fn();
vi.mock('../../services/verticalService', async (original) => ({
  ...(await original<typeof import('../../services/verticalService')>()),
  getTenantVertical: (...a: unknown[]) => getTenantVertical(...a),
  getVertical: async () => null,
  getWorkflowStages: async () => [],
  getFieldSchemas: async () => [],
  getInventoryCategories: async () => [],
}));
vi.mock('../../lib/offline/lastKnownCache', () => ({ getLastKnown: () => null, saveLastKnown: () => undefined }));
vi.mock('../../lib/measurementTemplateLoad', () => ({ loadMeasurementTemplate: async () => ({ rows: [] }), publishActiveTemplate: () => undefined, measurementTemplateQueryKey: (t: string, s: string) => ['measurement-template', t, s] }));
vi.mock('../../lib/styleOptionsLoad', () => ({ loadStyleOptions: async () => [], styleOptionsQueryKey: (t: string) => ['style-options', t] }));

import { HomeRedirect, HomeRedirectOutside } from './HomeRedirect';

afterEach(() => { cleanup(); getTenantVertical.mockReset(); });
function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p>; }
const open = (node: React.ReactNode) => render(
  <MemoryRouter initialEntries={['/']}>
    <Routes>
      <Route path="/" element={<>{node}<Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);
const where = () => screen.getByTestId('where').textContent;

describe('the first page from the app\'s outer "/" (no shell around it)', () => {
  it('the rule alone has nothing to go by there: the shop\'s activity is never "known"', async () => {
    getTenantVertical.mockResolvedValue({ vertical: 'mens_tailoring', modules: [] });
    open(<HomeRedirect role="owner"><p>home</p></HomeRedirect>);
    await new Promise((r) => setTimeout(r, 30));
    expect(where()).toBe('/');
    expect(screen.getByText('skeleton')).toBeTruthy();
    expect(getTenantVertical).not.toHaveBeenCalled();
  });

  it('so it loads the shop\'s activity itself, then sends the owner to «الوصول السريع»', async () => {
    getTenantVertical.mockResolvedValue({ vertical: 'mens_tailoring', modules: [] });
    open(<HomeRedirectOutside role="owner" tenantId="t1"><p>home</p></HomeRedirectOutside>);
    await waitFor(() => expect(where()).toBe('/start'));
    expect(getTenantVertical).toHaveBeenCalledWith('t1');
  });

  it('the shop\'s settings could not be read: nobody is left waiting', async () => {
    getTenantVertical.mockRejectedValue(new Error('offline'));
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    open(<HomeRedirectOutside role="owner" tenantId="t1"><p>home</p></HomeRedirectOutside>);
    await waitFor(() => expect(where()).toBe('/start'));
    quiet.mockRestore();
  });

  it('no shop yet (signing in): it does not wait either', async () => {
    open(<HomeRedirectOutside role="owner" tenantId={null}><p>home</p></HomeRedirectOutside>);
    await waitFor(() => expect(where()).toBe('/start'));
    expect(getTenantVertical).not.toHaveBeenCalled();
  });
});
