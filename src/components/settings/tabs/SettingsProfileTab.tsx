import { StarterKitSetting } from '../StarterKitSetting';
import { SizeSettingsSetting } from '../SizeSettingsSetting';
import { CurtainHemsSetting } from '../CurtainHemsSetting';
import { GarmentFabricDefaultsSetting } from '../GarmentFabricDefaultsSetting';
import { PosLengthStepSetting } from '../PosLengthStepSetting';
import { PosModuleSetting } from '../PosModuleSetting';
import ShopNationalAddressCard from '../ShopNationalAddressCard';
import { useVerticalConfig } from '../../../hooks/useVerticalConfig';
import { isPosOn } from '../../sales/salesSections';
import { FormGrid } from '../../ui/FormGrid';
import { Store, MapPin, Phone, CheckCircle2, Upload, X as CloseIcon, FileText, HelpCircle, Mail, Hash } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../../lib/utils';
import { IconInput } from '../../ui/IconInput';
import { NumberFieldControl } from '../../ui/NumberFieldControl';
import { type Control, type FieldErrors, type UseFormHandleSubmit, type UseFormRegister, type UseFormSetValue } from 'react-hook-form';
import type { TFunction } from 'i18next';
import type { VerticalCapabilities } from '../../../types/expansion';
import type { SettingsFormValues } from './settingsForm';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Settings.tsx. */
interface SettingsProfileTabProps {
  handleSubmit: UseFormHandleSubmit<SettingsFormValues, { name: string; address: string; commercialRegister: string; inventoryStrategy: "decentralized" | "centralized"; phone?: string | undefined; city?: string | undefined; postalCode?: string | undefined; logoUrl?: string | undefined; currencySymbol?: string | undefined; measurementUnit?: "inch" | "cm" | undefined; fabricEstimate?: { wasteCm: number; defaultWidthCm: number; narrowWidthCm: number; } | undefined; taxSettings?: { enabled: boolean; vatRate: number; tailoringTaxType: "exclusive" | "inclusive" | "exempt"; trn?: string | undefined; legalName?: string | undefined; } | undefined; notificationSettings?: { lowStock: boolean; newOrder: boolean; dailyClose: boolean; tomorrowDelivery: boolean; } | undefined; }>;
  onSave: (data: any) => Promise<void>;
  logoPreview: string | null;
  handleLogoChange: (e: React.ChangeEvent<HTMLInputElement, Element>) => void;
  setLogoPreview: React.Dispatch<React.SetStateAction<string | null>>;
  setValue: UseFormSetValue<SettingsFormValues>;
  t: TFunction<"translation", undefined>;
  isRtl: boolean;
  register: UseFormRegister<SettingsFormValues>;
  control: Control<SettingsFormValues>;
  errors: FieldErrors<SettingsFormValues>;
  userEmail: string;
  setIsLocationPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hasBodyMeasurements: boolean;
  verticalCapabilities: VerticalCapabilities;
  tenantId: string;
  verticalKey: string;
  estimatesFabric: boolean;
  saveSuccess: boolean;
  canEdit: boolean;
  isSubmitting: boolean;
}

