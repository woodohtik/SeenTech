import { fieldsForGarment, lineTypeOf } from '../../../utils/garmentFields';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import type { FieldSchema } from '../../../types/expansion';
import { localizedLabel, localizedOptions } from '../../../utils/verticalLabels';
import { SmartSelect } from '../../ui/SmartSelect';
import { smallLabelClass } from './formClasses';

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
    <div className="main-720:col-span-4 mt-4 pt-4 border-t border-border grid grid-cols-1 main-720:grid-cols-3 gap-4">
      {shown.map((f) => {
        const path = `items.${index}.attributes.${f.field_key}`;
        const value = watch(path);
        if (f.field_type === 'select') {
          return (
            <div key={f.field_key} className="space-y-1">
              <label className={smallLabelClass}>{localizedLabel(f, i18n.language)}</label>
              <SmartSelect
                value={value ?? ''}
                onChange={(val) => setValue(path, val)}
                className="w-full bg-surface rounded-xl shadow-sm"
                options={[{ value: '', label: t('orders.choose_option') }, ...localizedOptions(f, i18n.language)]}
              />
            </div>
          );
        }
        if (f.field_type === 'bool') {
          return (
            <div key={f.field_key} className="space-y-1">
              <label className={smallLabelClass}>{localizedLabel(f, i18n.language)}</label>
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
          <div key={f.field_key} className="space-y-1">
            <label className={smallLabelClass}>{localizedLabel(f, i18n.language)}</label>
            <input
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
