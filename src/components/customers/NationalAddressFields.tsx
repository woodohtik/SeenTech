import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { IconInput } from '../ui/IconInput';
import type { NationalAddressForm } from '../../shared/nationalAddress';

type Key = Exclude<keyof NationalAddressForm, 'country'>;

/**
 * seen-b2b-tax-invoice-official-task.md, phase 1: the Saudi national address's six
 * fields, the same for the shop (settings), a business customer (its page) and
 * the POS's «أكمل بيانات المنشأة». Two columns at any width, so it fits a
 * phone and a window alike; the numbers take digits only.
 */
export function NationalAddressFields({ value, onChange, idPrefix, missing = [], disabled, required }: {
  value: NationalAddressForm;
  onChange: (next: NationalAddressForm) => void;
  idPrefix: string;
  /** Parts to mark as required and empty. */
  missing?: readonly string[];
  disabled?: boolean;
  /** Mark the five required parts with *. */
  required?: boolean;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const field = (key: Key, digits?: number) => (
    <IconInput
      id={`${idPrefix}-${key}`}
      label={`${t(`national_address.${key}`)}${required && key !== 'additional_number' ? ' *' : ''}`}
      value={value[key]}
      disabled={disabled}
      data-address-field={key}
      inputMode={digits ? 'numeric' : undefined}
      dir={digits ? 'ltr' : undefined}
      maxLength={digits}
      onChange={(e) => onChange({ ...value, [key]: digits ? e.target.value.replace(/\D/g, '').slice(0, digits) : e.target.value })}
      error={missing.includes(key) ? t('national_address.required') : undefined}
    />
  );
  return (
    <div role="group" aria-labelledby={titleId} data-national-address="" className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <p id={titleId} className="text-sm font-black text-content">{t('national_address.title')}</p>
        <p className="text-sm text-content-muted">{t('national_address.hint')}</p>
      </div>
      <div className="col-span-2">{field('street')}</div>
      {field('district')}
      {field('city')}
      {field('building_number', 4)}
      {field('postal_code', 5)}
      {field('additional_number', 4)}
    </div>
  );
}