export default function SettingsProfileTab({ handleSubmit, onSave, logoPreview, handleLogoChange, setLogoPreview, setValue, t, isRtl, register, control, errors, userEmail, setIsLocationPickerOpen, hasBodyMeasurements, verticalCapabilities, tenantId, verticalKey, estimatesFabric, saveSuccess, canEdit, isSubmitting }: SettingsProfileTabProps) {
  const posOn = isPosOn(useVerticalConfig().modules);
  return (
    <div className="space-y-6 w-full">
    <form onSubmit={handleSubmit(onSave)} className="bg-surface p-4 main-640:p-6 main-900:p-8 rounded-2xl main-900:rounded-3xl border border-border shadow-xl shadow-brand/5 space-y-6 main-900:space-y-8 w-full">
      <div className="flex flex-col main-640:flex-row items-center main-640:items-start gap-5 main-900:gap-8 border-b border-border pb-6">
        <div className="relative group shrink-0">
          <div className="w-28 h-28 main-640:w-36 main-640:h-36 bg-surface-muted rounded-2xl main-640:rounded-3xl border-2 border-dashed border-border flex items-center justify-center overflow-hidden transition-all group-hover:border-brand/40 group-hover:bg-brand/5">
            {logoPreview ? (
              <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
            ) : (
              <Store size={40} className="text-content-muted/30" />
            )}
          </div>
          <label className="absolute -bottom-2 -right-2 p-3 bg-brand text-white rounded-xl shadow-xl cursor-pointer hover:bg-brand/90 transition-all hover:scale-110 active:scale-95">
            <Upload size={18} />
            <input type="file" className="hidden" accept="image/*" onChange={handleLogoChange} />
          </label>
          {logoPreview && (
            <button
              type="button"
              onClick={() => { setLogoPreview(null); setValue('logoUrl', ''); }}
              aria-label={t('common.delete')}
              className="absolute -top-2 -right-2 min-w-[40px] min-h-[40px] flex items-center justify-center bg-danger text-white rounded-lg shadow-xl hover:bg-danger/90 transition-all hover:scale-110"
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
        <div className={cn("text-center py-1 space-y-1.5 flex-1", isRtl ? "main-640:text-right" : "main-640:text-left")}>
          <h3 className="text-xl main-640:text-2xl font-black text-content">{t('settings_page.profile.store_identity', 'هوية المتجر')}</h3>
          <p className="text-sm text-content-muted font-medium leading-relaxed max-w-sm">
            {t('settings_page.profile.store_identity_desc', 'قم بتحميل شعار متجرك وتعديل المعلومات الأساسية التي تظهر لعملائك في النظام وعلى الفواتير الضريبية.')}
          </p>
          <div className="flex flex-wrap justify-center main-640:justify-start gap-2 pt-1">
             {/* Was two fixed English tags ("Base64 Support", "Bilingual Print"); the first meant nothing to a shop (ux-ui-audit B5). */}
             <span className="px-2.5 py-0.5 bg-surface rounded-full text-sm font-bold text-brand border border-brand/20">{t('settings_page.profile.bilingual_print')}</span>
          </div>
        </div>
      </div>
      
      {/* The shop profile: one column, two from 640px of the FORM's width (FormGrid). */}
      <FormGrid columns={2}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="settings-profile-store-name" className="text-sm font-black text-content-muted">{t('settings_page.profile.store_name', 'اسم المنشأة التجاري')} <span className="text-danger">*</span></label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          <IconInput id="settings-profile-store-name" 
            type="text" 
            {...register('name')}
            startIcon={Store}
            error={errors.name?.message}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="settings-profile-phone" className="text-sm font-black text-content-muted">{t('settings_page.profile.phone', 'رقم التواصل الموحد')}</label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          {/* A phone number reads left to right (+966... was shown reversed); the phone keypad on mobiles. */}
          <IconInput id="settings-profile-phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            autoComplete="tel"
            {...register('phone')}
            placeholder="05XXXXXXXX / 9200XXXXX"
            startIcon={Phone}
            error={errors.phone?.message}
          />
        </div>
        <div className="main-640:col-span-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 px-1">
            <label htmlFor="settings-profile-email-protected" className="text-sm font-black text-content-muted">{t('settings_page.profile.email_protected', 'البريد الإلكتروني (غير قابل للتعديل)')}</label>
            <span className="text-sm text-content-muted font-black bg-surface-muted rounded px-2 py-0.5 select-none shrink-0" dir={isRtl ? "rtl" : "ltr"}>{t('settings_page.profile.official_protected', 'رسمي ومحمي')}</span>
          </div>
          <IconInput id="settings-profile-email-protected"
            type="email"
            value={userEmail || ''}
            readOnly
            disabled
            startIcon={Mail}
            placeholder={t('settings_page.profile.no_email', 'لا يوجد بريد إلكتروني')}
          />
        </div>
        <div className="main-640:col-span-2 space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="settings-profile-address" className="text-sm font-black text-content-muted">{t('settings_page.profile.address', 'العنوان التفصيلي')} <span className="text-danger">*</span></label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          <IconInput id="settings-profile-address"
            type="text"
            {...register('address')}
            placeholder={t('settings_page.profile.address_placeholder', 'الحي، الشارع، رقم المبنى')}
            startIcon={MapPin}
            error={errors.address?.message}
          />
          <button
            type="button"
            onClick={() => setIsLocationPickerOpen(true)}
            className="text-sm font-bold text-brand hover:text-brand/80 transition-colors flex items-center gap-1.5 px-1 min-h-11 -my-3"
          >
            <MapPin size={13} />
            {t('settings_page.profile.pick_on_map', 'تحديد على الخريطة')}
          </button>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="settings-profile-city" className="text-sm font-black text-content-muted">{t('settings_page.profile.city', 'المدينة')}</label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          <IconInput id="settings-profile-city"
            type="text"
            {...register('city')}
            startIcon={MapPin}
            error={errors.city?.message}
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="settings-profile-postal-code" className="text-sm font-black text-content-muted">{t('settings_page.profile.postal_code', 'الرمز البريدي')}</label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          <IconInput id="settings-profile-postal-code"
            type="text"
            {...register('postalCode')}
            startIcon={Hash}
            error={errors.postalCode?.message}
            dir="ltr"
          />
        </div>
        <div className="main-640:col-span-2 space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label htmlFor="settings-profile-commercial-register" className="text-sm font-black text-content-muted">{t('settings_page.profile.commercial_register', 'رقم السجل التجاري (CR)')} <span className="text-danger">*</span></label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          <IconInput id="settings-profile-commercial-register"
            type="text"
            {...register('commercialRegister')}
            startIcon={FileText}
            error={errors.commercialRegister?.message}
            placeholder="1234567890"
            maxLength={10}
            dir="ltr"
          />
        </div>
        {/* Only for an activity that takes body measurements (Phase 6). */}
        {hasBodyMeasurements && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label className="text-sm font-black text-content-muted">{t('settings_page.profile.measurement_unit', 'وحدة القياس الافتراضية للمقاسات')}</label>
            <HelpCircle size={14} className="text-content-muted/80 cursor-help" />
          </div>
          <select
            {...register('measurementUnit')}
            className="w-full h-11 px-3 rounded-xl border border-border bg-surface text-sm font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30"
          >
            <option value="cm">{t('measurements.unit_cm', 'سم')}</option>
            <option value="inch">{t('measurements.unit_inch', 'إنش')}</option>
          </select>
        </div>
        )}
      </FormGrid>
    
      {/* The fabric estimate is the thobe formula: only for an activity that uses it (Phase 6). */}
      {/* A shop that sells by length sets its POS ± step (seen-open-verticals-task.md, wave 1). */}
      {/* A setting of the selling screen hides with it (seen-remove-pos-mens-tailoring-task.md, phase 5 item 7). */}
      {verticalCapabilities.sells_by_length && posOn && (
        <div className="pt-5 border-t border-border">
          <PosLengthStepSetting tenantId={tenantId} />
        </div>
      )}

      {/* «بيع المنتجات الجاهزة (نقطة البيع)»: the owner's option (phase 5 item 1). It draws nothing for anyone else. */}
      <div className="pt-5 border-t border-border empty:hidden">
        <PosModuleSetting tenantId={tenantId} />
      </div>
    
      {/* The vertical's starter kit (seen-open-verticals-task.md, phase 5). */}
      {verticalKey && verticalKey !== 'mens_tailoring' && (
        <div className="pt-5 border-t border-border">
          <StarterKitSetting vertical={verticalKey} />
        </div>
      )}
    
      {/* The shop's sizes for the size matrix (seen-open-verticals-task.md, wave 3). */}
      {verticalKey === 'specialty_clothing' && (
        <div className="pt-5 border-t border-border">
          <SizeSettingsSetting tenantId={tenantId} />
        </div>
      )}
    
      {/* The curtain calculator's hems (seen-open-verticals-task.md, wave 2). */}
      {verticalKey === 'furniture' && (
        <div className="pt-5 border-t border-border">
          <CurtainHemsSetting tenantId={tenantId} />
        </div>
      )}
    
      {/* A garment's default fabric, set by the shop (seen-open-verticals-task.md, wave 1). */}
      {!estimatesFabric && (verticalCapabilities.body_measurements || verticalCapabilities.order_dimensions) && (
        <div className="pt-5 border-t border-border">
          <GarmentFabricDefaultsSetting tenantId={tenantId} />
        </div>
      )}
    
      {estimatesFabric && (
      <div className="pt-5 border-t border-border space-y-3">
        <div className="px-1">
          <h4 className="text-sm font-black text-content">{t('settings_page.fabric_estimate.title')}</h4>
          <p className="text-sm text-content-muted font-bold mt-1">{t('settings_page.fabric_estimate.desc')}</p>
        </div>
        <div className="grid grid-cols-1 main-640:grid-cols-3 gap-4">
          {([
            ['wasteCm', 'settings_page.fabric_estimate.waste_cm'],
            ['defaultWidthCm', 'settings_page.fabric_estimate.default_width_cm'],
            ['narrowWidthCm', 'settings_page.fabric_estimate.narrow_width_cm'],
          ] as const).map(([field, labelKey]) => (
            // One row for the labels, one for the inputs (subgrid): a wrapped label no longer drops its input.
            <div key={field} className="grid grid-rows-subgrid row-span-2 gap-y-1.5">
              <label htmlFor={`fabric-estimate-${field}`} className="block px-1 text-sm font-black text-content-muted">
                {t(labelKey)}
              </label>
              <NumberFieldControl
                id={`fabric-estimate-${field}`}
                control={control}
                name={`fabricEstimate.${field}` as const}
                kind="quantity"
                keepZero
                aria-invalid={!!(errors as any).fabricEstimate?.[field]}
                className={cn(
                  "w-full h-12 px-3 rounded-xl border border-border bg-surface text-sm font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30",
                  (errors as any).fabricEstimate?.[field] && "border-danger ring-2 ring-danger/30"
                )}
              />
            </div>
          ))}
        </div>
      </div>
      )}
    
      <div className="pt-5 border-t border-border flex flex-col main-640:flex-row justify-end items-stretch main-640:items-center gap-3 w-full">
        {saveSuccess && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="flex items-center gap-2 px-3.5 py-2 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-xl text-sm font-bold"
          >
            <CheckCircle2 size={16} />
            <span>{t('settings_page.profile.save_success', 'تم حفظ البيانات بنجاح')}</span>
          </motion.div>
        )}
        <p className={cn("text-sm text-content-muted font-bold hidden main-720:block", isRtl ? "text-right" : "text-left")}>{t('settings_page.profile.save_notice', 'يتم حفظ هذه البيانات تلقائياً وتنعكس على جميع فروع المتجر')}</p>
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
            <span>{isSubmitting ? t('settings_page.profile.saving', 'جاري الحفظ...') : saveSuccess ? t('settings_page.profile.save_success', 'تم الحفظ بنجاح') : t('settings_page.profile.save_store', 'حفظ إعدادات المنشأة')}</span>
          </button>
        )}
      </div>
    </form>
    {/* seen-b2b-tax-invoice-official-task.md, phase 1: the national address and the bank, with their own save. */}
    <ShopNationalAddressCard tenantId={tenantId} canEdit={canEdit} />
    </div>
  );
}
