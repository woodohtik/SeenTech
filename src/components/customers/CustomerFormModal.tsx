import { CustomerOrgFields } from './CustomerOrgFields';
import { CustomerPriceLevelFields } from './CustomerPriceLevelFields';
import { MeasurementSelector } from '../measurements/MeasurementSelector';
import { DialogDiv } from '../ui/DialogFrame';
import { formatSaudiPhone } from '../../utils/phoneUtils';
import { Ruler, ShoppingBag, X, Zap, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { Measurements } from '../../types';
import { motion } from 'motion/react';
import { IconInput } from '../ui/IconInput';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import VisualMeasurements from '../VisualMeasurements';
import { cn } from '../../lib/utils';
import type { FieldErrors, UseFormGetValues, UseFormHandleSubmit, UseFormRegister, UseFormSetValue, UseFormWatch } from 'react-hook-form';
import type { MeasurementKey } from '../../constants/measurementFields';
import type { Customer } from '../../types';
import type { TFunction } from 'i18next';
import type { VerticalCapabilities } from '../../types/expansion';
import type { MeasurementUnit } from '../../utils/measurementUnits';
import type { FabricEstimateSettings } from '../../utils/fabricEstimate';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Customers.tsx. */
interface CustomerFormModalProps {
  setIsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isRtl: boolean;
  handleSubmit: UseFormHandleSubmit<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "retail" | "wholesale" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }, { name: string; phone: string; isB2B: boolean; priceLevel: "retail" | "wholesale"; isTest: boolean; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; creditLimit?: number | "" | null | undefined; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: number | "" | null | undefined; paymentDueDays?: number | "" | null | undefined; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes: Partial<Record<"hips" | MeasurementKey, string>> | undefined; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: number | undefined; chest?: number | undefined; shoulders?: number | undefined; sleeves?: number | undefined; length?: number | undefined; bottomWidth?: number | undefined; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; }>;
  onSubmit: (data: any) => Promise<void>;
  onInvalidSubmit: (formErrors: any) => void;
  editingCustomer: Customer | null;
  t: TFunction<"translation", undefined>;
  register: UseFormRegister<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "retail" | "wholesale" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }>;
  errors: FieldErrors<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "retail" | "wholesale" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }>;
  voiceSupported: boolean;
  setValue: UseFormSetValue<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "retail" | "wholesale" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }>;
  hasBodyMeasurements: boolean;
  sendMeasurementsLink: (customer: Customer) => Promise<void>;
  watch: UseFormWatch<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "retail" | "wholesale" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }>;
  handleError: (err: any, contextStr?: string | undefined) => void;
  toastSuccess: (message: string, description?: string | undefined) => void;
  watchMeasurements: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined;
  verticalCapabilities: VerticalCapabilities;
  measurementUnit: MeasurementUnit;
  fabricEstimateSettings: FabricEstimateSettings;
  vertical: string;
  getValues: UseFormGetValues<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "retail" | "wholesale" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }>;
  isSubmitting: boolean;
}

