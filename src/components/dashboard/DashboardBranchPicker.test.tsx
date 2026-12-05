// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 2 (ف3): a branch manager locked to
// their branch sees it named, and no list of the others to pick from.

let lock: string | null | undefined = null;
vi.mock('../../hooks/useBranchLock', () => ({ useBranchLock: () => lock }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => d ?? k }) }));

import { DashboardBranchPicker } from './DashboardBranchPicker';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
afterEach(() => cleanup());

const branches = [{ id: 'A', name: 'فرع العليا' }, { id: 'B', name: 'فرع النخيل' }];

test('the owner picks any branch or all of them', async () => {
  lock = null;
  const onChange = vi.fn();
  render(<DashboardBranchPicker value="all" onChange={onChange} branches={branches} />);
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findByRole('option', { name: /جميع الفروع/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('option', { name: /فرع النخيل/ }));
  expect(onChange).toHaveBeenCalledWith('B');
});

test('a locked branch manager sees their branch, and cannot open the list', () => {
  lock = 'A';
  render(<DashboardBranchPicker value="all" onChange={vi.fn()} branches={branches} />);
  const button = screen.getByRole('button');
  expect(button.textContent).toContain('فرع العليا');
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByText('جميع الفروع')).toBeNull();
});
