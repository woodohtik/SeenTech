import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { UserPlus, X } from 'lucide-react';
import { Icon } from '../../ui/Icon';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { Customer } from '../../../types';
import { formatSaudiPhone } from '../../../utils/phoneUtils';
import { DialogFrame } from '../../ui/DialogFrame';
import { inputClass } from './formClasses';
import { useQuickCustomer } from './useQuickCustomer';

const LABEL = 'text-sm font-bold text-content-muted';

/**
 * «عميل جديد» on the way to an order (seen-order-flow-customer-first-task.md,
 * phase 2, question 5): the name and the mobile are enough. An organisation
 * ticks «العميل مؤسسة أو شركة» for its name, tax number and address. No
 * measurements here -- they are taken on the order's piece. The customers
 * page keeps its full «إضافة عميل» form. The order page adds one in its own box
 * (InlineNewCustomer); this window is «الوصول السريع»'s.
 */
function QuickAddCustomerModal({
  tenantId, onClose, onAdded, initialName = '', initialPhone = '', forOrder = true,
}: {
  tenantId: string;
  onClose: () => void;
  onAdded: (customer: Customer) => void;
  /** What was typed in the search (all digits: the mobile; anything else: the name). */
  initialName?: string;
  initialPhone?: string;
  /** Saving goes on to the order (the button says so); false from «الرئيسية». */
  forOrder?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  // The form, its checks and its save: one with the order page's own box (seen-order-inline-customer-task.md).
  const { register, save, watch, setValue, formState: { errors, isSubmitting } } = useQuickCustomer({ tenantId, initialName, initialPhone, onAdded });
  const isOrg = !!watch('isB2B' as any);

  return (
    <DialogFrame onClose={onClose} labelledBy={titleId} dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="bg-surface w-full max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border text-start font-sans">
      <div className="flex items-start justify-between gap-3 p-4 main-640:p-6 border-b border-border shrink-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 bg-brand text-white rounded-2xl shrink-0"><UserPlus size={20} aria-hidden="true" /></div>
          <div className="min-w-0">
            <h3 id={titleId} className="m-0 text-lg font-black text-content">{t('orders.quick_customer.title')}</h3>
            <p className="m-0 mt-1 text-sm font-medium text-content-muted">{t(forOrder ? 'orders.quick_customer.hint_order' : 'orders.quick_customer.hint')}</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {/* Inside the order's <form>: its save is its own, or the order's «يرجى إكمال الحقول…» comes up too. */}
      <form onSubmit={(e) => { e.stopPropagation(); void save(e); }} className="flex-1 min-h-0 flex flex-col" noValidate>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 main-640:p-6 space-y-4">
          <div className="space-y-1">
            <label htmlFor="quick-customer-name" className={LABEL}>{t('orders.quick_customer.name')} <span aria-hidden="true" className="text-danger">*</span></label>
            <input id="quick-customer-name" {...register('name' as any)} aria-required="true" aria-invalid={!!errors.name} autoComplete="off" className={inputClass} />
            {errors.name && <p className="text-sm text-danger font-bold">{String(errors.name.message)}</p>}
          </div>
          <div className="space-y-1">
            <label htmlFor="quick-customer-phone" className={LABEL}>{t('orders.quick_customer.phone')} <span aria-hidden="true" className="text-danger">*</span></label>
            <input
              id="quick-customer-phone"
              {...register('phone' as any, { onBlur: (e) => setValue('phone' as any, formatSaudiPhone(e.target.value)) })}
              dir="ltr" inputMode="tel" autoComplete="off" aria-required="true" aria-invalid={!!errors.phone} // «+966...» reads left to right
              className={inputClass}
            />
            {errors.phone && <p className="text-sm text-danger font-bold">{String(errors.phone.message)}</p>}
          </div>

          <label htmlFor="quick-customer-org" className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2">
            <input type="checkbox" id="quick-customer-org" {...register('isB2B' as any)} className="w-5 h-5 text-brand border-border rounded focus:ring-brand" />
            <span className="text-sm font-bold text-content">{t('orders.quick_customer.is_org')}</span>
          </label>
          {isOrg && (
            <div className="space-y-4 rounded-xl border border-border bg-surface-muted p-3">
              <div className="space-y-1">
                <label htmlFor="quick-customer-company" className={LABEL}>{t('orders.quick_customer.org_name')}</label>
                <input id="quick-customer-company" type="text" {...register('companyName' as any)} className={inputClass} />
              </div>
              <div className="space-y-1">
                <label htmlFor="quick-customer-trn" className={LABEL}>{t('orders.quick_customer.trn')}</label>
                <input id="quick-customer-trn" type="text" inputMode="numeric" {...register('trn' as any)} aria-invalid={!!errors.trn} className={inputClass} dir="ltr" />
                {errors.trn && <p className="text-sm text-danger font-bold">{String(errors.trn.message)}</p>}
              </div>
              <div className="space-y-1">
                <label htmlFor="quick-customer-address" className={LABEL}>{t('orders.quick_customer.address')}</label>
                <input id="quick-customer-address" type="text" {...register('address' as any)} className={inputClass} />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="quick-customer-notes" className={LABEL}>{t('orders.quick_customer.notes')}</label>
            <textarea id="quick-customer-notes" {...register('notes' as any)} className={cn(inputClass, 'h-20 resize-none')} />
          </div>

          <label htmlFor="quick-customer-test" data-test-tool className="flex min-h-11 cursor-pointer items-center gap-3 p-3 bg-warning/5 rounded-2xl border border-warning/10">
            <input type="checkbox" id="quick-customer-test" {...register('isTest' as any)} className="w-5 h-5 text-brand border-border rounded focus:ring-brand" />
            <span className="text-sm font-bold text-warning flex items-center gap-2"><Icon name="seen-chalk" size={16} />{t('common.test_data')}</span>
          </label>
        </div>

        <div className="shrink-0 flex items-center justify-end gap-3 border-t border-border p-4 main-640:px-6 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button type="button" onClick={onClose} className="min-h-11 px-5 rounded-xl text-content-muted font-bold hover:bg-surface-muted text-sm">{t('common.cancel')}</button>
          <button type="submit" disabled={isSubmitting} className="min-h-11 bg-brand text-white px-6 rounded-xl font-bold hover:bg-brand/90 disabled:opacity-50 text-sm">
            {isSubmitting ? t('common.saving') : t(forOrder ? 'orders.quick_customer.save_to_order' : 'orders.quick_customer.save')}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}

export default QuickAddCustomerModal;
