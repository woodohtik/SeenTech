// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
afterEach(cleanup);

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}:${o.n}` : k), i18n: { language: 'ar' } }),
}));

import SetupPendingBar from './SetupPendingBar';

describe('SetupPendingBar (seen-trial-skip-setup-task.md, phase 4)', () => {
  it('the trial bar: title, what is missing, the steps left, «أكمل الآن»', () => {
    const onAct = vi.fn();
    render(<SetupPendingBar kind="trial" onAct={onAct} />);
    const bar = screen.getByRole('region', { name: 'setup_pending.title' });
    expect(bar.getAttribute('data-setup-pending')).toBe('trial');
    expect(screen.getByText('setup_pending.desc:3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'setup_pending.act' }));
    expect(onAct).toHaveBeenCalled();
  });

  it('the bar after subscribing: its own words and «ابدأ التهيئة», no action needed', () => {
    render(<SetupPendingBar kind="required" />);
    expect(screen.getByRole('region', { name: 'setup_pending.required_title' }).getAttribute('data-setup-pending')).toBe('required');
    expect(screen.getByText('setup_pending.required_desc')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has no close button: it goes when the setup is finished', () => {
    render(<SetupPendingBar kind="trial" onAct={() => {}} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('a manager sees it without the button (the owner finishes the setup)', () => {
    render(<SetupPendingBar kind="trial" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('setup_pending.owner_finishes')).toBeTruthy();
  });

  it('on the phone the button takes the whole width under the words', () => {
    render(<SetupPendingBar kind="trial" onAct={() => {}} />);
    const btn = screen.getByRole('button', { name: 'setup_pending.act' });
    expect(btn.className).toContain('w-full');
    expect(btn.className).toContain('sm:w-auto');
  });
});
