import React from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, UserRound } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * The order's customer (seen-order-flow-customer-first-task.md, phase 3):
 * a card -- the name, the mobile, the organisation if it is one -- chosen on
 * the page before. «تغيير العميل» opens that page again; the order's pieces
 * stay.
 */
export function OrderCustomerCard({ customer, loading, error, onChange, children }: {
  customer: { id: string; name: string; phone?: string | null; companyName?: string | null } | null | undefined;
  loading?: boolean;
  error?: string;
  /** Left out: the customer cannot be changed here. */
  onChange?: () => void;
  /** Under the name: «تم تعبئة تفضيلات ...». */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const change = onChange && (
    <button type="button" onClick={onChange}
      className="min-h-12 shrink-0 px-4 rounded-xl border border-border bg-surface text-sm font-bold text-content hover:border-brand hover:text-brand">
      {t(customer ? 'orders.customer_card.change' : 'orders.customer_card.choose')}
    </button>
  );
  // One line of the page's top strip (seen-quick-start-and-no-scroll-order-task.md, phase 3): no frame of its own.
  return (
    <div role="group" aria-label={t('common.customer')} aria-invalid={error ? true : undefined} data-order-customer
      className={cn('flex min-h-12 min-w-0 items-center gap-3 rounded-xl', error && 'ring-2 ring-danger/40')}>
      <div className="grid size-11 shrink-0 place-items-center rounded-full bg-brand/10 text-brand"><UserRound size={22} aria-hidden="true" /></div>
      <div className="min-w-0 flex-1 leading-tight">
        {customer ? (
          <>
            <p className="m-0 truncate text-base font-black text-content">{customer.name}</p>
            <p className="m-0 flex min-w-0 items-center gap-x-3 truncate text-sm font-medium text-content-muted">
              {customer.phone && <bdi dir="ltr" className="tabular-nums">{customer.phone}</bdi>}
              {customer.companyName && <span className="inline-flex min-w-0 items-center gap-1 truncate"><Building2 size={14} aria-hidden="true" />{customer.companyName}</span>}
            </p>
          </>
        ) : loading ? (
          <p role="status" className="m-0 text-sm font-bold text-content-muted">{t('common.loading')}</p>
        ) : (
          <p className="m-0 text-sm font-bold text-content-muted">{t('orders.customer_card.none')}</p>
        )}
        {error && <p className="m-0 text-sm font-bold text-danger">{error}</p>}
        {children}
      </div>
      {change}
    </div>
  );
}

export default OrderCustomerCard;
