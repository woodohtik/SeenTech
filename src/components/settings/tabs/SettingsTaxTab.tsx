import { CheckCircle2, AlertCircle, ShieldCheck, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../../lib/utils';
import { IconInput } from '../../ui/IconInput';
import { Controller, type Control, type FieldErrors, type UseFormHandleSubmit, type UseFormRegister, type UseFormSetValue } from 'react-hook-form';
import type { TFunction } from 'i18next';
import type { SettingsFormValues } from './settingsForm';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Settings.tsx. */
interface SettingsTaxTabProps {
  handleSubmit: UseFormHandleSubmit<SettingsFormValues, { name: string; address: string; commercialRegister: string; inventoryStrategy: "decentralized" | "centralized"; phone?: string | undefined; city?: string | undefined; postalCode?: string | undefined; logoUrl?: string | undefined; currencySymbol?: string | undefined; measurementUnit?: "inch" | "cm" | undefined; fabricEstimate?: { wasteCm: number; defaultWidthCm: number; narrowWidthCm: number; } | undefined; taxSettings?: { enabled: boolean; vatRate: number; tailoringTaxType: "exclusive" | "inclusive" | "exempt"; trn?: string | undefined; legalName?: string | undefined; } | undefined; notificationSettings?: { lowStock: boolean; newOrder: boolean; dailyClose: boolean; tomorrowDelivery: boolean; } | undefined; }>;
  onSave: (data: any) => Promise<void>;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  taxEnabled: boolean | undefined;
  register: UseFormRegister<SettingsFormValues>;
  control: Control<SettingsFormValues>;
  setValue: UseFormSetValue<SettingsFormValues>;
  errors: FieldErrors<SettingsFormValues>;
  tailoringTaxType: "exclusive" | "inclusive" | "exempt";
  saveSuccess: boolean;
  canEdit: boolean;
  isSubmitting: boolean;
}

export default function SettingsTaxTab({ handleSubmit, onSave, isRtl, t, taxEnabled, register, control, setValue, errors, tailoringTaxType, saveSuccess, canEdit, isSubmitting }: SettingsTaxTabProps) {
  return (
    <form onSubmit={handleSubmit(onSave)} className="bg-surface p-4 main-640:p-6 main-900:p-8 rounded-2xl main-900:rounded-3xl border border-border shadow-xl shadow-brand/5 space-y-6 w-full">
      <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 border-b border-border pb-6 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
        <div className="p-3 bg-brand/10 text-brand rounded-2xl shadow-inner shrink-0">
          <FileText size={28} />
        </div>
        <div>
          <h3 className="text-xl main-640:text-2xl font-black text-content">{t('settings_page.tax.title', 'الامتثال الضريبي')}</h3>
          <p className="text-sm text-content-muted font-medium mt-0.5">{t('settings_page.tax.subtitle', 'إدارة معايير هيئة الزكاة والضريبة والجمارك (ZATCA)')}</p>
        </div>
      </div>
    
      <div className="space-y-6 w-full">
        <label className={cn(
          "flex flex-col main-640:flex-row items-stretch main-640:items-center justify-between p-4 main-640:p-6 rounded-2xl border-2 cursor-pointer transition-all gap-4 group",
          taxEnabled ? "border-brand bg-brand/5 shadow-md shadow-brand/5" : "border-border hover:border-brand/20 bg-surface-muted/30"
        )}>
          <div className={cn("max-w-xl", isRtl ? "text-right" : "text-left")}>
            <h4 className="text-base main-640:text-lg font-black text-content flex items-center gap-2 main-640:gap-3">
              {t('settings_page.tax.enabled', 'ضريبة القيمة المضافة')}
              {taxEnabled && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="bg-success text-white p-1 rounded-full">
                  <ShieldCheck size={14} />
                </motion.span>
              )}
            </h4>
            <p className="text-sm text-content-muted mt-1.5 font-medium leading-relaxed">{t('settings_page.tax.enabled_desc', 'تنحسب على كل بيع وتطلع في الفاتورة')}</p>
          </div>
          {/* As every switch of the system, with its state in words (seen-full-live-test-2026-12-13-task.md, ت20): it looked off while on. */}
          <div className="flex items-center justify-end main-640:justify-start gap-2 shrink-0">
            <input type="checkbox" {...register('taxSettings.enabled')} className="sr-only" />
            <span data-vat-state="" className={cn('text-sm font-black', taxEnabled ? 'text-brand' : 'text-content-muted')}>
              {taxEnabled ? t('settings_page.tax.state_on', 'مفعّلة') : t('settings_page.tax.state_off', 'موقوفة')}
            </span>
            <span data-vat-switch="" aria-hidden="true" className={cn('flex h-7 w-14 items-center rounded-full px-1 transition-colors', taxEnabled ? 'justify-end bg-brand' : 'justify-start bg-border')}>
              <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
            </span>
          </div>
        </label>
    
        <AnimatePresence>
          {taxEnabled && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="grid grid-cols-1 main-640:grid-cols-2 gap-4 main-640:gap-6 bg-surface-muted/30 p-4 main-640:p-6 rounded-2xl border border-border/50"
            >
              <div className="space-y-1.5">
              <IconInput
                type="text"
                maxLength={15}
                placeholder={t('common.trn_placeholder')}
                label={t('settings_page.tax.trn', 'الرقم الضريبي (TRN - 15 خانة)')}
                {...register('taxSettings.trn')}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 15);
                  setValue('taxSettings.trn', val, { shouldValidate: true });
                }}
                className="text-left"
                error={errors.taxSettings?.trn?.message}
                dir="ltr"
              />
              {/* seen-simplified-invoice-no-trn-task.md: the number is optional. */}
              <p className="text-sm text-content-muted font-medium px-1">{t('settings_page.tax.trn_optional_hint', 'اختياري. بدونه تطلع الفاتورة والرقم الضريبي فاضي')}</p>
              </div>
              <IconInput
                type="text"
                label={t('settings_page.tax.legal_name', 'اسم المكلف القانوني')}
                {...register('taxSettings.legalName')}
                placeholder={t('settings_page.tax.legal_name_placeholder', 'الاسم المسجل في الشهادة الضريبية')}
                error={errors.taxSettings?.legalName?.message}
              />
              <div className="space-y-1.5 main-640:col-span-2">
                 <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
                    <label htmlFor="settings-tax-vat-rate" className="text-sm font-black text-content-muted">{t('settings_page.tax.vat_rate', 'نسبة الضريبة القياسية')}</label>
                    <span className="text-sm font-black text-brand bg-brand/10 px-2 py-0.5 rounded-full shrink-0">{t('settings_page.tax.saudi_vat_note', 'المملكة العربية السعودية: 15%')}</span>
                 </div>
                {/* A NumberField (seen-order-speed-number-fields-task.md, phase 3): ١٥ is 15, and no wheel or arrows. */}
                <Controller control={control} name="taxSettings.vatRate" render={({ field }) => (
                  <IconInput id="settings-tax-vat-rate" ref={field.ref} name={field.name} onBlur={field.onBlur}
                    number={{ kind: 'percent', value: field.value as number | null, max: 100, onValueChange: (n) => field.onChange(n ?? 0) }}
                    endIcon={<span className="font-black text-content-muted">%</span>}
                    error={errors.taxSettings?.vatRate?.message}
                  />
                )} />
                <p className="text-sm text-content-muted font-bold px-1">{t('settings_page.tax.vat_rate_hint')}</p>
              </div>
    
              <div className="space-y-3 main-640:col-span-2 border-t border-border/50 pt-4">
                <label className="text-sm font-black text-content-muted px-1">{t('settings_page.tax.calculation_method', 'طريقة احتساب ضريبة الأصناف المخصصة')}</label>
                <div className="grid grid-cols-1 main-640:grid-cols-3 gap-3">
                  {[
                    { id: 'inclusive', label: t('settings_page.tax.inclusive', 'شامل الضريبة'), desc: t('settings_page.tax.inclusive_desc', 'سعر الصنف شامل لضريبة القيمة المضافة') },
                    { id: 'exclusive', label: t('settings_page.tax.exclusive', 'غير شامل الضريبة'), desc: t('settings_page.tax.exclusive_desc', 'يتم احتساب الضريبة بشكل إضافي فوق سعر الصنف') },
                    { id: 'exempt', label: t('settings_page.tax.exempt', 'معفي من الضريبة'), desc: t('settings_page.tax.exempt_desc', 'لا يتم احتساب أي ضريبة على الأصناف المخصصة') }
                  ].map((option) => (
                    <div
                      key={option.id}
                      onClick={() => setValue('taxSettings.tailoringTaxType', option.id as any)}
                      className={cn(
                        "flex flex-col p-3.5 rounded-xl border-2 cursor-pointer transition-all gap-1",
                        isRtl ? "text-right" : "text-left",
                        tailoringTaxType === option.id
                          ? "border-brand bg-brand/5 shadow-md shadow-brand/5"
                          : "border-border hover:border-brand/20 bg-surface"
                      )}
                    >
                      <span className="text-sm font-black text-content">{option.label}</span>
                      <span className="text-sm text-content-muted font-medium">{option.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
    
        {/* Overall Form Errors */}
        {Object.keys(errors).length > 0 && (
          <div className="p-3.5 bg-[var(--seen-danger-bg)] border border-danger/10 rounded-xl flex items-center gap-3 text-danger">
            <AlertCircle size={18} className="shrink-0" />
            <div className="text-sm font-bold">
              {t('settings_page.tax.form_errors', 'يوجد أخطاء في البيانات المدخلة. يرجى التأكد من ملء جميع الحقول المطلوبة (بما في ذلك الاسم والعنوان في تبويب الملف الشخصي).')}
            </div>
          </div>
        )}
      </div>
    
      <div className="pt-5 border-t border-border flex flex-col main-640:flex-row justify-end items-stretch main-640:items-center gap-3 w-full">
        {saveSuccess && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex items-center gap-2 px-3.5 py-2 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-xl text-sm font-bold"
          >
            <CheckCircle2 size={16} />
            <span>{t('settings_page.tax.save_success', 'تم حفظ البيانات الضريبية بنجاح')}</span>
          </motion.div>
        )}
         <p className={cn("text-sm text-warning font-bold max-w-xs leading-tight hidden main-720:block", isRtl ? "text-right" : "text-left")}>
            {t('settings_page.tax.saudi_trn_warning', 'تأكد من صحة الرقم الضريبي؛ أي خطأ قد يؤدي إلى رفض الفاتورة من قبل منصة فاتورة.')}
         </p>
        {canEdit && (
          <button 
            type="submit"
            disabled={isSubmitting}
            className={cn(
              "px-6 main-640:px-8 py-3 rounded-xl font-black transition-all shadow-lg disabled:opacity-50 hover:scale-102 active:scale-98 flex items-center justify-center gap-2 text-white cursor-pointer text-sm",
              saveSuccess ? "bg-success shadow-success/20" : "bg-brand hover:bg-brand/90 shadow-brand/20"
            )}
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : saveSuccess ? (
              <CheckCircle2 size={18} />
            ) : null}
            <span>{isSubmitting ? t('settings_page.tax.syncing', 'جاري المزامنة...') : saveSuccess ? t('settings_page.tax.save_success', 'تم الحفظ بنجاح') : t('settings_page.tax.save_tax', 'حفظ بيانات التكليف')}</span>
          </button>
        )}
      </div>
    </form>
  );
}
