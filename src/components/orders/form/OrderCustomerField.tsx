import React from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import { SmartSelect } from '../../ui/SmartSelect';
import { sectionLabelClass } from './formClasses';

/**
 * What was typed in the search fills the new customer
 * (seen-splash-pickers-style-groups-google-signup-task.md, question 3):
 * all digits (with + or spaces) is a phone, anything else a name.
 */
export function customerQueryPrefill(query: string): { initialName?: string; initialPhone?: string } {
  const q = query.trim();
  if (!q) return {};
  return /^\+?[\d\s]+$/.test(q) ? { initialPhone: q } : { initialName: q };
}

/**
 * The new order's customer (phase 3): «إنشاء عميل جديد» is the list's first
 * row -- no button beside it -- and «اختر عميل...» is the field's hint, not
 * a row. The parent opens the quick-add form with what was typed.
 */
export function OrderCustomerField({
  value, onChange, customers, loading, error, onCreate, children,
}: {
  value: string;
  onChange: (id: string) => void;
  customers: { id: string; name: string }[];
  loading: boolean;
  error?: string;
  onCreate: (query: string) => void;
  /** Under the field: the error, the «filled from their last order» line. */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <div className="flex items-center h-6"><label className={sectionLabelClass}>{t('common.customer')}</label></div>
      <div aria-invalid={!!error}>
        <SmartSelect
          value={value}
          onChange={onChange}
          placeholder={loading ? t('common.loading') : t('orders.choose_customer')}
          options={customers.map((c) => ({ value: c.id, label: c.name }))}
          error={!!error}
          action={{
            label: t('orders.create_customer'),
            icon: UserPlus,
            onSelect: onCreate,
            emptyLabel: (query) => t('orders.create_customer_named', { name: query.trim() }),
          }}
        />
      </div>
      {error && <p className="text-sm text-danger font-bold">{error}</p>}
      {children}
    </div>
  );
}
