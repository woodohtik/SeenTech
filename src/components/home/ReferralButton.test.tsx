// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

// seen-home-order-login-polish-task.md, phase 1, decision 2: «برنامج الإحالة» left the menu; a gift button in
// the head of «الرئيسية» opens it, for whoever saw the tab (settings.view).
let perms: string[] = [];
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role: 'owner' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));

import { ReferralButton } from './ReferralButton';

afterEach(() => { cleanup(); perms = []; });
function Where() { return <p data-testid="where">{useLocation().pathname}</p>; }
const show = () => render(
  <MemoryRouter initialEntries={['/dashboard']}>
    <Routes>
      <Route path="/dashboard" element={<><ReferralButton /><Where /></>} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
);

describe('the gift button of «الرئيسية»', () => {
  it('opens the referral page, and is named for a screen reader and on hover', () => {
    perms = ['settings.view'];
    show();
    const gift = screen.getByRole('link', { name: 'referral.title' });
    expect(gift.getAttribute('title')).toBe('referral.title');
    expect(gift.getAttribute('href')).toBe('/referral');
    // 44px at least, as the bell beside it.
    expect(gift.className).toContain('min-h-11');
    expect(gift.className).toContain('min-w-11');
    fireEvent.click(gift);
    expect(screen.getByTestId('where').textContent).toBe('/referral');
  });

  it('takes its place in its line from whoever shows it: against the bell on a phone', () => {
    perms = ['settings.view'];
    render(<MemoryRouter><ReferralButton className="ms-auto main-640:ms-0" /></MemoryRouter>);
    const gift = screen.getByRole('link', { name: 'referral.title' });
    expect(gift.className).toContain('ms-auto');
    expect(gift.className).toContain('min-h-11');
  });

  it('is not there for whoever did not see the tab: no settings.view', () => {
    perms = ['dashboard.view', 'orders.view'];
    show();
    expect(screen.queryByRole('link')).toBeNull();
    expect(document.querySelector('[data-referral-button]')).toBeNull();
  });
});
