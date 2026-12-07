import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Search, UserPlus, WifiOff } from 'lucide-react';
import { isRtlLang } from '../../lib/direction';
import { ORDER_CARD, OrderStepHeader } from './OrderPageHeader';
import QuickAddCustomerModal from './form/QuickAddCustomerModal';
import { inputClass } from './form/formClasses';
import { customerQueryPrefill, useOrderCustomerPick, type PickCustomer } from './customerPickList';

/**
 * seen-order-flow-customer-first-task.md, phase 1: «طلب جديد» starts here --
 * the customer first. A search by name or mobile, the newest dealings listed
 * (question 4), and «عميل جديد» for one who is not there: the short window,
 * filled with what was typed, then on to the order (question 3).
 */
export function OrderCustomerPick({ tenantId, backLabel, onBack, onPick }: {
  tenantId: string;
  backLabel: string;
  onBack: () => void;
  onPick: (customerId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const { rows, loading, offline, failed } = useOrderCustomerPick(tenantId, query);
  const searched = query.trim() !== '';

  const lastOrder = (c: PickCustomer) => (c.lastOrderAt
    ? t('orders.pick.last_order', { date: new Date(c.lastOrderAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }) })
    : c.lastOrderAt === null ? t('orders.pick.no_orders') : null);

  const addButton = (label: string, className: string) => (
    <button type="button" onClick={() => setAdding(true)} className={className}>
      <UserPlus size={18} aria-hidden="true" /> {label}
    </button>
  );

  return (
    <section aria-label={t('orders.pick.title')} data-order-customer-pick className="w-full text-start" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
      <OrderStepHeader title={t('orders.pick.title')} subtitle={t('orders.pick.subtitle')} backLabel={backLabel} onBack={onBack} />

      <div className={ORDER_CARD}>
        <div className="flex flex-col main-640:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={18} aria-hidden="true" className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 text-content-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('orders.pick.search')}
              placeholder={t('orders.pick.search')}
              autoComplete="off"
              autoFocus
              className={`${inputClass} ps-10`}
            />
          </div>
          {addButton(t('orders.pick.new_customer'), 'min-h-11 shrink-0 inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-brand text-white font-bold hover:bg-brand/90')}
        </div>

        {offline && (
          <p role="status" className="mt-3 flex items-center gap-2 text-sm font-bold text-warning">
            <WifiOff size={16} aria-hidden="true" /> {t('orders.pick.offline')}
          </p>
        )}

        <div className="mt-4" aria-live="polite" aria-busy={loading}>
          {rows.length > 0 ? (
            <ul className="m-0 list-none p-0 divide-y divide-border rounded-2xl border border-border" data-testid="order-customer-list">
              {rows.map((c) => {
                const last = lastOrder(c);
                return (
                  <li key={c.id} className="flex items-center gap-3 px-3 py-2.5 main-640:px-4">
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-base font-black text-content">{c.name}</p>
                      <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm font-medium text-content-muted">
                        <bdi dir="ltr" className="tabular-nums">{c.phone}</bdi>
                        {c.companyName && <span className="inline-flex items-center gap-1"><Building2 size={14} aria-hidden="true" />{c.companyName}</span>}
                        {last && <span>{last}</span>}
                      </p>
                    </div>
                    <button type="button" onClick={() => onPick(c.id)} aria-label={t('orders.pick.choose_named', { name: c.name })}
                      className="min-h-11 shrink-0 px-4 rounded-xl border border-brand/30 bg-brand/5 text-brand font-bold hover:bg-brand hover:text-white">
                      {t('orders.pick.choose')}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : loading ? (
            <p role="status" className="m-0 py-8 text-center text-sm font-bold text-content-muted">{t('common.loading')}</p>
          ) : (
            <div className="py-8 text-center space-y-3">
              <p className="m-0 text-base font-bold text-content">{t(failed ? 'orders.pick.failed' : searched ? 'orders.pick.not_found' : 'orders.pick.empty')}</p>
              {!failed && addButton(t(searched ? 'orders.pick.add_typed' : 'orders.pick.new_customer'),
                'min-h-11 inline-flex items-center justify-center gap-2 px-5 rounded-xl border border-brand/30 bg-brand/5 text-brand font-bold hover:bg-brand hover:text-white')}
            </div>
          )}
        </div>
      </div>

      {adding && (
        <QuickAddCustomerModal
          tenantId={tenantId}
          {...customerQueryPrefill(query)}
          onClose={() => setAdding(false)}
          onAdded={(customer) => { setAdding(false); onPick(customer.id); }}
        />
      )}
    </section>
  );
}

export default OrderCustomerPick;
