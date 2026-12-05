import React from 'react';
import { useTranslation } from 'react-i18next';
import { Store } from 'lucide-react';
import { SmartSelect } from '../ui/SmartSelect';
import { branchDisplayName } from '../../utils/fixedNames';
import { useBranchLock } from '../../hooks/useBranchLock';

interface Props {
  value: string;
  onChange: (branchId: string) => void;
  branches: Array<{ id: string; name: string }>;
}

/**
 * «الرئيسية»'s branch picker. A branch manager locked to their branch
 * (seen-reports-by-role-study.md, phase 2) sees it named, and no list of the
 * others: the figures are their branch's whatever is picked, the database
 * sees to that.
 */
export function DashboardBranchPicker({ value, onChange, branches }: Props) {
  const { t } = useTranslation();
  const lock = useBranchLock();
  const icon = <Store size={16} className="text-brand shrink-0" />;
  if (lock) {
    const own = branches.filter((b) => b.id === lock);
    return (
      <SmartSelect value={lock} onChange={() => {}} disabled options={own.map((b) => ({ value: b.id, label: branchDisplayName(b.name, t), icon }))} />
    );
  }
  return (
    <SmartSelect
      value={value}
      onChange={onChange}
      options={[
        { value: 'all', label: t('common.all_branches', 'جميع الفروع'), icon },
        ...branches.map((b) => ({ value: b.id, label: branchDisplayName(b.name, t), icon })),
      ]}
    />
  );
}
