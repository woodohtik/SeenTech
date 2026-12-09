/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 1: «إضافة عميل جديد»
 * and «تعديل بيانات العميل» are a page (/customers/new, /customers/:id/edit),
 * not a window -- the look of «إنشاء طلب جديد»: the page's header with a way
 * back, white cards, the save bar on the screen's bottom. Inside each part,
 * nothing changed (the fields, the messages, the link buttons, the checks).
 *
 *   content under 1024   one column: data, companies, measurements, the
 *                        activity's fields, preferences, notes
 *   1024 and up          data and measurements at the reading start, the
 *                        preferences and the notes beside them (the screen's
 *                        left in Arabic); that panel folds to a 56px strip
 *
 * seen-split-large-files-task.md, wave C: was CustomerFormModal, moved from Customers.tsx.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Ruler, ShoppingBag, UserRound, Zap, AlertCircle } from 'lucide-react';
import { CustomerOrgFields } from './CustomerOrgFields';
import { CustomerPriceLevelFields } from './CustomerPriceLevelFields';
import { CustomerSideStrip, CustomerStylePrefsCard } from './CustomerStylePrefsCard';
import { useCustomerForm } from './useCustomerForm';
import { useMeasurementsLink } from './useMeasurementsLink';
import { MeasurementSelector } from '../measurements/MeasurementSelector';
import { MeasureGuardProvider } from '../measurements/guard/MeasureGuard';
import { useMeasureGuard } from '../measurements/guard/useMeasureGuard';
import { useStyleParts, type FigureStyleZones } from '../measurements/ThobeStyleZones';
import StylePartDialog from '../measurements/StylePartDialog';
import { useStylePart } from '../measurements/useStylePart';
import { useMeasurementTemplate } from '../../hooks/useMeasurementTemplate';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';
import { ORDER_CARD, ORDER_SAVE_BAR } from '../orders/OrderPageHeader';
import { PageHeader } from '../ui/PageHeader';
import { keepAboveBar, scrollToPageTop } from '../ui/keepFocusAboveBar';
import { IconInput } from '../ui/IconInput';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import { formatSaudiPhone } from '../../utils/phoneUtils';
import { countStylePrefs, stylePrefsOf, withoutStylePrefs } from '../../utils/customerStylePrefs';
import { canSeeMeasurements } from '../../utils/measurementPrivacy';
import { measurementSetFor } from '../../constants/measurementFields';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useMeasurementUnit } from '../../hooks/useMeasurementUnit';
import { useFabricEstimateSettings } from '../../hooks/useFabricEstimateSettings';
import { isSpeechRecognitionSupported } from '../../hooks/useSpeechRecognition';
import { usePermissions } from '../../hooks/usePermissions';
import { useDialogOpen } from '../../hooks/useDialogOpen';
import { useStaff } from '../../contexts/StaffContext';
import { useUnsavedWork } from '../../lib/unsavedWork';
import { isRtlLang } from '../../lib/direction';
import { cn } from '../../lib/utils';
import type { Customer, Measurements } from '../../types';

const SECTION_TITLE = 'text-lg font-bold text-content flex items-center gap-2 mb-4';

/** The side panel folded or not, kept per employee on this device (question 7); open the first time. */
function useSideFolded(staffId: string | undefined): [boolean, (folded: boolean) => void] {
  const key = `seen.customerPage.sideFolded.${staffId ?? 'me'}`;
  const [folded, setFolded] = useState(() => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  });
  const set = (next: boolean) => {
    setFolded(next);
    try { localStorage.setItem(key, next ? '1' : '0'); } catch { /* private mode: for this visit only */ }
  };
  return [folded, set];
}

