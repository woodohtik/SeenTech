/**
 * «إضافة عميل جديد» and «تعديل بيانات العميل» (/customers/new,
 * /customers/:id/edit) -- seen-customer-page-no-scroll-task.md, phase 2: the
 * window's height, and nothing on it scrolls, not the page, not a box in it.
 * The frame of the order's fitted pages:
 *
 *  - The top line: the way back, the title (the name under it on a phone),
 *    the notes (a window, with «بيانات تجريبية»; a dot when there are some),
 *    the measurements link while editing, the views' switch and the voice icon.
 *  - A strip: the name, the mobile and «بيانات المنشأة» (a window: the
 *    organisation's name and VAT number; the button shows the name once set).
 *  - The measurements and the preferences side by side (MeasureWorkspace): the
 *    shop's three views and their switch, the preferences chosen on the thobe
 *    (around it in «رسومي»). Their box folds to a 56px strip, kept per employee.
 *  - The save bar: the fabric estimate or what is missing, «إلغاء» and «حفظ».
 *  - Under 900px, tabs: «البيانات», «المقاسات», «التفضيلات».
 *  - An activity without measurements (or who may not see them): one box in
 *    their place with the activity's fields and the notes.
 *
 * Every field, check and message is as before; only where they are changed.
 * Was a page of cards (seen-customer-page-style-prefs-home-tab-task.md).
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, History, Mic } from 'lucide-react';
import { CustomerOrgFields } from './CustomerOrgFields';
import { CustomerPriceLevelFields } from './CustomerPriceLevelFields';
import { CustomerNotesFields, CustomerOrgWindow, CustomerSideStrip, CustomerStrip, CustomerTopIcons, useSideFolded } from './CustomerPageParts';
import { useCustomerForm } from './useCustomerForm';
import { useMeasurementsLink } from './useMeasurementsLink';
import { MeasureTabs, MeasureWorkspace, useMeasureViews, type MeasureTab } from '../measurements/compact/MeasureWorkspace';
import { MeasureGuardProvider } from '../measurements/guard/MeasureGuard';
import { useMeasureGuard } from '../measurements/guard/useMeasureGuard';
import { useStyleParts, type FigureStyleZones } from '../measurements/ThobeStyleZones';
import StylePartDialog from '../measurements/StylePartDialog';
import { useStylePart } from '../measurements/useStylePart';
import { RetiredMeasurements, retiredWithValue } from '../measurements/RetiredMeasurements';
import { useRequiredMeasurements } from '../measurements/useRequiredMeasurements';
import VisualMeasurements from '../VisualMeasurements';
import VoiceMeasurementWizard from '../VoiceMeasurementWizard';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, OrderFitHeader } from '../orders/OrderPageHeader';
import { OrderWindow } from '../orders/form/OrderWindow';
import { countStylePrefs, stylePrefsOf, withoutStylePrefs } from '../../utils/customerStylePrefs';
import { canSeeMeasurements } from '../../utils/measurementPrivacy';
import { estimateFabricMeters, fabricInputFromMeasurements } from '../../utils/fabricEstimate';
import { missingRequired } from '../../constants/measurementTemplate';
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

type CustomerWindow = 'org' | 'notes' | 'all' | 'retired' | 'voice' | null;
const SMALL = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand';

export default function CustomerForm({ tenantId, customer, onBack }: { tenantId: string; customer: Customer | null; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const { capabilities: verticalCapabilities, vertical, isLegacyVertical } = useVerticalConfig();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const set = verticalCapabilities.body_measurements;
  // A women's shop: the measurements only with «عرض مقاسات العملاء» (seen-open-verticals-task.md, question 6).
  const hasBodyMeasurements = measurementSetFor(set).length > 0 && canSeeMeasurements(set, hasPermission);
  const dress = set === 'womens';
  const measurementUnit = useMeasurementUnit(tenantId);
  const fabricEstimateSettings = useFabricEstimateSettings(tenantId);
  // Unsupported browsers render VoiceMicButton as null: no blank icon box.
  const voiceSupported = isSpeechRecognitionSupported();
  const { send: sendMeasurementsLink, revoke: revokeMeasurementsLink } = useMeasurementsLink();
  const { form, onSubmit, onInvalidSubmit } = useCustomerForm({ tenantId, customer, onSaved: onBack });
  const { handleSubmit, setValue, getValues, watch, formState: { errors, isSubmitting } } = form;
  const watched = watch('measurements') as Record<string, unknown> | undefined;
  const watchMeasurements = useMemo(() => watched || {}, [watched]);
  const requiredMeasurements = useRequiredMeasurements(hasBodyMeasurements ? set : null);
  const setMeasurements = (next: Measurements) => Object.entries(next).forEach(([key, value]) => setValue(`measurements.${key}` as any, value));
  const formRef = useRef<HTMLFormElement>(null);
  // seen-measure-guard-task.md: unusual measurements are asked about once, at the save, after the required ones.
  const measureGuard = useMeasureGuard({ set, values: watchMeasurements as Measurements, saved: customer?.measurements || {},
    unit: measurementUnit, onChange: setMeasurements as (v: never) => void, onConfirm: () => formRef.current?.requestSubmit() });
  const [window_, setWindow] = useState<CustomerWindow>(null);

  // The tailoring preferences: men's tailoring only, as on the order's lines.
  const showPrefs = isLegacyVertical;
  const savedPrefs = customer ? stylePrefsOf(customer.measurements as Record<string, unknown>) : null;
  const styleState = useStyleParts(watchMeasurements, { saved: savedPrefs });
  const stylePart = useStylePart();
  const panelId = useId();
  const styleDialogId = `${panelId}-style-part`;
  // A choice taken back is no value ('' would fail the three groups that take only their own values).
  const setStyle = (field: string, value: string) => setValue(`measurements.${field}` as any, (value || undefined) as any, { shouldDirty: true });
  const zones: FigureStyleZones | undefined = showPrefs && hasBodyMeasurements && styleState.parts.length > 0 ? {
    ...styleState, values: watchMeasurements, active: stylePart.active, panelId: styleDialogId, onPick: stylePart.open, markRef: stylePart.markRef, onChoose: setStyle,
  } : undefined;
  const clearStyles = () => {
    const cleared = withoutStylePrefs(getValues('measurements') as Record<string, unknown>);
    Object.entries(cleared).forEach(([key, value]) => setValue(`measurements.${key}` as any, value as any, { shouldDirty: true }));
  };

  const { template, wide, low, view, switchOnTop, viewSwitch } = useMeasureViews({ dress, showMeasurements: hasBodyMeasurements });
  const around = wide && view === 'figure' && !!zones;
  const activity = vertical === 'specialty_clothing' || vertical === 'fabric_store';

  // Under 900px, the page's parts as tabs.
  const tabs: MeasureTab[] = hasBodyMeasurements
    ? ['data', 'measures', ...(zones ? ['figure' as const] : [])]
    : activity ? ['data', 'details'] : [];
  const [tab, setTab] = useState<MeasureTab>('data');
  const tabsLine = !wide && tabs.length > 1;
  const tabName: Record<MeasureTab, string> = {
    data: t('customers.fit.tab_data'), measures: t('orders.fit.tab_measures'), figure: t('orders.fit.tab_prefs'),
    extras: '', details: t('customers.fit.tab_details'),
  };
  const shows = (name: MeasureTab) => wide || !tabsLine || tab === name;

  // The preferences' box folded to its strip; the focus goes to the button that undoes it.
  const [sideFolded, setSideFolded] = useSideFolded(currentStaff?.id);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    formRef.current?.querySelector<HTMLButtonElement>(sideFolded ? '[data-side-strip]' : '[data-side-fold]')?.focus();
  }, [sideFolded]);
  const foldSide = (next: boolean) => { moved.current = true; setSideFolded(next); };

  // A required measurement left empty: its field is marked, and the first one is gone to (as on a piece's page).
  const [marked, setMarked] = useState(false);
  const missing = useMemo(() => (marked ? new Set(missingRequired(template, watchMeasurements).map((f) => f.key)) : undefined), [marked, template, watchMeasurements]);
  const [goTo, setGoTo] = useState<string | null>(null);
  useEffect(() => {
    if (!goTo) return;
    const selector = goTo;
    setGoTo(null);
    // After the tab or the window is shown.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
  }, [goTo]);

  const submit = handleSubmit((data) => {
    // The shop's required measurements stop the save, by name (seen-measurement-templates-task.md).
    if (!requiredMeasurements.ok(data.measurements)) {
      setMarked(true); setTab('measures');
      setGoTo('[data-measure-fields] input[aria-invalid="true"]:not([aria-describedby^="guard-why-"])');
      return undefined;
    }
    if (hasBodyMeasurements && measureGuard.ask()) { setTab('measures'); return undefined; }
    return onSubmit(data);
  }, (formErrors: Record<string, unknown>) => {
    // A field in a window that is wrong: the window opens on it; the name or the mobile: «البيانات».
    if (formErrors.name || formErrors.phone) {
      setTab('data');
      setGoTo(formErrors.name ? '#customer-name' : '#customer-phone');
    } else if (formErrors.companyName || formErrors.trn) {
      setWindow('org');
      setGoTo(formErrors.companyName ? '#customer-company-name' : '#customer-trn');
    }
    onInvalidSubmit(formErrors);
  });

  // The page holds an update off while it is open (update-delivery task 3.1).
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

  const name = String(watch('name') ?? '').trim();
  const hasNotes = !!String(watch('notes') ?? '').trim();
  const retired = hasBodyMeasurements ? retiredWithValue(template, watchMeasurements as Measurements).length : 0;
  const meters = hasBodyMeasurements && !dress ? estimateFabricMeters(fabricInputFromMeasurements(watchMeasurements as Measurements), fabricEstimateSettings) : undefined;
  const voice = hasBodyMeasurements && !dress && voiceSupported;
  const voiceButton = voice && (
    <button type="button" onClick={() => setWindow('voice')} aria-label={t('measurements.voice_fill_button')} title={t('measurements.voice_fill_button')} data-measure-voice=""
      className="grid size-12 shrink-0 place-items-center rounded-xl border border-brand/30 bg-brand/5 text-brand hover:bg-brand/10">
      <Mic size={20} aria-hidden="true" />
    </button>
  );
  const link = customer?.id ? {
    onSend: customer.measurementsToken ? () => sendMeasurementsLink({ ...customer, phone: watch('phone'), name: watch('name') }) : undefined,
    onRevoke: () => revokeMeasurementsLink(customer.id),
  } : undefined;
  const activityFields = vertical === 'specialty_clothing' ? (
    <CustomerOrgFields addressesInWindow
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
  ) : vertical === 'fabric_store' ? (
    <CustomerPriceLevelFields
      priceLevel={(watch('priceLevel' as any) as 'retail' | 'wholesale') || 'retail'}
      creditLimit={watch('creditLimit' as any) as number | ''}
      onChange={(next) => {
        if (next.priceLevel !== undefined) setValue('priceLevel' as any, next.priceLevel as any, { shouldDirty: true });
        if (next.creditLimit !== undefined) setValue('creditLimit' as any, next.creditLimit as any, { shouldDirty: true });
      }}
    />
  ) : null;
  // Without measurements the notes are on the page; with them, in their window.
  const notesOnPage = !hasBodyMeasurements;

  return (
    <MeasureGuardProvider guard={measureGuard}>
    <form ref={formRef} data-customer-form onSubmit={submit} dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      className={cn('flex min-h-0 w-full min-w-0 flex-1 flex-col text-start', FIT_GAP)}>
      <OrderFitHeader title={customer ? t('customers.edit_customer') : t('pos.add_new_customer')} sub={wide ? undefined : name || undefined} stack
        backLabel={t('orders.back_to_customers')} onBack={onBack}>
        {retired > 0 && (
          <button type="button" onClick={() => setWindow('retired')} aria-haspopup="dialog" data-measure-retired=""
            className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
            <History size={18} aria-hidden="true" />
            <span className="max-[1199px]:hidden">{t('orders.fit.retired', { count: retired })}</span>
            <span className="min-[1200px]:hidden" aria-hidden="true">{retired}</span>
          </button>
        )}
        <CustomerTopIcons hasNotes={hasNotes} onNotes={notesOnPage ? undefined : () => setWindow('notes')} link={link} />
        {switchOnTop && viewSwitch}
        {(wide || (low && !tabsLine)) && voiceButton}
      </OrderFitHeader>

      {tabsLine && (
        <MeasureTabs tabs={tabs.map((key) => ({ key, name: tabName[key] }))} tab={tab} onTab={setTab} label={t('orders.fit.measure_tabs_label')}
          end={tab === 'measures' && !low ? voiceButton : undefined} />
      )}
      {!switchOnTop && viewSwitch && tab === 'measures' && (
        <div data-measure-switch-line="" className="flex shrink-0 items-center gap-2">{viewSwitch}</div>
      )}

      {shows('data') && <CustomerStrip form={form} wide={wide} voice={voiceSupported} onOrg={() => setWindow('org')} />}

      {hasBodyMeasurements ? (
        <MeasureWorkspace wide={wide} tab={tab} zones={zones} onAll={() => setWindow('all')} panel={!!zones}
          measures={{ dress, template, view, values: watchMeasurements as Measurements, onChange: setMeasurements, measurementUnit, invalid: missing }}
          around={around ? {} : undefined}
          prefsTitle={t('customers.fit.prefs_title', { count: countStylePrefs(watchMeasurements) })}
          prefsActions={<button type="button" onClick={clearStyles} data-prefs-clear="" className={SMALL}>{t('customers.fit.clear')}</button>}
          sideFold={{
            folded: sideFolded, onFold: foldSide, panelId,
            strip: <CustomerSideStrip count={countStylePrefs(watchMeasurements)} hasNotes={hasNotes} onOpen={() => foldSide(false)} sidePanelId={panelId} />,
          }} />
      ) : (activityFields || notesOnPage) && (
        <div className={cn('grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]', FIT_GAP, wide && activityFields && 'grid-cols-[minmax(0,1fr)_minmax(0,22rem)]')}>
          {activityFields && shows('details') && (
            <section aria-label={t('customers.fit.tab_details')} data-customer-details="" className={cn(ORDER_FIT_CARD, 'min-h-0 min-w-0 overflow-hidden p-3')}>{activityFields}</section>
          )}
          {shows('data') && (
            <section aria-label={t('customers.fit.notes_title')} data-customer-notes-box="" className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col gap-2 overflow-hidden p-3')}>
              <CustomerNotesFields form={form} voice={voiceSupported} compact />
            </section>
          )}
        </div>
      )}

      <div data-customer-actions="" className={ORDER_FIT_BAR}>
        <p role="status" data-measure-fabric="" className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-content-muted">
          {Object.keys(errors).length > 0 ? (
            <span className="inline-flex items-center gap-1 text-danger"><AlertCircle size={14} aria-hidden="true" />{t('customers.name_phone_required')}</span>
          ) : (
            <>
              <span className="max-[399px]:hidden">{meters === undefined ? '' : meters === null ? t('orders.fit.fabric_est_none') : t('orders.fit.fabric_est', { meters: meters.toFixed(2) })}</span>
              <span className="min-[400px]:hidden">{meters == null ? '' : t('orders.fit.fabric_short', { meters: meters.toFixed(2) })}</span>
            </>
          )}
        </p>
        <button type="button" onClick={onBack} className="min-h-12 shrink-0 rounded-xl px-4 text-base font-bold text-content-muted hover:bg-surface-muted hover:text-content main-640:px-6">
          {t('common.cancel')}
        </button>
        <button type="submit" disabled={isSubmitting}
          className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-brand px-8 text-base font-bold text-white shadow-lg shadow-brand/20 hover:bg-brand/90 disabled:opacity-50 main-640:px-12">
          {isSubmitting ? t('common.saving') : t('common.save')}
        </button>
      </div>

      <CustomerOrgWindow form={form} open={window_ === 'org'} onClose={() => setWindow(null)} />
      {!notesOnPage && (
        <OrderWindow open={window_ === 'notes'} onClose={() => setWindow(null)} title={t('customers.fit.notes_title')} keepMounted name="notes">
          {/* An activity that has measurements and its own fields too: those are here with the notes. */}
          {activityFields}
          <CustomerNotesFields form={form} voice={voiceSupported} />
        </OrderWindow>
      )}
      {zones && (
        <OrderWindow open={window_ === 'all'} onClose={() => setWindow(null)} title={t('customers.style_prefs.title')} name="all-prefs" wide>
          <div className="flex justify-end">
            <button type="button" onClick={clearStyles} className={SMALL}>{t('customers.style_prefs.clear')}</button>
          </div>
          <VisualMeasurements values={watchMeasurements} saved={savedPrefs} onChange={setStyle} clearable />
        </OrderWindow>
      )}
      {zones && stylePart.active && (
        <StylePartDialog id={styleDialogId} part={stylePart.active} values={watchMeasurements} saved={savedPrefs} onChange={setStyle} onClose={stylePart.close} />
      )}
      {window_ === 'voice' && (
        <VoiceMeasurementWizard values={watchMeasurements as Measurements} onChange={setMeasurements} onClose={() => setWindow(null)} measurementUnit={measurementUnit} includeAdvanced />
      )}
      {hasBodyMeasurements && (
        <OrderWindow open={window_ === 'retired'} onClose={() => setWindow(null)} title={t('measurements.retired_title')} name="retired">
          <RetiredMeasurements template={template} values={watchMeasurements as Measurements} measurementUnit={measurementUnit} />
        </OrderWindow>
      )}
    </form>
    </MeasureGuardProvider>
  );
}
