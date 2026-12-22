import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Search, UserPlus, UserRound, WifiOff, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { InlineNewCustomer } from './InlineNewCustomer';
import { inputClass } from './formClasses';
import { forgetPickList, useOrderCustomerPick, type PickCustomer } from '../customerPickList';

export interface FieldCustomer { id: string; name: string; phone?: string | null; companyName?: string | null }

/**
 * The order's customer, chosen on the order itself (seen-order-one-page-customer-task.md,
 * phase 1): a combobox in the page's top strip. Typed: a name or a mobile; the list
 * (useOrderCustomerPick: the newest dealings first, the device's list offline) opens
 * over the page without moving it. «عميل جديد» is its first item for whoever may add
 * one (customers.create): the box itself becomes the new customer's fields, no window
 * (InlineNewCustomer, seen-order-inline-customer-task.md); added, they are chosen. Chosen: the card, and (×) to choose
 * another -- the pieces stay. ↑↓ move, Enter chooses, Esc closes, Tab leaves.
 */
export function OrderCustomerField({ tenantId, customer, pending, error, canAdd, autoFocus, onTopLine, onChange }: {
  tenantId: string;
  customer: FieldCustomer | null | undefined;
  /** A customer is named (the address) but not read yet. */
  pending?: boolean;
  error?: string;
  /** customers.create: «عميل جديد» in the list. */
  canAdd: boolean;
  autoFocus?: boolean;
  /** On the page's top line (seen-order-measure-inline-task.md): a box of its own, its error marked without a line under it. */
  onTopLine?: boolean;
  /** The chosen customer's id ('' when cleared), with the row it was chosen from: the card shows it at once. */
  onChange: (customerId: string, row?: FieldCustomer & { measurements?: Record<string, any> | null }) => void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  const listId = useId();
  const showList = open && !customer;
  const { rows, loading, offline, failed } = useOrderCustomerPick(tenantId, query);
  const typed = query.trim();
  // The options in order: «عميل جديد» first (when allowed), then the customers.
  const options: Array<PickCustomer | 'add'> = [...(canAdd ? ['add' as const] : []), ...rows];
  const optionId = (i: number) => `${listId}-o${i}`;

  // (×): the search takes the card's place, with the cursor in it.
  useEffect(() => {
    if (!customer && !adding && refocus.current) { refocus.current = false; input.current?.focus(); }
  }, [customer, adding]);
  useEffect(() => { setActive(-1); }, [query, rows.length]);

  const choose = (option: PickCustomer | 'add') => {
    if (option === 'add') { setAdding(true); setOpen(false); return; }
    setOpen(false); setQuery('');
    onChange(option.id, option);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showList) { setOpen(true); return; }
      if (options.length === 0) return;
      // The first ↓ lands on the first customer; ↑ reaches «عميل جديد».
      const first = canAdd && rows.length > 0 ? 1 : 0;
      setActive((i) => (e.key === 'ArrowDown' ? (i < 0 ? first : Math.min(i + 1, options.length - 1)) : Math.max(i - 1, 0)));
    } else if (e.key === 'Enter' && showList && active >= 0 && options[active]) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape' && showList) {
      // The list's Esc, not the page's (TailoringOrderForm leaves on an Esc not prevented).
      e.preventDefault(); e.stopPropagation(); setOpen(false);
    } else if (e.key === 'Tab') setOpen(false);
  };
  const lastOrder = (c: PickCustomer) => (c.lastOrderAt
    ? t('orders.pick.last_order', { date: new Date(c.lastOrderAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }) })
    : c.lastOrderAt === null ? t('orders.pick.no_orders') : null);
  const status = loading ? t('common.loading') : failed ? t('orders.pick.failed') : rows.length === 0 ? t(typed ? 'orders.pick.not_found' : 'orders.pick.empty') : null;

  return (
    <div data-order-customer aria-invalid={error ? true : undefined} className={cn('relative min-w-0 rounded-xl', error && 'ring-2 ring-danger/40', onTopLine && (customer || pending) && 'border border-border bg-surface px-2')}>
      {customer || pending ? (
        <div role="group" aria-label={t('common.customer')} className="flex min-h-12 min-w-0 items-center gap-3">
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
            ) : <p role="status" className="m-0 text-sm font-bold text-content-muted">{t('common.loading')}</p>}
          </div>
          {customer && (
            <button type="button" aria-label={t('orders.customer_field.clear')} title={t('orders.customer_field.clear')}
              onClick={() => { refocus.current = true; setOpen(true); onChange(''); }}
              className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface text-content-muted hover:border-brand hover:text-brand">
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : adding ? (
        <InlineNewCustomer
          tenantId={tenantId}
          query={query}
          onCancel={() => { refocus.current = true; setAdding(false); }}
          onPick={(found) => { setAdding(false); setQuery(''); onChange(found.id, found); }}
          onAdded={(added: any) => {
            // A new customer: the list kept for «طلب جديد» is read again next time.
            forgetPickList(tenantId);
            setAdding(false); setQuery('');
            onChange(added.id, { id: added.id, name: added.name, phone: added.phone, companyName: added.companyName ?? null, measurements: added.measurements ?? null });
          }}
        />
      ) : (
        <div className="relative">
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 text-content-muted" />
          <input ref={input} type="text" role="combobox" value={query} autoFocus={autoFocus} autoComplete="off"
            aria-label={t('common.customer')} aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined} aria-invalid={error ? true : undefined}
            placeholder={t('orders.customer_field.placeholder')}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
            onBlur={() => setOpen(false)} onKeyDown={onKeyDown}
            // Room for the 🔍 (the shared class's p-3 comes after a ps-* in the CSS).
            style={{ paddingInlineStart: '2.5rem' }} className={cn(inputClass, error && 'border-danger')} />
        </div>
      )}
      {error && <p className={onTopLine ? 'sr-only' : 'm-0 mt-1 text-sm font-bold text-danger'}>{error}</p>}

      {showList && (
        <div data-order-customer-list className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_12px_32px_rgba(14,42,66,0.18)]">
          {offline && (
            <p role="status" className="m-0 flex items-center gap-2 border-b border-border px-3 py-2 text-sm font-bold text-warning">
              <WifiOff size={16} aria-hidden="true" /> {t('orders.pick.offline')}
            </p>
          )}
          <ul id={listId} role="listbox" aria-label={t('common.customer')} aria-busy={loading} className="m-0 max-h-[min(60vh,24rem)] list-none overflow-y-auto overscroll-contain p-1">
            {options.map((option, i) => (
              <li key={option === 'add' ? 'add' : option.id} id={optionId(i)} role="option" aria-selected={i === active}
                // Keeps the cursor in the field: the click chooses, the blur does not close first.
                onMouseDown={(e) => e.preventDefault()} onClick={() => choose(option)} onMouseEnter={() => setActive(i)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2', i === active && 'bg-brand/10')}>
                {option === 'add' ? (
                  <span className="inline-flex items-center gap-2 font-bold text-brand">
                    <UserPlus size={18} aria-hidden="true" />
                    {typed ? t('orders.customer_field.add_typed', { name: typed }) : t('orders.pick.new_customer')}
                  </span>
                ) : (
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-base font-black text-content">{option.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm font-medium text-content-muted">
                      <bdi dir="ltr" className="tabular-nums">{option.phone}</bdi>
                      {option.companyName && <span className="inline-flex items-center gap-1"><Building2 size={14} aria-hidden="true" />{option.companyName}</span>}
                      {lastOrder(option) && <span>{lastOrder(option)}</span>}
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {status && <p role="status" className="m-0 border-t border-border px-3 py-3 text-center text-sm font-bold text-content-muted">{status}</p>}
        </div>
      )}

    </div>
  );
}

export default OrderCustomerField;