export default function CustomerForm({ tenantId, customer, onBack }: { tenantId: string; customer: Customer | null; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { capabilities: verticalCapabilities, vertical, isLegacyVertical } = useVerticalConfig();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  // A women's shop: the measurements only with «عرض مقاسات العملاء» (seen-open-verticals-task.md, question 6).
  const hasBodyMeasurements = measurementSetFor(verticalCapabilities.body_measurements).length > 0
    && canSeeMeasurements(verticalCapabilities.body_measurements, hasPermission);
  const measurementUnit = useMeasurementUnit(tenantId);
  const fabricEstimateSettings = useFabricEstimateSettings(tenantId);
  // Unsupported browsers render VoiceMicButton as null: no blank icon box.
  const voiceSupported = isSpeechRecognitionSupported();
  const { send: sendMeasurementsLink, revoke: revokeMeasurementsLink } = useMeasurementsLink();
  const { form, onSubmit, onInvalidSubmit } = useCustomerForm({ tenantId, customer, onSaved: onBack });
  const { register, handleSubmit, setValue, getValues, watch, formState: { errors, isSubmitting } } = form;
  const watchMeasurements = watch('measurements') as Record<string, unknown> | undefined;
  const requiredMeasurements = useRequiredMeasurements(hasBodyMeasurements ? verticalCapabilities.body_measurements : null);
  const setMeasurements = (next: Measurements) => Object.entries(next).forEach(([key, value]) => setValue(`measurements.${key}` as any, value));
  // seen-measure-guard-task.md: unusual measurements are asked about once, at the save, after the required ones.
  const measureGuard = useMeasureGuard({ set: verticalCapabilities.body_measurements, values: (watchMeasurements as Measurements) || {}, saved: customer?.measurements || {},
    unit: measurementUnit, onChange: setMeasurements as (v: never) => void, onConfirm: () => formRef.current?.requestSubmit() });

  // The tailoring preferences: men's tailoring only, as on the order's lines.
  const showPrefs = isLegacyVertical;
  const [sideFolded, setSideFolded] = useSideFolded(currentStaff?.id);
  const folded = showPrefs && sideFolded;
  const sidePanelId = useId();
  const strip = useRef<HTMLDivElement>(null);
  const foldButton = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const bar = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => scrollToPageTop(formRef.current), []);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    // The button pressed is gone: the focus goes to the one that undoes it.
    (folded ? strip.current : foldButton.current)?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [folded]);
  const foldSide = (next: boolean) => { moved.current = true; setSideFolded(next); };

  // The page holds an update off while it is open (update-delivery task 3.1), as the window did.
  useUnsavedWork('customer-form', true);
  // Esc goes back without saving -- not the Esc that closed a list, a calendar or a window over the page.
  const dialogOpen = useDialogOpen();
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !dialogOpen) onBack();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, dialogOpen]);

  // A choice taken back is no value ('' would fail the three groups that take only their own values).
  const setStyle = (field: string, value: string) => setValue(`measurements.${field}` as any, (value || undefined) as any, { shouldDirty: true });
  const clearStyles = () => {
    const cleared = withoutStylePrefs(getValues('measurements') as Record<string, unknown>);
    Object.entries(cleared).forEach(([key, value]) => setValue(`measurements.${key}` as any, value as any, { shouldDirty: true }));
  };
  const Back = isRtl ? ArrowRight : ArrowLeft;

  // seen-thobe-tap-style-prefs-task.md, phase 3: the thobe's parts on the
  // measurement drawing, drawn as chosen; pressing one opens its window
  // (so does a chosen one in the side card's summary).
  const savedPrefs = customer ? stylePrefsOf(customer.measurements as Record<string, unknown>) : null;
  const styleState = useStyleParts(watchMeasurements || {}, { saved: savedPrefs });
  const stylePart = useStylePart();
  const styleDialogId = `${sidePanelId}-style-part`;
  const styleZones: FigureStyleZones | undefined = showPrefs ? {
    ...styleState, values: watchMeasurements || {}, active: stylePart.active, panelId: styleDialogId,
    onPick: stylePart.open, markRef: stylePart.markRef,
  } : undefined;
  // A shop that shows the data view only has no drawing: the card brings its own small thobe.
  const { settings: templateSettings } = useMeasurementTemplate('thobe');
  const dataOnly = templateSettings.enabledViews.every((v) => v === 'data');

  return (
    // The shop's required measurements stop the save, by name (seen-measurement-templates-task.md).
    <form
      ref={formRef}
      data-customer-form
      onSubmit={handleSubmit((data) => (requiredMeasurements.ok(data.measurements) && !(hasBodyMeasurements && measureGuard.ask()) ? onSubmit(data) : undefined), onInvalidSubmit)}
      className="w-full min-w-0 text-start [&_*]:scroll-mb-28"
      dir={isRtl ? 'rtl' : 'ltr'}
      // A field reached with Tab is not left under the save bar.
      onFocus={(e) => keepAboveBar(e.target as HTMLElement, bar.current)}
    >
      <PageHeader title={customer ? t('customers.edit_customer') : t('pos.add_new_customer')} subtitle={t('customers.form_subtitle')}>
        <button
          type="button"
          onClick={onBack}
          className="min-h-11 px-4 main-640:px-6 py-2.5 rounded-2xl border border-border bg-surface text-content font-bold flex items-center gap-2 hover:bg-surface-muted transition-all"
        >
          <Back size={18} aria-hidden="true" />
          <span>{t('orders.back_to_customers')}</span>
        </button>
      </PageHeader>

      <div
        data-cols
        className={cn(
          'space-y-6 main-1024:space-y-0 main-1024:grid main-1024:gap-6 main-1024:items-start main-1024:transition-[grid-template-columns] main-1024:duration-200 motion-reduce:transition-none',
          folded ? 'main-1024:grid-cols-[minmax(0,1fr)_56px]' : 'main-1024:grid-cols-[minmax(580px,3fr)_minmax(340px,2fr)]',
        )}
      >
        <div data-layout-column className="space-y-6 min-w-0">
          <section aria-label={t('customers.customer_data')} className={ORDER_CARD}>
            <h3 className={SECTION_TITLE}>
              <UserRound size={20} className="text-brand" aria-hidden="true" />
              {t('customers.customer_data')}
            </h3>
            <div className="grid grid-cols-1 main-720:grid-cols-2 gap-6">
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
                  {...register('phone', { onBlur: (e) => setValue('phone', formatSaudiPhone(e.target.value)) })}
                  dir="ltr" inputMode="tel" // round 5 T1/T3
                  error={errors.phone?.message}
                />
              </div>
            </div>
          </section>

          <section aria-label={t('customers.b2b_data')} className={ORDER_CARD}>
            <h3 className={SECTION_TITLE}>
              <ShoppingBag size={20} className="text-brand" aria-hidden="true" />
              {t('customers.b2b_data')}
            </h3>
            <div className="grid grid-cols-1 main-720:grid-cols-2 gap-6">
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
          </section>

          {/* Measurements: only for an activity that takes them -- thobe for
              men's tailoring, as before (seen-verticals-readiness-task.md Phase 4). */}
          {hasBodyMeasurements && (
            <section aria-label={t('measurements.title')} className={ORDER_CARD}>
              <h3 className={SECTION_TITLE}>
                <Zap size={20} className="text-brand" aria-hidden="true" />
                {t('measurements.title')}
              </h3>
              {customer?.id && (
                <div className="flex flex-wrap items-center gap-2 mb-6">
                  {customer.measurementsToken && (
                    <button
                      type="button"
                      onClick={() => sendMeasurementsLink({ ...customer, phone: watch('phone'), name: watch('name') })}
                      className="px-4 py-2.5 bg-brand/10 text-brand font-bold text-sm rounded-xl hover:bg-brand/20 transition-all flex items-center gap-2 w-fit"
                    >
                      <Ruler size={16} />
                      {t('customers.send_measurements_link')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => revokeMeasurementsLink(customer.id)}
                    className="px-4 py-2 text-content-muted font-bold text-sm rounded-xl hover:bg-surface-muted transition-all w-fit"
                  >
                    {t('customers.revoke_measurements_link')}
                  </button>
                </div>
              )}
              <MeasureGuardProvider guard={measureGuard}>
              <MeasurementSelector set={verticalCapabilities.body_measurements}
                values={(watchMeasurements as Measurements) || {}}
                onChange={setMeasurements}
                measurementUnit={measurementUnit}
                fabricEstimate={{ settings: fabricEstimateSettings }}
                styleZones={styleZones}
              />
              </MeasureGuardProvider>
            </section>
          )}

          {vertical === 'specialty_clothing' && (
            <section className={ORDER_CARD}>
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
            </section>
          )}

          {vertical === 'fabric_store' && (
            <section className={ORDER_CARD}>
              <CustomerPriceLevelFields
                priceLevel={(watch('priceLevel' as any) as 'retail' | 'wholesale') || 'retail'}
                creditLimit={watch('creditLimit' as any) as number | ''}
                onChange={(next) => {
                  if (next.priceLevel !== undefined) setValue('priceLevel' as any, next.priceLevel as any, { shouldDirty: true });
                  if (next.creditLimit !== undefined) setValue('creditLimit' as any, next.creditLimit as any, { shouldDirty: true });
                }}
              />
            </section>
          )}
        </div>

        <div data-layout-column id={sidePanelId} className={cn('space-y-6 min-w-0', folded && 'main-1024:hidden')}>
          {showPrefs && (
            <div ref={foldButton}>
              <CustomerStylePrefsCard
                values={watchMeasurements || {}}
                saved={savedPrefs}
                onChange={setStyle}
                parts={styleState.parts} onPart={stylePart.open} withFigure={dataOnly}
                onClear={clearStyles}
                onFoldSide={() => foldSide(true)}
                sidePanelId={sidePanelId}
              />
            </div>
          )}

          <section aria-label={t('customers.additional_notes')} className={ORDER_CARD}>
            <div className="space-y-2">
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
          </section>

          {/* isTest Flag */}
          <div data-test-tool className="flex items-center gap-3 p-4 bg-warning/5 rounded-2xl border border-warning/10">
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

        {folded && (
          <div ref={strip} className="hidden main-1024:block self-stretch">
            <CustomerSideStrip
              count={countStylePrefs(watchMeasurements)}
              hasNotes={!!String(watch('notes') ?? '').trim()}
              onOpen={() => foldSide(false)}
              sidePanelId={sidePanelId}
            />
          </div>
        )}
      </div>

      <div ref={bar} data-customer-actions className={ORDER_SAVE_BAR}>
        <div>
          {Object.keys(errors).length > 0 && (
            <p className="text-sm text-danger font-bold flex items-center gap-1">
              <AlertCircle size={14} />
              <span>{t('customers.name_phone_required')}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="px-6 py-2.5 main-640:px-8 main-640:py-3.5 text-content-muted font-bold hover:text-content transition-colors text-sm main-640:text-base">{t('common.cancel')}</button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="bg-brand text-white px-8 py-2.5 main-640:px-12 main-640:py-3.5 rounded-xl font-bold hover:bg-brand/90 shadow-lg shadow-brand/20 transition-all hover:scale-102 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed text-sm main-640:text-base"
          >
            {isSubmitting ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </div>
      {showPrefs && stylePart.active && (
        <StylePartDialog id={styleDialogId} part={stylePart.active} values={watchMeasurements || {}} saved={savedPrefs}
          onChange={setStyle} onClose={stylePart.close} />
      )}
    </form>
  );
}
