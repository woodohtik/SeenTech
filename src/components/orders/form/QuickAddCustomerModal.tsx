import { MeasurementSelector } from '../../measurements/MeasurementSelector';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ShoppingBag, UserPlus, X, Zap } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { customerSchema } from '../../../lib/validations';
import { Customer, Measurements } from '../../../types';
import { useToast } from '../../../contexts/ToastContext';
import { useMeasurementUnit } from '../../../hooks/useMeasurementUnit';
import { useFabricEstimateSettings } from '../../../hooks/useFabricEstimateSettings';
import { useVerticalConfig } from '../../../hooks/useVerticalConfig';
import { formatSaudiPhone } from '../../../utils/phoneUtils';
import { NEW_CUSTOMER_STYLE } from '../../../utils/newCustomerDefaults';
import VisualMeasurements from '../../VisualMeasurements';
import { inputClass, sectionLabelClass } from './formClasses';
import { useRequiredMeasurements } from '../../measurements/useRequiredMeasurements';

function QuickAddCustomerModal({
  tenantId, onClose, onAdded, initialName = '', initialPhone = '',
}: {
  tenantId: string;
  onClose: () => void;
  onAdded: (customer: Customer) => void;
  /** What was typed in the order's customer search
   *  (seen-splash-pickers-style-groups-google-signup-task.md, question 3). */
  initialName?: string;
  initialPhone?: string;
}) {
  const { t, i18n } = useTranslation();
  const { capabilities } = useVerticalConfig();
  const requiredMeasurements = useRequiredMeasurements(capabilities.body_measurements);
  const { error: toastError, success: toastSuccess } = useToast();
  const measurementUnit = useMeasurementUnit(tenantId);
  const fabricEstimateSettings = useFabricEstimateSettings(tenantId);
  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: initialName, phone: initialPhone, email: '', companyName: '', trn: '', notes: '',
      isTest: false, isB2B: false, address: '', city: '',
      measurements: { ...NEW_CUSTOMER_STYLE }, // M11: no style chosen until someone presses one
      styles: { neckShape: 'round', sleeveStyle: 'normal', pocketType: 'none' },
    } as any,
  });
  const measurements = watch('measurements' as any);

  const onInvalid = (errs: any) => {
    const missing: string[] = [];
    if (errs.name) missing.push(t('login.full_name'));
    if (errs.phone) missing.push(t('onboarding.fields.phone'));
    toastError(missing.length > 0
      ? t('orders.complete_customer_fields', { fields: missing.join(t('common.list_separator')) })
      : t('orders.customer_name_phone_invalid'));
  };

  const onSubmit = async (data: any) => {
    const { address, city, latitude, longitude, companyName, trn, isTest } = data;
    const customerData: any = {
      name: data.name,
      phone: formatSaudiPhone(data.phone),
      email: data.email || null,
      notes: data.notes || null,
      measurements: data.measurements || {},
      // Address data lives inside styles, as the customers screen stores it.
      styles: { ...(data.styles || {}), address, city, latitude, longitude },
      company_name: companyName ? companyName : null,
      vat_number: trn ? trn : null,
      tenant_id: tenantId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_test: !!isTest,
    };

    try {
      const { data: row, error } = await supabase.from('customers').insert(customerData).select().single();
      if (error) throw error;
      onAdded({
        ...row,
        companyName: row.company_name,
        trn: row.vat_number,
        isTest: row.is_test,
        isB2B: !!row.company_name,
        createdAt: row.created_at,
        tenantId: row.tenant_id,
      } as unknown as Customer);
      toastSuccess(t('orders.customer_added_success'));
    } catch (error: any) {
      console.error(error);
      toastError(error ? getFriendlyErrorMessage(error) : t('orders.customer_add_failed'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto font-sans"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={t('pos.add_new_customer')}
        onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="relative w-full max-w-[clamp(320px,94vw,1100px)] max-h-[90vh] rounded-[var(--radius-card)] bg-[var(--surface)] shadow-2xl flex flex-col my-auto border border-border overflow-hidden text-start"
        dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between p-4 main-640:p-6 border-b border-[var(--border)] bg-brand/5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand text-white rounded-2xl shrink-0 shadow-sm"><UserPlus size={20} /></div>
            <h3 className="text-base main-640:text-lg main-900:text-xl font-black text-content">{t('pos.add_new_customer')}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted">
            <X size={20} />
          </button>
        </div>

        {/* The shop's required measurements stop the save, by name (seen-measurement-templates-task.md). */}
        <form onSubmit={handleSubmit((data: any) => (requiredMeasurements.ok(data.measurements) ? onSubmit(data) : undefined), onInvalid)} className="flex-1 overflow-y-auto p-4 main-640:p-6 space-y-6">
          <div className="grid grid-cols-1 main-720:grid-cols-2 gap-6">
            <div className="space-y-1">
              <label htmlFor="quick-customer-name" className="text-sm font-bold text-content-muted">{t('login.full_name')}</label>
              <input id="quick-customer-name" {...register('name' as any)} className={inputClass} />
              {errors.name && <p className="text-sm text-danger font-bold">{String(errors.name.message)}</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="quick-customer-phone" className="text-sm font-bold text-content-muted">{t('onboarding.fields.phone')}</label>
              <input
                id="quick-customer-phone"
                {...register('phone' as any)}
                onBlur={(e) => setValue('phone' as any, formatSaudiPhone(e.target.value))}
                className={inputClass}
              />
              {errors.phone && <p className="text-sm text-danger font-bold">{String(errors.phone.message)}</p>}
            </div>
          </div>

          <h4 className="text-lg font-bold text-content pt-4 border-t border-border flex items-center gap-2">
            <ShoppingBag size={20} className="text-brand" />
            {t('orders.b2b_data_title')}
          </h4>
          <div className="grid grid-cols-1 main-720:grid-cols-2 gap-6 pb-4 border-b border-border">
            <div className="space-y-2">
              <label htmlFor="quick-customer-company" className="text-sm font-bold text-content-muted">{t('orders.company_name_label')} <span className="opacity-70 text-sm">{t('common.optional')}</span></label>
              <input id="quick-customer-company" type="text" {...register('companyName' as any)} className={inputClass} placeholder={t('orders.company_name_placeholder')} />
            </div>
            <div className="space-y-2">
              <label htmlFor="quick-customer-trn" className="text-sm font-bold text-content-muted">{t('orders.company_trn_label')} <span className="opacity-70 text-sm">{t('common.optional')}</span></label>
              <input id="quick-customer-trn" type="text" {...register('trn' as any)} className={inputClass} dir="ltr" placeholder={t('common.trn_placeholder')} />
              {errors.trn && <p className="text-sm text-danger font-bold">{String(errors.trn.message)}</p>}
            </div>
          </div>

          <MeasurementSelector set={capabilities.body_measurements}
            values={(measurements as Measurements) || {}}
            onChange={(next) => {
              Object.entries(next).forEach(([key, value]) => setValue(`measurements.${key}` as any, value));
            }}
            measurementUnit={measurementUnit}
            fabricEstimate={{ settings: fabricEstimateSettings }}
          />
          <div className="space-y-4 empty:hidden">
            <VisualMeasurements
              heading={(
                <h4 className={cn(sectionLabelClass, "flex items-center gap-2")}>
                  <Zap size={16} />
                  {t('orders.visual_details_title')}
                </h4>
              )}
              values={measurements || {}}
              onChange={(field, val) => setValue(`measurements.${field}` as any, val)}
            />
          </div>

          <div className="space-y-2 pt-6 border-t border-border">
            <label htmlFor="quick-customer-notes" className="text-sm font-bold text-content-muted">{t('orders.extra_notes')}</label>
            <textarea id="quick-customer-notes" {...register('notes' as any)} className={cn(inputClass, "h-24")} />
          </div>

          <div data-test-tool className="flex items-center gap-3 p-4 bg-warning/5 rounded-2xl border border-warning/10">
            <input type="checkbox" id="quick-customer-test" {...register('isTest' as any)} className="w-5 h-5 text-brand border-border rounded focus:ring-brand" />
            <label htmlFor="quick-customer-test" className="text-sm font-bold text-warning flex items-center gap-2">
              <Zap size={16} />
              {t('common.test_data')}
            </label>
          </div>

          <div className="sticky bottom-0 z-10 -mx-4 main-640:-mx-6 px-4 main-640:px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} className="px-6 py-2.5 text-content-muted font-bold hover:text-content transition-colors text-sm">{t('common.cancel')}</button>
            <button type="submit" disabled={isSubmitting} className="bg-brand text-white px-8 py-2.5 rounded-xl font-bold hover:bg-brand/90 shadow-lg shadow-brand/20 transition-all disabled:opacity-50 text-sm">
              {isSubmitting ? t('common.saving') : t('orders.confirm_add_customer')}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export default QuickAddCustomerModal;
