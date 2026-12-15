import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle, Edit2, Key, Shield, Trash2, User } from 'lucide-react';
import type { StaffMember } from './staffMember';
import { ChipFilterBar } from '../mobile/list/ChipFilterBar';
import { ListCard, ListCards } from '../mobile/list/ListCard';
import { ActionSheet, type SheetAction } from '../mobile/list/ActionSheet'; import { PhoneOnly } from '../mobile/ShellOnly';

export interface StaffCardsProps {
  staff: StaffMember[];
  shown: StaffMember[];
  status: string; onStatus: (s: string) => void;
  roleName: (m: StaffMember) => string;
  branchName: (m: StaffMember) => string;
  can: { edit: boolean; remove: boolean };
  on: { details: (m: StaffMember) => void; edit: (m: StaffMember) => void; permissions: (m: StaffMember) => void; pin: (m: StaffMember) => void; activate: (m: StaffMember) => void; remove: (id: string) => void };
}

/**
 * seen-mobile-first-task.md, phase 2: «الموظفين» under 1024px -- chips by status, a card per person (role,
 * branch, active or not); every action in its sheet, stopping an account and «حذف» last in red.
 */
export function StaffCards({ staff, shown, status, onStatus, roleName, branchName, can, on }: StaffCardsProps) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<StaffMember | null>(null);
  const count = (s: string) => staff.filter((m) => s === 'all' || m.status === s).length;
  const chips = [
    { key: 'all', label: t('settings_page.staff.all_statuses'), count: count('all') },
    { key: 'active', label: t('settings_page.staff.status_active'), count: count('active') },
    { key: 'inactive', label: t('settings_page.staff.status_inactive'), count: count('inactive') },
  ];
  const actions = (m: StaffMember): SheetAction[] => [
    { key: 'details', label: t('settings_page.printer.show_details'), icon: <User size={20} />, onClick: () => on.details(m) },
    ...(can.edit ? [
      { key: 'edit', label: t('customers.edit_data'), icon: <Edit2 size={20} />, onClick: () => on.edit(m) },
      { key: 'permissions', label: t('staff.manage_permissions'), icon: <Shield size={20} />, onClick: () => on.permissions(m) },
      { key: 'pin', label: m.pin ? t('staff.disable_employee_pin') : t('staff.force_pin.enable_toggle'), icon: <Key size={20} />, onClick: () => on.pin(m) },
      m.status === 'active'
        ? { key: 'stop', label: t('staff.deactivate_account'), icon: <CheckCircle size={20} />, onClick: () => on.activate(m), danger: true }
        : { key: 'start', label: t('staff.activate_account'), icon: <CheckCircle size={20} />, onClick: () => on.activate(m) },
    ] : []),
    ...(can.remove ? [{ key: 'delete', label: t('staff.delete_employee'), icon: <Trash2 size={20} />, onClick: () => on.remove(m.id), danger: true }] : []),
  ];
  return (
    <PhoneOnly><div className="lg:hidden">
      <ChipFilterBar chips={chips} value={status} onChange={onStatus} label={t('settings_page.tabs.staff')} />
      <ListCards label={t('settings_page.tabs.staff')}>
        {shown.map((m) => (
          <ListCard
            key={m.id}
            title={m.name}
            meta={[roleName(m), branchName(m)]}
            status={m.status === 'active' ? { label: t('common.active'), tone: 'success' } : { label: t('settings_page.staff.permissions.disabled'), tone: 'neutral' }}
            onOpen={() => setChosen(m)}
          />
        ))}
      </ListCards>
      <ActionSheet open={!!chosen} onClose={() => setChosen(null)} title={chosen?.name ?? ''} actions={chosen ? actions(chosen) : []} />
    </div></PhoneOnly>
  );
}
