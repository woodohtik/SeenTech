// @vitest-environment jsdom
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const row = vi.hoisted(() => ({ created_at: '2026-11-20T10:00:00Z' }));
const perms = vi.hoisted(() => ({ edit: true }));
vi.mock('../../lib/tenantRow', () => ({ readTenantRow: async () => ({ data: row, error: null }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (k: string) => k === 'settings.edit' && perms.edit }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { AdvancedHiddenNotice, ADVANCED_NOTICE_KEY } from './AdvancedHiddenNotice';

afterEach(() => { cleanup(); localStorage.clear(); perms.edit = true; row.created_at = '2026-11-20T10:00:00Z'; });
const show = async () => { render(<MemoryRouter><AdvancedHiddenNotice tenantId="t1" /></MemoryRouter>); await act(async () => {}); };

// seen-measurements-default-view-fields-style-on-order-task.md, phase 3 item 4.
describe('the one-time notice that the advanced measurements were turned off', () => {
  it('an existing shop\'s owner sees it, with the way to the settings; closed, it never comes back', async () => {
    await show();
    expect(screen.getByText('measurements.advanced_hidden_notice')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'measurements.advanced_hidden_link' }).getAttribute('href')).toBe('/settings?tab=measurements');
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    expect(screen.queryByText('measurements.advanced_hidden_notice')).toBeNull();
    expect(localStorage.getItem(ADVANCED_NOTICE_KEY)).toBe('1');
    cleanup();
    await show();
    expect(screen.queryByText('measurements.advanced_hidden_notice')).toBeNull();
  });

  it('not for a new shop, nor without the settings permission', async () => {
    row.created_at = '2026-12-05T10:00:00Z';
    await show();
    expect(screen.queryByText('measurements.advanced_hidden_notice')).toBeNull();
    cleanup();
    row.created_at = '2026-11-20T10:00:00Z';
    perms.edit = false;
    await show();
    expect(screen.queryByText('measurements.advanced_hidden_notice')).toBeNull();
  });
});
