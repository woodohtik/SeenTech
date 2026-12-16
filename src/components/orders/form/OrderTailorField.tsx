import React from 'react';
import { useTranslation } from 'react-i18next';
import { SmartSelect } from '../../ui/SmartSelect';
import { QuickAddTailor } from '../../staff/QuickAddTailor';
import { stripLabelClass } from './formClasses';
import { TopLineField } from './OrderInlinePage';

type Tailor = { id: string; name: string };

/**
 * The new order's tailor (seen-splash-pickers-style-groups-google-signup-task.md,
 * phase 3): «إضافة خياط» is the list's first row for whoever may add staff
 * (no link above the list), «بلا تعيين» the first choice after it. The row
 * asks the parent to open OrderTailorWindow.
 */
export function OrderTailorField({ value, onChange, tailors, onAdd, label, onTopLine }: {
  value: string;
  onChange: (id: string) => void;
  tailors: Tailor[];
  /** Given only to whoever may add staff (staff.create). */
  onAdd?: () => void;
  /** The field's name in this trade (useVerticalTerms). */
  label?: string;
  /** On the page's first line: its name inside the box (seen-order-measure-inline-task.md). */
  onTopLine?: boolean;
}) {
  const { t } = useTranslation();
  const name = label ?? t('orders.assigned_tailor');
  const select = (
      <SmartSelect
        {...(onTopLine ? { className: 'h-[46px] min-h-0 w-full rounded-xl border-0 bg-transparent px-3 shadow-none' } : {})}
        value={value}
        onChange={onChange}
        options={[
          { value: '', label: t('orders.assigned_tailor_none') },
          ...tailors.map((s) => ({ value: s.id, label: s.name })),
        ]}
        action={onAdd ? { label: t('orders.add_tailor'), onSelect: onAdd } : undefined}
      />
  );
  if (onTopLine) return <TopLineField label={t('orders.fit.tailor_short')} title={name} named>{select}</TopLineField>;
  return (
    <div className="min-w-0 space-y-1">
      <label className={stripLabelClass}>{name}</label>
      {select}
    </div>
  );
}

/**
 * The add-tailor window of the order. It must be rendered OUTSIDE the order's
 * <form> (beside the quick-add customer window): inside it, the employee form
 * was a form within a form -- saving the tailor submitted the page (the order
 * lost, the employee's fields in the address bar) and fired the order's own
 * submit. After the save the tailors are read again and the one the list
 * didn't have before is chosen (question 4).
 */
export function OrderTailorWindow({ open, onClose, tailors, onReload, onChoose, tenantId, currentStaffEmail }: {
  open: boolean;
  onClose: () => void;
  tailors: Tailor[];
  /** Reads the tailors again and returns them. */
  onReload: () => Promise<Tailor[]>;
  onChoose: (id: string) => void;
  tenantId: string;
  currentStaffEmail?: string;
}) {
  const pickTheNewOne = async () => {
    const before = new Set(tailors.map((s) => s.id));
    const added = (await onReload()).find((s) => !before.has(s.id));
    if (added) onChoose(added.id);
  };
  return <QuickAddTailor open={open} onClose={onClose} onAdded={() => { void pickTheNewOne(); }} tenantId={tenantId} currentStaffEmail={currentStaffEmail} />;
}
