// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsSidebarSections } from './SettingsSidebarSections';

// seen-quickstart-settings-invoice-numbers-task.md, phase 2: on /settings the sidebar lists the settings'
// sections under «الإعدادات», in three groups, each a link to /settings?tab=<id>, the open one marked.
let perms: string[] = [];
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => (typeof d === 'string' ? d : k) }) }));
vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's1', role: 'staff' } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p), loading: false }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ capabilities: { body_measurements: 'thobe' } }) }));

const show = (at: string, onNavigate = vi.fn()) => {
  render(<MemoryRouter initialEntries={[at]}><SettingsSidebarSections onNavigate={onNavigate} /></MemoryRouter>);
  return onNavigate;
};

beforeEach(() => { perms = []; Element.prototype.scrollIntoView = vi.fn(); });
afterEach(cleanup);

describe('SettingsSidebarSections', () => {
  it('the groups and the sections this person may open, each a link to its tab', () => {
    perms = ['staff.manage'];
    show('/settings?tab=invoice');
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['settings_page.groups.business', 'settings_page.groups.system', 'settings_page.groups.admin']);
    expect(screen.getByRole('link', { name: 'تخطيط الفاتورة' }).getAttribute('href')).toBe('/settings?tab=invoice');
    expect(screen.queryByRole('link', { name: 'الإعدادات الضريبية' })).toBeNull();
  });

  it('the open section is marked and brought into view', () => {
    show('/settings?tab=invoice');
    const open = screen.getByRole('link', { name: 'تخطيط الفاتورة' });
    expect(open.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'الملف الشخصي' }).getAttribute('aria-current')).toBeNull();
    expect(open.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('with no ?tab the first page, «الملف الشخصي», is the open one', () => {
    show('/settings');
    expect(screen.getByRole('link', { name: 'الملف الشخصي' }).getAttribute('aria-current')).toBe('page');
  });

  it('choosing a section closes the phone drawer', () => {
    const onNavigate = show('/settings');
    fireEvent.click(screen.getByRole('link', { name: 'إعدادات الطابعة' }));
    expect(onNavigate).toHaveBeenCalled();
  });
});
