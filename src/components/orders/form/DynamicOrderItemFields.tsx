import { fieldsForGarment, lineTypeOf } from '../../../utils/garmentFields';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import type { FieldSchema } from '../../../types/expansion';
import { localizedLabel, localizedOptions } from '../../../utils/verticalLabels';
import { SmartSelect } from '../../ui/SmartSelect';
import { smallLabelClass } from './formClasses';

/** The field that says what the piece is: a women's garment_type, a furniture piece_type. */
const TYPE_FIELDS = new Set(['garment_type', 'piece_type']);

/**
 * Item fields for any activity other than men's tailoring, from the
 * activity's own field schema. Values live in items[index].attributes.
 */
function DynamicOrderItemFields({
  index, fields, watch, setValue,
}: {
  index: number;
  fields: FieldSchema[];
  watch: (name: any) => any;
  setValue: (name: any, value: any) => void;
}) {
  const { t, i18n } = useTranslation();
  // A field shows for the garments it belongs to (an abaya's style on an abaya).
  const shown = fieldsForGarment(fields, lineTypeOf(watch(`items.${index}`)));
  if (shown.length === 0) return null;

  return (
    <div className="grid grid-cols-1 main-720:grid-cols-3 gap-4" data-order-item-fields>
      {shown.map((f) => {
        const path = `items.${index}.attributes.${f.field_key}`;
        const value = watch(path);
        const label = localizedLabel(f, i18n.language);
        // Each field is a group named by its label (seen-clothing-direction-task.md): «نوع القطعة» is found by its name.
        const group = { role: 'group', 'aria-label': label } as const;
        const inputId = `order-item-${index}-attr-${f.field_key}`;
        if (f.field_type === 'select') {
          return (
            <div key={f.field_key} className="space-y-1" {...group}>
              <label className={smallLabelClass}>{label}</label>
              <SmartSelect
                value={value ?? ''}
                onChange={(val) => {
                  setValue(path, val);
                  // The piece's type names the piece (the save needs its name: «نوع القطعة مطلوب»), unless the
                  // person typed a name of their own (seen-clothing-direction-task.md, phase 1).
                  if (TYPE_FIELDS.has(f.field_key)) {
                    const name = String(watch(`items.${index}.garmentType`) ?? '').trim();
                    if (!name || name === String(value ?? '')) setValue(`items.${index}.garmentType`, val);
                  }
                }}
                className="w-full bg-surface rounded-xl shadow-sm"
                options={[{ value: '', label: t('orders.choose_option') }, ...localizedOptions(f, i18n.language)]}
              />
            </div>
          );
        }
        if (f.field_type === 'bool') {
          return (
            <div key={f.field_key} className="space-y-1" {...group}>
              <label className={smallLabelClass}>{label}</label>
              <button
                type="button"
                onClick={() => setValue(path, !value)}
                className={cn(
                  "w-full px-3 py-2.5 rounded-xl border-2 text-sm font-bold transition-all",
                  value ? "border-brand bg-brand/10 text-brand" : "border-border bg-surface text-content-muted"
                )}
              >
                {value ? t('common.yes') : t('common.no')}
              </button>
            </div>
          );
        }
        return (
          <div key={f.field_key} className="space-y-1" {...group}>
            <label htmlFor={inputId} className={smallLabelClass}>{label}</label>
            <input
              id={inputId}
              type={f.field_type === 'number' ? 'number' : 'text'}
              value={value ?? ''}
              onChange={(e) => setValue(path, f.field_type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
              className="w-full bg-surface border border-border rounded-xl p-3 text-sm font-bold text-content outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
          </div>
        );
      })}
    </div>
  );
}

export default DynamicOrderItemFields;
