// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import ar from '../../i18n/locales/ar.json';
import ur from '../../i18n/locales/ur.json';
import { DEFAULT_ROLES } from '../../services/permissionService';
import { StaffRoleChip } from './StaffRoleChip';

// seen-live-audit-round3-2026-12-03-task.md M6: round 2 fixed the role names
// in the translation files, but the staff list kept showing «صاحب العمل
// (OWNER)», because it printed the role's stored name (Arabic with English in
// brackets, from DEFAULT_ROLES or the global roles rows seeded from it). This
// test draws the chip the list uses, in Arabic and in Urdu.
afterEach(cleanup);

const show = async (lng: 'ar' | 'ur', roles: Parameters<typeof StaffRoleChip>[0]['roles'], roleKey: string) => {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({ lng, resources: { ar: { translation: ar }, ur: { translation: ur } }, interpolation: { escapeValue: false } });
  return render(<I18nextProvider i18n={i18n}><StaffRoleChip roles={roles} roleKey={roleKey} /></I18nextProvider>);
};

// The roles the staff screen builds: the defaults, then the global rows
// stored in the database with the same mixed name.
// (Built as a map like the screen does, so the database row replaces the default.)
const roleMap = new Map<string, { roleKey: string; name: string; tenantId: string | null; isDefault?: boolean }>();
Object.entries(DEFAULT_ROLES).forEach(([key, r]) => roleMap.set(key, { roleKey: key, name: r.name, tenantId: null, isDefault: true }));
roleMap.set('owner', { roleKey: 'owner', name: 'صاحب العمل (Owner)', tenantId: null });
roleMap.set('cashier', { roleKey: 'cashier', name: 'الكاشير (Cashier)', tenantId: 't1' });
roleMap.set('senior_tailor', { roleKey: 'senior_tailor', name: 'خياط أول', tenantId: 't1' });
const roles = [...roleMap.values()];

describe('the role chip in the staff list', () => {
  for (const lng of ['ar', 'ur'] as const) {
    it(`${lng}: the owner's role has no English in it`, async () => {
      const { container } = await show(lng, roles, 'owner');
      expect(container.textContent).not.toMatch(/owner/i);
      expect(container.textContent).toBe(lng === 'ar' ? ar.permissions.roles.owner.name : ur.permissions.roles.owner.name);
    });
    it(`${lng}: every default role is shown in the language, with no English`, async () => {
      for (const key of ['admin', 'manager', 'branch_manager', 'accountant', 'warehouse_manager', 'cashier', 'tailor']) {
        const { container, unmount } = await show(lng, roles, key);
        expect(container.textContent, key).not.toMatch(/[A-Za-z]/);
        unmount();
      }
    });
  }

  it('a role the shop named itself keeps its name', async () => {
    const { container } = await show('ur', roles, 'senior_tailor');
    expect(container.textContent).toBe('خياط أول');
  });

  it('an unknown role shows its key', async () => {
    const { container } = await show('ar', roles, 'ghost');
    expect(container.textContent).toBe('ghost');
  });
});
