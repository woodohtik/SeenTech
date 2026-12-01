import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SmartSelect } from '../../ui/SmartSelect';
import { QuickAddTailor } from '../../staff/QuickAddTailor';
import { sectionLabelClass } from './formClasses';

type Tailor = { id: string; name: string };

/**
 * The new order's tailor (seen-splash-pickers-style-groups-google-signup-task.md,
 * phase 3): «إضافة خياط» is the list's first row for whoever may add staff
 * (no link above the list), «بلا تعيين» the first choice after it, and the
 * tailor just added is chosen (question 4) -- the one the list didn't have
 * before.
 */
export function OrderTailorField({
  value, onChange, tailors, canAdd, tenantId, currentStaffEmail, onReload, label,
}: {
  value: string;
  onChange: (id: string) => void;
  tailors: Tailor[];
  canAdd: boolean;
  tenantId: string;
  currentStaffEmail?: string;
  /** Reads the tailors again and returns them. */
  onReload: () => Promise<Tailor[]>;
  /** The field's name in this trade (useVerticalTerms). */
  label?: string;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);

  const pickTheNewOne = async () => {
    const before = new Set(tailors.map((s) => s.id));
    const next = await onReload();
    const added = next.find((s) => !before.has(s.id));
    if (added) onChange(added.id);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center h-6"><label className={sectionLabelClass}>{label ?? t('orders.assigned_tailor')}</label></div>
      <SmartSelect
        value={value}
        onChange={onChange}
        options={[
          { value: '', label: t('orders.assigned_tailor_none') },
          ...tailors.map((s) => ({ value: s.id, label: s.name })),
        ]}
        action={canAdd ? { label: t('orders.add_tailor'), onSelect: () => setAdding(true) } : undefined}
      />
      {canAdd && (
        <QuickAddTailor
          open={adding}
          onClose={() => setAdding(false)}
          onAdded={() => { void pickTheNewOne(); }}
          tenantId={tenantId}
          currentStaffEmail={currentStaffEmail}
        />
      )}
    </div>
  );
}
