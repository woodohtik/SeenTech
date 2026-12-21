import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Customer } from '../../../types';
import { customerQueryPrefill } from '../customerPickList';
import { inputClass } from './formClasses';
import { useQuickCustomer, type TakenCustomer } from './useQuickCustomer';

const FIELD = cn(inputClass, 'h-11 py-0');
const ERR = 'm-0 mt-1 text-sm font-bold text-danger';

/**
 * «عميل جديد» on the order's page, in the customer's own box (seen-order-inline-customer-task.md, item 1): no window.
 * The name and the mobile on one line («عميل جديد», name, mobile, «مؤسسة؟», «إضافة», ×; two lines on a phone), what
 * was typed in the search already in its field, the cursor in the name. «مؤسسة؟» opens its fields under the box
 * (Esc or a press outside closes them; what was typed stays). «إضافة» (or Enter in the mobile) saves the customer as
 * «الوصول السريع»'s window does (useQuickCustomer) and hands them on; × (or Esc) goes back to the search, nothing saved.
 * What is wrong is said under its field; a mobile another customer has names them, with «اختره».
 */
export function InlineNewCustomer({ tenantId, query, onAdded, onCancel, onPick }: {
  tenantId: string;
  /** What was typed in the search. */
  query: string;
  onAdded: (customer: Customer) => void;
  onCancel: () => void;
  /** «اختره»: the customer already on that mobile. */
  onPick: (customer: TakenCustomer) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [prefill] = useState(() => customerQueryPrefill(query));
  const { register, save, taken, clearTaken, formState: { errors, isSubmitting } } = useQuickCustomer({ tenantId, ...prefill, onAdded, inline: true });
  const [org, setOrg] = useState(false);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const orgButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => { nameRef.current?.focus(); }, []);
  // A press outside the organisation's fields closes them (not on their own button: it toggles).
  useEffect(() => {
    if (!org) return undefined;
    const away = (e: MouseEvent) => {
      const at = e.target as Node;
      if (!panel.current?.contains(at) && !orgButton.current?.contains(at)) setOrg(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [org]);

  const add = () => { void save(); };
  // Inside the order's form: Enter and Esc are the box's (the order is neither saved nor left).
  const keys = (next?: () => void) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); (next ?? add)(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (org && panel.current?.contains(e.target as Node)) { setOrg(false); orgButton.current?.focus(); } else onCancel(); }
  };
  const name = register('name' as any);
  const phone = register('phone' as any, { onChange: clearTaken });
  const err = (key: string) => (errors as any)[key]?.message as string | undefined;
  const phoneError = taken ? t('orders.inline_customer.phone_taken', { name: taken.name }) : err('phone');

  return (
    <div className="relative">
      <div role="group" aria-label={t('orders.pick.new_customer')} data-inline-customer=""
        className="grid grid-cols-2 items-start gap-2 rounded-xl border-2 border-brand bg-surface p-2 min-[900px]:flex min-[900px]:items-start">
        <span className="col-span-2 self-center px-1 text-sm font-black text-brand min-[900px]:shrink-0">{t('orders.pick.new_customer')}</span>
        <div className="min-w-0 min-[900px]:flex-1">
          <input {...name} ref={(el) => { name.ref(el); nameRef.current = el; }} type="text" autoComplete="off"
            aria-label={t('orders.quick_customer.name')} placeholder={t('orders.quick_customer.name')} aria-required="true"
            aria-invalid={err('name') ? true : undefined} aria-describedby={err('name') ? `${id}-name` : undefined}
            onKeyDown={keys(() => phoneRef.current?.focus())} className={FIELD} />
          {err('name') && <p id={`${id}-name`} className={ERR}>{err('name')}</p>}
        </div>
        <div className="min-w-0 min-[900px]:w-44 min-[900px]:shrink-0">
          <input {...phone} ref={(el) => { phone.ref(el); phoneRef.current = el; }} type="text" dir="ltr" inputMode="tel" autoComplete="off"
            aria-label={t('orders.quick_customer.phone')} placeholder="05xxxxxxxx" aria-required="true"
            aria-invalid={phoneError ? true : undefined} aria-describedby={phoneError ? `${id}-phone` : undefined}
            onKeyDown={keys()} className={cn(FIELD, 'text-start tabular-nums')} />
          {phoneError && (
            <p id={`${id}-phone`} className={cn(ERR, 'flex flex-wrap items-center gap-x-2')}>
              <span>{phoneError}</span>
              {taken && (
                <button type="button" onClick={() => onPick(taken)} className="min-h-9 rounded-lg px-2 font-black text-brand underline underline-offset-2 hover:bg-brand/10">
                  {t('orders.inline_customer.choose')}
                </button>
              )}
            </p>
          )}
        </div>
        <div className="col-span-2 flex items-center gap-2 min-[900px]:contents">
          <button ref={orgButton} type="button" aria-expanded={org} aria-controls={`${id}-org`} onClick={() => setOrg((o) => !o)}
            className={cn('min-h-11 shrink-0 rounded-xl border border-dashed px-3 text-sm font-bold',
              org ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content-muted hover:border-brand hover:text-brand')}>
            {t('orders.inline_customer.org')}
          </button>
          <button type="button" onClick={add} disabled={isSubmitting} aria-busy={isSubmitting || undefined}
            className="min-h-11 shrink-0 rounded-xl bg-brand px-5 text-sm font-black text-white hover:bg-brand/90 disabled:opacity-50">
            {t('orders.inline_customer.add')}
          </button>
          <button type="button" onClick={onCancel} aria-label={t('orders.inline_customer.cancel')} title={t('orders.inline_customer.cancel')}
            className="grid size-11 shrink-0 place-items-center rounded-full text-content-muted hover:bg-surface-muted hover:text-content">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {org && (
        <div ref={panel} id={`${id}-org`} data-inline-customer-org=""
          className="absolute inset-x-0 top-full z-40 mt-1 grid grid-cols-1 gap-3 rounded-2xl border border-border bg-surface p-3 shadow-[0_12px_32px_rgba(14,42,66,0.18)] min-[640px]:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={`${id}-company`} className="mb-1 block text-sm font-bold text-content-muted">{t('orders.quick_customer.org_name')}</label>
            <input id={`${id}-company`} type="text" autoFocus {...register('companyName' as any)} onKeyDown={keys()} className={FIELD} />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${id}-trn`} className="mb-1 block text-sm font-bold text-content-muted">{t('orders.quick_customer.trn')}</label>
            <input id={`${id}-trn`} type="text" dir="ltr" inputMode="numeric" placeholder="3xxxxxxxxxxxxx3" {...register('trn' as any)} onKeyDown={keys()}
              aria-invalid={err('trn') ? true : undefined} aria-describedby={err('trn') ? `${id}-trn-error` : undefined} className={cn(FIELD, 'text-start')} />
            {err('trn') && <p id={`${id}-trn-error`} className={ERR}>{err('trn')}</p>}
          </div>
          <div className="min-w-0 min-[640px]:col-span-2">
            <label htmlFor={`${id}-address`} className="mb-1 block text-sm font-bold text-content-muted">{t('orders.quick_customer.address')}</label>
            <input id={`${id}-address`} type="text" {...register('address' as any)} onKeyDown={keys()} className={FIELD} />
          </div>
        </div>
      )}
      {/* A wrong tax number with its fields closed: said under the box, and they open on «مؤسسة؟». */}
      {!org && err('trn') && <p className={ERR}>{t('orders.quick_customer.trn')}: {err('trn')}</p>}
    </div>
  );
}

export default InlineNewCustomer;