export default function CustomerFormModal({ setIsModalOpen, isRtl, handleSubmit, onSubmit, onInvalidSubmit, editingCustomer, t, register, errors, voiceSupported, setValue, hasBodyMeasurements, sendMeasurementsLink, watch, handleError, toastSuccess, watchMeasurements, verticalCapabilities, measurementUnit, fabricEstimateSettings, vertical, getValues, isSubmitting }: CustomerFormModalProps) {
  const requiredMeasurements = useRequiredMeasurements(hasBodyMeasurements ? verticalCapabilities.body_measurements : null);
  return (
    <DialogDiv onClose={() => setIsModalOpen(false)} aria-labelledby="customer-form-title" className="fixed inset-0 z-[150] flex items-end main-640:items-center justify-center p-0 main-640:p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="relative w-full max-w-[clamp(320px,94vw,1100px)] max-h-[92vh] main-640:max-h-[90vh] rounded-t-3xl main-640:rounded-3xl bg-[var(--surface)] shadow-2xl flex flex-col my-auto border border-border z-10 overflow-hidden"
        dir={isRtl ? "rtl" : "ltr"}
      >
        {/* The shop's required measurements stop the save, by name (seen-measurement-templates-task.md). */}
        <form onSubmit={handleSubmit((data) => (requiredMeasurements.ok(data.measurements) ? onSubmit(data) : undefined), onInvalidSubmit)} className="flex flex-col flex-1 max-h-[90vh] overflow-hidden">
          {/* Header (Fixed) */}
          <div className="sticky top-0 z-10 flex items-center justify-between p-4 main-640:p-6 border-b border-[var(--border)] bg-[var(--surface)] shrink-0 bg-brand/5">
            <h3 id="customer-form-title" className="text-base main-640:text-lg main-900:text-xl font-black text-content">
              {editingCustomer ? t('customers.edit_customer') : t('pos.add_new_customer')}
            </h3>
            <button type="button" onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted">
              <X size={20} />
            </button>
          </div>
          
          {/* Body (Scrollable) */}
          <div className={cn("flex-1 overflow-y-auto p-4 main-640:p-6 space-y-6", isRtl ? "text-right" : "text-left")}>
          
          <div className="grid grid-cols-1 main-720:grid-cols-2 gap-6 mb-8">
            <div className="space-y-2">
              <label htmlFor="customer-name" className="text-sm font-bold text-content-muted">{t('login.full_name')} <span className="text-danger">*</span></label>
              <IconInput
                id="customer-name"
                {...register('name')}
                error={errors.name?.message}
                endIcon={voiceSupported ? <VoiceMicButton onResult={(text) => setValue('name', text)} /> : undefined}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="customer-phone" className="text-sm font-bold text-content-muted">{t('onboarding.fields.phone')} <span className="text-danger">*</span></label>
              <IconInput
                id="customer-phone"
                {...register('phone')}
                onBlur={(e) => {
                  const formatted = formatSaudiPhone(e.target.value);
                  setValue('phone', formatted);
                }}
                error={errors.phone?.message}
              />
            </div>
          </div>
    
          {hasBodyMeasurements && editingCustomer?.measurementsToken && (
            <button
              type="button"
              onClick={() => sendMeasurementsLink({ ...editingCustomer, phone: watch('phone'), name: watch('name') })}
              className="mb-8 px-4 py-2.5 bg-brand/10 text-brand font-bold text-sm rounded-xl hover:bg-brand/20 transition-all flex items-center gap-2 w-fit"
            >
              <Ruler size={16} />
              {t('customers.send_measurements_link')}
            </button>
          )}
          {hasBodyMeasurements && editingCustomer?.id && (
            <button
              type="button"
              onClick={async () => {
                const { error: revokeError } = await supabase.rpc('revoke_measurements_link', { p_customer_id: editingCustomer.id });
                if (revokeError) handleError(revokeError as any, t('customers.measurements_link_failed'));
                else toastSuccess(t('customers.measurements_link_revoked'));
              }}
              className="-mt-6 mb-8 px-4 py-2 text-content-muted font-bold text-sm rounded-xl hover:bg-surface-muted transition-all w-fit"
            >
              {t('customers.revoke_measurements_link')}
            </button>
          )}
    
          <h4 className="text-lg font-bold text-content mb-4 pt-4 border-t border-border flex items-center gap-2">
            <ShoppingBag size={20} className="text-brand" />
            {t('customers.b2b_data')}
          </h4>
    
          <div className="grid grid-cols-1 main-720:grid-cols-2 gap-6 mb-8 pb-8 border-b border-border">
            <div className="space-y-2">
              <label htmlFor="customer-company-name" className="text-sm font-bold text-content-muted">{t('customers.company_name_full')} <span className="opacity-70 text-sm">({t('common.optional')})</span></label>
              <IconInput
                id="customer-company-name"
                type="text"
                {...register('companyName' as any)}
                placeholder={t('customers.b2b_invoice_note')}
                error={errors.companyName?.message as string | undefined}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="customer-trn" className="text-sm font-bold text-content-muted">{t('customers.trn_company')} <span className="opacity-70 text-sm">({t('common.optional')})</span></label>
              <IconInput
                id="customer-trn"
                type="text"
                inputMode="numeric"
                maxLength={15}
                {...register('trn' as any)}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 15);
                  setValue('trn' as any, val, { shouldValidate: true });
                }}
                dir="ltr"
                placeholder={t('common.trn_placeholder')}
                error={errors.trn?.message as string | undefined}
              />
            </div>
          </div>
    
          {/* Measurements: only for an activity that takes them -- thobe for
              men's tailoring, as before (seen-verticals-readiness-task.md Phase 4). */}
          {hasBodyMeasurements && (
          <>
          <h4 className="text-lg font-bold text-content mb-4 flex items-center gap-2">
            <Zap size={20} className="text-brand" />
            {t('customers.visual_details_and_interactive_measurements')}
          </h4>
    
          <div className="mb-8">
            <VisualMeasurements 
              values={watchMeasurements || {}}
              onChange={(field, value) => setValue(`measurements.${field}` as any, value)}
            />
          </div>
    
          <div className="mb-8 pt-8 border-t border-border">
            <h3 className="text-sm font-black text-content flex items-center gap-2 mb-4">
              <div className="w-1.5 h-4 bg-brand rounded-full" />
              {t('customers.interactive_measurement_selector')}
            </h3>
            <MeasurementSelector set={verticalCapabilities.body_measurements}
              values={(watchMeasurements as Measurements) || {}}
              onChange={(newMeasurements) => {
                Object.entries(newMeasurements).forEach(([key, value]) => {
                  setValue(`measurements.${key}` as any, value);
                });
              }}
              measurementUnit={measurementUnit}
              fabricEstimate={{ settings: fabricEstimateSettings }}
            />
          </div>
    
          </>
          )}
    
          {vertical === 'specialty_clothing' && (
            <div className="mt-8 pt-8 border-t border-border">
              <CustomerOrgFields
                value={{
                  contactName: (watch('contactName' as any) as string) || '', contactPhone: (watch('contactPhone' as any) as string) || '',
                  deliveryAddresses: (watch('deliveryAddresses' as any) as string[]) || [],
                  depositPercent: (watch('paymentDepositPercent' as any) as number | '') ?? '', dueDays: (watch('paymentDueDays' as any) as number | '') ?? '',
                }}
                onChange={(next) => {
                  if (next.contactName !== undefined) setValue('contactName' as any, next.contactName as any, { shouldDirty: true });
                  if (next.contactPhone !== undefined) setValue('contactPhone' as any, next.contactPhone as any, { shouldDirty: true });
                  if (next.deliveryAddresses !== undefined) setValue('deliveryAddresses' as any, next.deliveryAddresses as any, { shouldDirty: true });
                  if (next.depositPercent !== undefined) setValue('paymentDepositPercent' as any, next.depositPercent as any, { shouldDirty: true });
                  if (next.dueDays !== undefined) setValue('paymentDueDays' as any, next.dueDays as any, { shouldDirty: true });
                }}
              />
            </div>
          )}
    
          {vertical === 'fabric_store' && (
            <div className="mt-8 pt-8 border-t border-border">
              <CustomerPriceLevelFields
                priceLevel={(watch('priceLevel' as any) as 'retail' | 'wholesale') || 'retail'}
                creditLimit={watch('creditLimit' as any) as number | ''}
                onChange={(next) => {
                  if (next.priceLevel !== undefined) setValue('priceLevel' as any, next.priceLevel as any, { shouldDirty: true });
                  if (next.creditLimit !== undefined) setValue('creditLimit' as any, next.creditLimit as any, { shouldDirty: true });
                }}
              />
            </div>
          )}
    
          <div className="space-y-2 mb-8 mt-8 pt-8 border-t border-border">
            <label htmlFor="customer-notes" className="text-sm font-bold text-content-muted">{t('customers.additional_notes')}</label>
            <div className="relative">
              <textarea id="customer-notes" {...register('notes')} className={cn("w-full bg-surface border border-border rounded-xl p-3 pe-10 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold h-24 text-content", isRtl ? "text-right" : "text-left")} />
              {voiceSupported && (
                <div className="absolute top-2 end-2">
                  <VoiceMicButton onResult={(text) => setValue('notes', [getValues('notes'), text].filter(Boolean).join(' '))} />
                </div>
              )}
            </div>
          </div>
    
          {/* isTest Flag */}
          <div className="flex items-center gap-3 p-4 bg-warning/5 rounded-2xl border border-warning/10 mb-8">
            <input
              type="checkbox"
              id="isTest"
              {...register('isTest')}
              className="w-6 h-6 text-brand border-border rounded focus:ring-brand"
            />
            <label htmlFor="isTest" className="text-sm font-bold text-warning flex items-center gap-2">
              <Zap size={16} />
              {t('common.test_data')}
            </label>
          </div>
    
          </div>
    
          {/* Footer (Fixed) */}
          <div className="sticky bottom-0 z-10 shrink-0 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] main-640:px-6 main-640:pt-6 main-640:pb-[calc(1.5rem+env(safe-area-inset-bottom))] border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3 shadow-md">
            <div>
              {Object.keys(errors).length > 0 && (
                <p className="text-sm text-danger font-bold flex items-center gap-1">
                  <AlertCircle size={14} />
                  <span>{t('customers.name_phone_required')}</span>
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setIsModalOpen(false)} className="px-6 py-2.5 main-640:px-8 main-640:py-3.5 text-content-muted font-bold hover:text-content transition-colors text-sm main-640:text-base">{t('common.cancel')}</button>
              <button 
                type="submit" 
                disabled={isSubmitting}
                className="bg-brand text-white px-8 py-2.5 main-640:px-12 main-640:py-3.5 rounded-xl font-bold hover:bg-brand/90 shadow-lg shadow-brand/20 transition-all hover:scale-102 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed text-sm main-640:text-base"
              >
                {isSubmitting ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </DialogDiv>
  );
}
