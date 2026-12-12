import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { BadgePercent, Bell, CreditCard, Database, FileText, Hash, MapPin, MessageSquare, Palette, Printer, Ruler, Shield, ShieldCheck, Store, type LucideIcon } from 'lucide-react';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import type { TabType } from './settingsTabType';
import type { PermissionKey } from '../../shared/permissionKeys';

/**
 * The settings' sections, for the settings page and the sidebar both
 * (seen-quickstart-settings-invoice-numbers-task.md, phase 2): one list and one
 * rule for who sees which, so the two never disagree. Moved from Settings.tsx's
 * TABS, same conditions.
 */
export type SettingsGroup = 'business' | 'system' | 'admin';

export interface SettingsSection {
  id: TabType;
  label: string;
  icon: LucideIcon;
  group: SettingsGroup;
}

export interface SettingsAccess {
  has: (permission: PermissionKey) => boolean;
  role?: string | null;
  /** The shop's kind takes body measurements (verticalCapabilities.body_measurements). */
  bodyMeasurements: boolean;
}

export const SETTINGS_GROUPS: SettingsGroup[] = ['business', 'system', 'admin'];

/** The sections this person may open, in their order. */
export function settingsSections(t: TFunction, access: SettingsAccess): SettingsSection[] {
  const owner = access.role === 'owner' || access.role === 'super_admin';
  const all: (SettingsSection & { visible: boolean })[] = [
    { id: 'profile', label: t('settings_page.tabs.profile', 'الملف الشخصي'), icon: Store, visible: true, group: 'business' },
    { id: 'tax', label: t('settings_page.tabs.tax', 'الإعدادات الضريبية'), icon: FileText, visible: access.has('settings.tax'), group: 'business' },
    { id: 'zatca', label: t('settings_page.tabs.zatca', 'ربط زاتكا'), icon: ShieldCheck, visible: access.has('settings.tax'), group: 'business' },
    { id: 'categories', label: t('settings_page.tabs.categories', 'فئات المخزون والموردين'), icon: Hash, visible: access.has('settings.edit'), group: 'business' },
    { id: 'measurements', label: t('settings_page.tabs.measurements', 'قوالب المقاسات'), icon: Ruler, visible: access.bodyMeasurements, group: 'business' },
    { id: 'offers', label: t('settings_page.tabs.offers', 'العروض الترويجية'), icon: BadgePercent, visible: true, group: 'business' },
    { id: 'branches', label: t('settings_page.tabs.branches', 'الفروع والمواقع'), icon: MapPin, visible: access.has('branches.manage'), group: 'business' },
    { id: 'appearance', label: t('settings_page.tabs.appearance', 'المظهر والسمات'), icon: Palette, visible: true, group: 'system' },
    { id: 'invoice', label: t('settings_page.tabs.invoice', 'تخطيط الفاتورة'), icon: FileText, visible: true, group: 'system' },
    { id: 'printer', label: t('settings_page.tabs.printer', 'إعدادات الطابعة'), icon: Printer, visible: true, group: 'system' },
    { id: 'notifications', label: t('settings_page.tabs.notifications', 'التنبيهات'), icon: Bell, visible: access.has('settings.notifications'), group: 'system' },
    { id: 'whatsapp', label: t('settings_page.tabs.whatsapp', 'تكامل واتساب'), icon: MessageSquare, visible: access.has('settings.whatsapp'), group: 'system' },
    { id: 'staff', label: t('settings_page.tabs.staff', 'طاقم الموظفين'), icon: Shield, visible: access.has('staff.manage'), group: 'admin' },
    { id: 'billing', label: t('settings_page.tabs.billing', 'الاشتراك والمدفوعات'), icon: CreditCard, visible: access.has('settings.billing'), group: 'admin' },
    { id: 'data', label: t('settings_page.tabs.data', 'إدارة البيانات'), icon: Database, visible: owner, group: 'admin' },
  ];
  return all.filter((s) => s.visible).map(({ visible: _visible, ...s }) => s);
}

/** The sections under their group's title («النشاط»، «النظام»، «الإدارة»); a group with none is left out. */
export function groupSettingsSections(t: TFunction, sections: SettingsSection[]) {
  return SETTINGS_GROUPS
    .map((group) => ({ group, label: t(`settings_page.groups.${group}`), sections: sections.filter((s) => s.group === group) }))
    .filter((g) => g.sections.length > 0);
}

/** The current person's sections; `loading` while their permissions are still being read. */
export function useSettingsSections(): { sections: SettingsSection[]; loading: boolean } {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission, loading } = usePermissions(currentStaff ?? null);
  const { capabilities } = useVerticalConfig();
  const sections = settingsSections(t, { has: hasPermission, role: currentStaff?.role, bodyMeasurements: !!capabilities.body_measurements });
  return { sections, loading };
}
