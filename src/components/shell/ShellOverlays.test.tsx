// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('../NewOrderAlert', () => ({ default: () => <i data-testid="alert" /> }));
vi.mock('../celebrate/CelebrationProvider', () => ({ default: () => <i data-testid="party" /> }));
vi.mock('../guide/FirstOrderGuide', () => ({ default: (p: { tenantId: string; staffId: string; role?: string }) => <i data-testid="guide">{`${p.tenantId}/${p.staffId}/${p.role}`}</i> }));
let staff: { id: string; role: string } | null = { id: 's-1', role: 'owner' };
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: staff }) }));
let gate = { needsOnboarding: false };
vi.mock('../../hooks/useSetupState', () => ({ useSetupState: () => gate }));

import ShellOverlays from './ShellOverlays';
import { setShowcaseShop } from '../../lib/showcaseShop';

const show = (props: Partial<React.ComponentProps<typeof ShellOverlays>> = {}) =>
  render(<ShellOverlays tenantId="t-1" isActingAsSaaS={false} currentStaffId="s-1" hasPermission={() => true} {...props} />);

describe('ShellOverlays', () => {
  afterEach(() => { cleanup(); staff = { id: 's-1', role: 'owner' }; gate = { needsOnboarding: false }; setShowcaseShop(false); });

  it('the shop\'s staff member: the alert, «مبروك», and «دليل أول طلب» with who they are (seen-first-order-guide-task.md)', () => {
    show();
    expect(screen.getByTestId('guide').textContent).toBe('t-1/s-1/owner');
    expect(screen.getByTestId('party')).toBeTruthy();
  });

  it('no staff member chosen yet (before the PIN): no guide', () => {
    staff = null;
    show();
    expect(screen.queryByTestId('guide')).toBeNull();
  });

  it('a subscribed shop on its required setup: the guide waits until it is done (question 2)', () => {
    gate = { needsOnboarding: true };
    show();
    expect(screen.queryByTestId('guide')).toBeNull();
  });

  it('«محل عرض» (seen-showcase-shop-task.md): the alert stays; no «مبروك» and no guide', () => {
    setShowcaseShop(true);
    show();
    expect(screen.getByTestId('alert')).toBeTruthy();
    expect(screen.queryByTestId('party')).toBeNull();
    expect(screen.queryByTestId('guide')).toBeNull();
  });

  it('the super admin acting as the platform: none of it', () => {
    show({ isActingAsSaaS: true });
    expect(screen.queryByTestId('guide')).toBeNull();
    expect(screen.queryByTestId('party')).toBeNull();
  });
});
