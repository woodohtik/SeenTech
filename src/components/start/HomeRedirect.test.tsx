// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { readFileSync } from 'node:fs';

// seen-quick-start-and-no-scroll-order-task.md, phase 1: the first page after sign-in, and the way back.
let tools: { settled: boolean; opensOnStart: boolean; posLocked?: boolean } = { settled: true, opensOnStart: true };
vi.mock('./quickTools', () => ({ START_PATH: '/start', useQuickTools: () => tools }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../PageSkeleton', () => ({ default: () => <p>skeleton</p> }));

import { HomeRedirect } from './HomeRedirect';
import { QuickStartLink } from './QuickStartLink';

afterEach(() => { cleanup(); tools = { settled: true, opensOnStart: true }; });
function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p>; }
const open = (role: string) => render(
  <MemoryRouter initialEntries={['/']}>
    <Routes>
      <Route path="/" element={<><HomeRedirect role={role}><p>home</p></HomeRedirect><Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);
const where = () => screen.getByTestId('where').textContent;

describe('the first page, by who signed in', () => {
  it('the owner, the manager, the cashier and the keeper with their tools: «الوصول السريع»', () => {
    for (const role of ['owner', 'manager', 'branch_manager', 'cashier', 'warehouse_manager']) {
      open(role);
      expect(where(), role).toBe('/start');
      cleanup();
    }
  });

  it('the tailor: «شغلي», whatever tools they have', () => {
    open('tailor');
    expect(where()).toBe('/my-work');
  });

  it('a cashier with one tool: the till, as before', () => {
    tools = { settled: true, opensOnStart: false };
    open('cashier');
    expect(where()).toBe('/sales');
  });

  // seen-remove-pos-mens-tailoring-task.md, phase 5 item 4.
  it('a cashier with one tool in a shop without the selling screen: the orders', () => {
    tools = { settled: true, opensOnStart: false, posLocked: true };
    open('cashier');
    expect(where()).toBe('/orders');
  });

  it('a cashier with their tools opens on «الوصول السريع» there too', () => {
    tools = { settled: true, opensOnStart: true, posLocked: true };
    open('cashier');
    expect(where()).toBe('/start');
  });

  it('anyone else without the screen (the accountant): «الرئيسية», in place', () => {
    tools = { settled: true, opensOnStart: false };
    open('accountant');
    expect(where()).toBe('/');
    expect(screen.getByText('home')).toBeTruthy();
  });

  it('nothing is decided before the permissions are known', () => {
    tools = { settled: false, opensOnStart: false };
    open('owner');
    expect(where()).toBe('/');
    expect(screen.getByText('skeleton')).toBeTruthy();
    expect(screen.queryByText('home')).toBeNull();
  });

  it('"/" is the only address that sends there: a link to a named page opens itself', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    // The shell's two "/" routes, and the app's outer "/" route that used to send everyone to
    // /dashboard before either was reached (CI run 47837077734: the owner never opened on the screen).
    expect(app.match(/<HomeRedirect /g)).toHaveLength(2);
    expect(app.match(/<Route path="\/" element=\{[^\n]*<HomeRedirect /g)).toHaveLength(2);
    // ...and there, outside the shell, the rule that loads the shop's activity itself (CI run 47847414136:
    // the plain rule waited for ever on settings only the shell loads -- HomeRedirectOutside.test.tsx).
    expect(app).toContain('<HomeRedirectOutside role={effectiveRole} tenantId={effectiveTenantId}><Navigate to="/dashboard" replace /></HomeRedirectOutside>');
    // Nobody is sent to «الرئيسية» from "/" without going through the rule.
    expect(app.match(/^\s*<Navigate to="\/dashboard" \/>\s*$/gm)).toBeNull();
    expect(app.match(/<Route path="\/start" element=/g)).toHaveLength(2);
  });
});

describe('the way back', () => {
  const at = (path: string, node: React.ReactNode) => render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>);

  it('a button to the screen, with its name', () => {
    at('/orders', <QuickStartLink variant="sidebar" />);
    const link = screen.getByRole('link', { name: 'start.title' });
    expect(link.getAttribute('href')).toBe('/start');
    expect(link.textContent).toBe('start.title');
    expect(link.className).toContain('bg-brand text-white');
    expect(link.className).toContain('min-h-12');
  });

  it('the icon alone when the sidebar is folded, and in the phone\'s bar: named still', () => {
    at('/orders', <><QuickStartLink variant="sidebar" collapsed /><QuickStartLink variant="bar" /></>);
    const links = screen.getAllByRole('link', { name: 'start.title' });
    expect(links).toHaveLength(2);
    for (const link of links) { expect(link.textContent).toBe(''); expect(link.className).toContain('size-12'); }
    expect(screen.queryByText('start.sections')).toBeNull();
  });

  it('on the screen itself it shows that this is where you are', () => {
    at('/start', <QuickStartLink variant="sidebar" />);
    const link = screen.getByRole('link', { name: 'start.title' });
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(link.className).toContain('bg-brand/10 text-brand');
  });

  it('nobody without the screen has a button to it', () => {
    tools = { settled: true, opensOnStart: false };
    at('/orders', <QuickStartLink variant="sidebar" />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('it is not one of the sections: «الوصول السريع» is not in the menu\'s list', () => {
    expect(readFileSync('src/config/navigation.ts', 'utf8')).not.toMatch(/\/start|start\.title/);
    const layout = readFileSync('src/components/Layout.tsx', 'utf8');
    // Above the sections' list; the logo opens the first page. On the phone «+» in the bottom bar takes its place
    // (seen-mobile-first-task.md, ق3): the same tools (mobile/CreateSheet reads quickTools).
    expect(layout).toMatch(/<QuickStartLink variant="sidebar"[^\n]*\/>\n\s*<nav /);
    expect(layout).not.toContain('<QuickStartLink variant="bar" />');
    expect(readFileSync('src/components/mobile/CreateSheet.tsx', 'utf8')).toContain("from '../start/quickTools'");
    expect(layout).toMatch(/<Link to="\/" data-testid="sidebar-logo"/);
  });

  it('the tools left «الرئيسية»', () => {
    for (const file of ['src/components/home/OwnerHome.tsx', 'src/components/home/ManagerHome.tsx', 'src/components/home/WarehouseHome.tsx']) {
      expect(readFileSync(file, 'utf8'), file).not.toContain('QuickActions');
    }
  });

  it('the lists open where the tools send them', () => {
    const orders = readFileSync('src/components/Orders.tsx', 'utf8');
    expect(orders).toContain("useState<string>(() => new URLSearchParams(window.location.search).get('stage') ?? '')");
    expect(orders).toContain('useState(() => readOrdersLink().q)');
    expect(orders).toContain('useState(() => readOrdersLink().dueToday)');
    expect(readFileSync('src/components/Customers.tsx', 'utf8')).toContain("useState(() => new URLSearchParams(window.location.search).get('q') ?? '')");
    expect(readFileSync('src/components/Suppliers.tsx', 'utf8')).toContain(".get('tab') === 'purchase_orders' ? 'purchase_orders' : 'suppliers'");
    expect(readFileSync('src/components/PurchaseOrders.tsx', 'utf8')).toContain(".get('po') === 'draft' ? 'draft' : 'all'");
  });
});
