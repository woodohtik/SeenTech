// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar', dir: () => 'rtl', t: (k: string) => k } }) }));

import { StaleShiftBanner, shiftAge } from './StaleShiftBanner';

const NOW = new Date('2026-12-13T10:00:00+03:00');
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3600_000).toISOString();
const show = (start: string | null) => render(<MemoryRouter><StaleShiftBanner shift={start ? { id: 's1', staffName: 'الفوز', startTime: start } : null} tenantId="t1" now={NOW} /></MemoryRouter>);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

// seen-full-live-test-2026-12-13-task.md, م3 (ق1): a shift open since 07/11 (36 days) had only a small «مفتوحة من يوم سابق».
describe('a shift left open', () => {
  it('its age: under 24 hours fresh, over 24 stale, over 48 old', () => {
    expect(shiftAge(ago(23), NOW)).toBe('fresh');
    expect(shiftAge(ago(25), NOW)).toBe('stale');
    expect(shiftAge(ago(49), NOW)).toBe('old');
    expect(shiftAge(ago(36 * 24), NOW)).toBe('old');
  });
  it('no open shift, or under 24 hours: nothing', () => {
    expect(show(null).container.textContent).toBe('');
    cleanup();
    expect(show(ago(5)).container.textContent).toBe('');
  });
  it('over 24 hours: a yellow banner, no dialog, and a way to the cash box', () => {
    show(ago(30));
    const banner = screen.getByRole('status');
    expect(banner.getAttribute('data-tone')).toBe('warning');
    expect(banner.textContent).toContain('sales.stale_shift_banner');
    expect(screen.getByRole('link').getAttribute('href')).toBe('/sales');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('over 48 hours: red, and a dialog once a day that does not block anything', async () => {
    show(ago(36 * 24));
    expect(screen.getByRole('status').getAttribute('data-tone')).toBe('danger');
    expect(screen.getByRole('dialog').textContent).toContain('sales.stale_shift_dialog_body');
    fireEvent.click(screen.getByRole('button', { name: 'sales.stale_shift_later' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    cleanup();
    show(ago(36 * 24));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
  });
});

// The staging trial (13/12): on «الصندوق» itself the banner said «روح للصندوق», a link to the page it is on.
describe('on «الصندوق» itself', () => {
  it('the banner has no link to it; elsewhere it has', () => {
    render(<MemoryRouter initialEntries={['/sales']}><StaleShiftBanner shift={{ id: 's1', staffName: 'الفوز', startTime: ago(30) }} tenantId="t1" now={NOW} /></MemoryRouter>);
    expect(screen.getByRole('status').querySelector('a')).toBeNull();
    cleanup();
    show(ago(30));
    expect(screen.getByRole('status').querySelector('a')!.getAttribute('href')).toBe('/sales');
  });
});
