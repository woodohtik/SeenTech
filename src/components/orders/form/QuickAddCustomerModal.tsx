import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus, X, Zap } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { customerSchema } from '../../../lib/validations';
import { Customer } from '../../../types';
import { useToast } from '../../../contexts/ToastContext';
import { formatSaudiPhone } from '../../../utils/phoneUtils';
import { NEW_CUSTOMER_STYLE } from '../../../utils/newCustomerDefaults';
import { withStylePrefsKept } from '../../../utils/customerStylePrefs';
import { DialogFrame } from '../../ui/DialogFrame';
import { inputClass } from './formClasses';

const LABEL = 'text-sm font-bold text-content-muted';

/**
 * «عميل جديد» on the way to an order (seen-order-flow-customer-first-task.md,
 * phase 2, question 5): the name and the mobile are enough. An organisation
 * ticks «العميل مؤسسة أو شركة» for its name, tax number and address. No
 * measurements here -- they are taken on the order's piece. The customers
 * page keeps its full «إضافة عميل» form.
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
  const { error: toastError, formError, success: toastSuccess } = useToast();
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: initialName, phone: initialPhone, email: '', companyName: '', trn: '', notes: '',
      isTest: false, isB2B: false, address: '', city: '',
      measurements: { ...NEW_CUSTOMER_STYLE }, // M11: no style chosen until someone presses one
      styles: { neckShape: 'round', sleeveStyle: 'normal', pocketType: 'none' },
    } as any,
  });
  const isOrg = !!watch('isB2B' as any);

  const onInvalid = (errs: any) => {
    const missing: string[] = [];
    if (errs.name) missing.push(t('orders.quick_customer.name'));
    if (errs.phone) missing.push(t('orders.quick_customer.phone'));
    if (errs.trn) missing.push(t('orders.quick_customer.trn'));
    formError(missing.length > 0
      ? t('orders.complete_customer_fields', { fields: missing.join(t('common.list_separator')) })
      : t('orders.customer_name_phone_invalid'));
  };

  const onSubmit = async (data: any) => {
    // An unticked organisation saves none of its fields, whatever was typed before unticking.
    const org = data.isB2B ? { companyName: data.companyName, trn: data.trn, address: data.address } : { companyName: '', trn: '', address: '' };
    const customerData: any = {
      name: data.name,
      phone: formatSaudiPhone(data.phone),
      email: null,
      notes: data.notes || null,
      measurements: withStylePrefsKept(data.measurements, undefined),
      // Address data lives inside styles, as the customers screen stores it.
      styles: { ...(data.styles || {}), address: org.address || '', city: '' },
      company_name: org.companyName ? org.companyName : null,
      vat_number: org.trn ? org.trn : null,
      tenant_id: tenantId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_test: !!data.isTest,
    };
    try {
      const { data: row, error } = await supabase.from('customers').insert(customerData).select().single();
      if (error) throw error;
      toastSuccess(t('orders.customer_added_success'));
      onAdded({
        ...row,
        companyName: row.company_name,
        trn: row.vat_number,
        isTest: row.is_test,
        isB2B: !!row.company_name,
        createdAt: row.created_at,
        tenantId: row.tenant_id,
      } as unknown as Customer);
    } catch (error: any) {
      console.error(error);
      toastError(error ? getFriendlyErrorMessage(error) : t('orders.customer_add_failed'));
    }
  };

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
      <form onSubmit={(e) => { e.stopPropagation(); void handleSubmit(onSubmit, onInvalid)(e); }} className="flex-1 min-h-0 flex flex-col" noValidate>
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
            <span className="text-sm font-bold text-warning flex items-center gap-2"><Zap size={16} aria-hidden="true" />{t('common.test_data')}</span>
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
