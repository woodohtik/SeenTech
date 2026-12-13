import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Plus, X } from 'lucide-react';
import { OrderWindow } from '../orders/form/OrderWindow';

export interface OrgFields {
  contactName: string;
  contactPhone: string;
  deliveryAddresses: string[];
  depositPercent: number | '';
  dueDays: number | '';
}

/**
 * An organisation customer (seen-open-verticals-task.md, wave 3, item 1): a
 * school, a hospital, a company -- the person to talk to, where to deliver
 * (up to five), and the payment terms (the deposit, and the days to pay the
 * rest after delivery; past them the order shows as overdue).
 *
 * `addressesInWindow` (the customer's page, which never scrolls --
 * seen-customer-page-no-scroll-task.md, phase 2 item 6): the addresses, a list
 * that grows, are a short line and a button that opens them in a window.
 */
export function CustomerOrgFields({ value, onChange, addressesInWindow }: { value: OrgFields; onChange: (next: Partial<OrgFields>) => void; addressesInWindow?: boolean }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const input = 'w-full h-12 px-3 rounded-xl border border-border bg-surface text-content';
  const label = 'block text-sm font-bold text-content-muted';
  const addresses = value.deliveryAddresses.length ? value.deliveryAddresses : [''];
  const setAddress = (i: number, v: string) => onChange({ deliveryAddresses: addresses.map((a, j) => (j === i ? v : a)) });

  const addressList = () => (
      <div className="space-y-2">
        <span className={label}>{t('customers.org.addresses')}</span>
        {addresses.map((a, i) => (
          <div key={i} className="flex gap-2">
            <input aria-label={t('customers.org.address_n', { n: i + 1 })} value={a} maxLength={200} onChange={(e) => setAddress(i, e.target.value)} className={input} />
            {addresses.length > 1 && (
              <button type="button" onClick={() => onChange({ deliveryAddresses: addresses.filter((_, j) => j !== i) })} aria-label={t('common.delete')}
                className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-content-muted hover:bg-surface-muted"><X size={16} aria-hidden="true" /></button>
            )}
          </div>
        ))}
        {addresses.length < 5 && (
          <button type="button" onClick={() => onChange({ deliveryAddresses: [...addresses, ''] })}
            className="min-h-11 inline-flex items-center gap-1 px-3 rounded-xl border border-border text-sm font-bold text-content"><Plus size={14} aria-hidden="true" />{t('customers.org.add_address')}</button>
        )}
      </div>
  );

  return (
    <div className="space-y-4" data-testid="customer-org-fields">
      <h4 className="text-base font-bold text-content">{t('customers.org.title')}</h4>
      <div className="grid grid-cols-1 main-640:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="org-contact-name" className={label}>{t('customers.org.contact_name')}</label>
          <input id="org-contact-name" value={value.contactName} maxLength={120} onChange={(e) => onChange({ contactName: e.target.value })} className={input} />
        </div>
        <div className="space-y-2">
          <label htmlFor="org-contact-phone" className={label}>{t('customers.org.contact_phone')}</label>
          <input id="org-contact-phone" type="tel" dir="ltr" value={value.contactPhone} maxLength={30} onChange={(e) => onChange({ contactPhone: e.target.value })} className={input} />
        </div>
      </div>
      {addressesInWindow ? (
        <div className="flex min-w-0 items-center gap-2">
          <MapPin size={16} aria-hidden="true" className="shrink-0 text-content-muted" />
          <p className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-content" data-org-addresses="">
            {value.deliveryAddresses.filter((a) => a.trim()).join(t('common.list_separator')) || t('customers.org.addresses')}
          </p>
          <button type="button" onClick={() => setEditing(true)} aria-haspopup="dialog"
            className="min-h-11 shrink-0 rounded-xl border border-border px-3 text-sm font-bold text-content hover:border-brand">
            {value.deliveryAddresses.some((a) => a.trim()) ? t('customers.fit.addresses', { count: value.deliveryAddresses.filter((a) => a.trim()).length }) : t('customers.fit.add_address')}
          </button>
          <OrderWindow open={editing} onClose={() => setEditing(false)} title={t('customers.org.addresses')} name="org-addresses">
            {addressList()}
          </OrderWindow>
        </div>
      ) : addressList()}
      <div className="grid grid-cols-1 main-640:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="org-deposit" className={label}>{t('customers.org.deposit_percent')}</label>
          <input id="org-deposit" type="number" inputMode="decimal" min={0} max={100} dir="ltr" value={value.depositPercent}
            onChange={(e) => onChange({ depositPercent: e.target.value === '' ? '' : Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className={input} />
        </div>
        <div className="space-y-2">
          <label htmlFor="org-due-days" className={label}>{t('customers.org.due_days')}</label>
          <input id="org-due-days" type="number" inputMode="numeric" min={0} max={365} dir="ltr" value={value.dueDays}
            onChange={(e) => onChange({ dueDays: e.target.value === '' ? '' : Math.max(0, Math.min(365, Math.floor(Number(e.target.value) || 0))) })} className={input} />
        </div>
      </div>
    </div>
  );
}
