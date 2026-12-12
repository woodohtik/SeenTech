import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { groupSettingsSections, settingsSections } from './settingsSections';

// seen-quickstart-settings-invoice-numbers-task.md, phase 2: the settings page and the sidebar list the same
// sections, by the same rule (moved from Settings.tsx's TABS).
const t = ((key: string) => key) as unknown as TFunction;
const ids = (has: string[], role: string | null = 'staff', bodyMeasurements = true) =>
  settingsSections(t, { has: (p) => has.includes(p), role, bodyMeasurements }).map((s) => s.id);

describe('settingsSections', () => {
  it('the owner sees every section, in order', () => {
    expect(ids(['settings.tax', 'settings.edit', 'branches.manage', 'settings.notifications', 'settings.whatsapp', 'staff.manage', 'settings.billing'], 'owner'))
      .toEqual(['profile', 'tax', 'zatca', 'categories', 'measurements', 'offers', 'branches', 'appearance', 'invoice', 'printer', 'notifications', 'whatsapp', 'staff', 'billing', 'data']);
  });

  it('an employee with settings.view only: the sections everyone has', () => {
    expect(ids([])).toEqual(['profile', 'measurements', 'offers', 'appearance', 'invoice', 'printer']);
  });

  it('a shop without body measurements has no «قوالب المقاسات»', () => {
    expect(ids([], 'staff', false)).not.toContain('measurements');
  });

  it('«إدارة البيانات» is the owner\'s alone', () => {
    expect(ids(['staff.manage', 'settings.billing'], 'manager')).not.toContain('data');
  });
});

describe('groupSettingsSections', () => {
  it('three groups under their titles, an empty one left out', () => {
    const groups = groupSettingsSections(t, settingsSections(t, { has: () => false, role: 'staff', bodyMeasurements: true }));
    expect(groups.map((g) => [g.label, g.sections.length])).toEqual([['settings_page.groups.business', 3], ['settings_page.groups.system', 3]]);
  });
});
