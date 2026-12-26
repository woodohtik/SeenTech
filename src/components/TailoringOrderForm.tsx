import { useSizeSettings } from './orders/SizeMatrixField';
import { useCurtainHems } from './orders/CurtainCalculator';
import { AddServiceButton, ServiceLineRow, serviceLine, useShopServices } from './orders/OrderServiceLines';
import { useGarmentFabricDefaults } from '../hooks/useGarmentFabricDefaults';
import { defaultPerPieceMeters, lineTypeOf } from '../utils/garmentFields';
import { OccasionFields } from './orders/OccasionFields';
import { canSeeMeasurements } from '../utils/measurementPrivacy';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useUnsavedWork } from '../lib/unsavedWork';
import { useTranslation } from 'react-i18next';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2, Plus, ShoppingBag } from 'lucide-react';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, OrderPageHeader, orderTabWithError, type OrderTab } from './orders/OrderPageHeader';
import { useMediaQuery } from '../lib/useMediaQuery';
import { supabase } from '../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../lib/appErrors';
import { cn } from '../lib/utils';
import { isRtlLang } from '../lib/direction';
import { orderSchema } from '../lib/validations';
import { useToast } from '../contexts/ToastContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useAuth } from '../contexts/AuthContext';
import { useStaff } from '../contexts/StaffContext';
import { usePermissions } from '../hooks/usePermissions';
import { useMeasurementUnit } from '../hooks/useMeasurementUnit';
import { useFabricEstimateSettings } from '../hooks/useFabricEstimateSettings';
import { useVerticalConfig } from '../hooks/useVerticalConfig';
import { isSpeechRecognitionSupported } from '../hooks/useSpeechRecognition';
import { legacyOrderStatusFor } from '../services/verticalService';
import { lengthCategoryKeyList } from '../utils/itemUnits'; import { scrollIntoOwnBox } from '../utils/scrollIntoOwnBox';
import { useVerticalTerms } from '../hooks/useVerticalTerms';
import { createTailoringOrder, markOrderSave } from '../services/tailoringOrderService';
import { useCartOffers } from '../hooks/useCartOffers'; import { orderOfferLines } from '../lib/offers/offersCart';
import { formatItemStock, type ContentUnit } from '../utils/fabricUomConverter';
import { measurementSetFor } from '../constants/measurementFields';
import { estimateFabricMeters, fabricInputFromMeasurements } from '../utils/fabricEstimate';
import { computeLineFabric, computeTailoringTotals, resolveTailoringTax, type TailoringTax } from '../utils/tailoringOrder';
import { PriceDisplay } from './PriceDisplay';
import { deleteOrderImage } from '../lib/orderImages';
import { useCustomerStylePrefill, rememberCustomerStylePrefs } from './orders/useCustomerStylePrefill';
import { applyStylePrefs } from '../utils/customerStylePrefs';
import { DatePicker, todayYmd } from './ui/DatePicker';
import { stripLabelClass } from './orders/form/formClasses';
import { PieceOwnFields, pieceOwn } from './orders/form/PieceOwnFields';
import { OrderPieceCard, OrderServiceCard } from './orders/form/OrderPieceCard';
import { OrderPieceTabs } from './orders/form/OrderPieceTabs';
import { usePieceUndo } from './orders/form/usePieceUndo';
import { useUploadsBusy } from './orders/form/useUploadsBusy';
import { OrderMeasureArea } from './orders/form/OrderMeasureArea';
import { OrderInlineNote, OrderInlinePage, TopLineField } from './orders/form/OrderInlinePage';
import { useOrderMeasurements } from './orders/form/useOrderMeasurements';
import { OrderCustomerField, type FieldCustomer } from './orders/form/OrderCustomerField';
import { useOrderCustomer } from './orders/form/useOrderCustomer';
import { forgetPickList } from './orders/customerPickList';
import { readTenantRow } from '../lib/tenantRow';
import { OrderPieceRow } from './orders/form/OrderPieceRow';
import { OrderMoneyCard } from './orders/form/OrderMoneyCard';
import { sentPaymentMethod } from '../utils/paymentStatus';
import { depositParts } from '../utils/splitPayment';
import { skippedDeposit } from './orders/form/recordSkippedDeposit';
import { useMissingFieldsNotice } from './orders/form/useMissingFieldsNotice';
import OrderSavedSummary, { type SavedOrder } from './orders/form/OrderSavedSummary';
import { depositAfterGate, useShiftGate } from './shift/useShiftGate';
import { OrderMoreMenu, OrderOccasionButton, addSpoken } from './orders/form/OrderExtras';
import { OrderNotesPanel } from './orders/form/OrderNotesPanel';
import { OrderWindow } from './orders/form/OrderWindow';
import { OrderTailorField, OrderTailorWindow } from './orders/form/OrderTailorField';
import { useRequiredMeasurements } from './measurements/useRequiredMeasurements';
import { useFirstOrderGuideForm } from './guide/useFirstOrderGuideForm';

/**
 * The one form for a new tailoring order. Orders, the customer buttons and POS
 * all open this same component, and it saves through createTailoringOrder.
 */
export interface TailoringOrderFormProps {
  onClose: () => void;
  tenantId: string;
  /** Preselects the customer (the customer buttons, POS's current customer). */
  initialCustomerId?: string;
  /** The lines to start from («كرر الطلب», seen-open-verticals-task.md, wave 3). */
  initialLines?: Record<string, any>[];
  /** Rendered at the top of the form body (the Orders page passes its stage stepper). */
  topSlot?: React.ReactNode;
  /**
   * After a successful save, stay open on the order's receipt instead of
   * closing. POS uses it: the order no longer passes through the cart.
   */
  showReceipt?: boolean;
  onCreated?: (order: Record<string, any>, meta: { queuedOffline: boolean }) => void;
  /** The page header's way back («رجوع للطلبات» ...): where the page was opened from. */
  backLabel?: string;
  /**
   * seen-order-flow-customer-first-task.md: the order is one of the steps of
   * /orders/new (NewOrderPage). «إلغاء» leaves them all (onClose: one step back).
   */
  onCancel?: () => void;
  /** The customer chosen in the strip's field ('' when cleared; the pieces stay). «طلب جديد» after a save: onNewOrder. */
  onCustomerChange?: (customerId: string) => void; onNewOrder?: () => void;
  /** The piece chosen first (an old address names it, `line`). */
  initialPiece?: number | null;
}

const EXTERNAL_FABRIC = 'custom';

// seen-order-page-no-scroll-task.md: the page /orders/new (NewOrderPage), not a
// window over another page; each visit mounts it afresh, so it starts clean.
export default function TailoringOrderForm(props: TailoringOrderFormProps) {
  return <TailoringOrderFormGate {...props} />;
}

/**
 * seen-verticals-readiness-task.md Phase 1.6: the form opens only once the
 * shop's activity settings are loaded -- its defaults (garment type, stages,
 * fields) are computed once when it mounts, so opening it earlier used to fill
 * a furniture order with men's-tailoring values. When the settings cannot be
 * loaded at all (offline, nothing saved, not a men's shop) no order is
 * created with defaults: the staff member is told why.
 */
function TailoringOrderFormGate(props: TailoringOrderFormProps) {
  const { loading, unavailable } = useVerticalConfig();
  const { t } = useTranslation();
  if (!loading && !unavailable) return <TailoringOrderFormBody {...props} />;
  return (
    <div className="flex justify-center p-4 font-sans">
      <div role="status" className="bg-surface rounded-3xl shadow-sm w-full max-w-sm border border-border p-6 space-y-4 text-center">
        {loading ? (
          <>
            <Loader2 size={28} className="mx-auto animate-spin text-brand" />
            <p className="text-sm font-bold text-content">{t('verticals.loading_settings', 'جارٍ تحميل إعدادات نشاطك...')}</p>
          </>
        ) : (
          <>
            <AlertCircle size={28} className="mx-auto text-danger" />
            <h3 className="font-black text-content">{t('verticals.settings_unavailable_title', 'تعذّر تحميل إعدادات نشاطك')}</h3>
            <p className="text-sm text-content-muted font-bold leading-relaxed">
              {t('verticals.settings_unavailable_desc', 'لا يمكن إنشاء طلب الآن بإعدادات صحيحة لنشاطك. اتصل بالإنترنت ثم أعد المحاولة.')}
            </p>
          </>
        )}
        <button
          type="button"
          onClick={props.onClose}
          className="w-full bg-surface-muted text-content py-3 rounded-2xl font-black text-sm hover:bg-border transition-colors"
        >
          {t('common.close')}
        </button>
      </div>
    </div>
  );
}

function TailoringOrderFormBody({
  onClose: onCloseProp, tenantId, initialCustomerId, initialLines, topSlot, showReceipt, onCreated, backLabel, onNewOrder,
  onCancel: onCancelProp, onCustomerChange, initialPiece,
}: TailoringOrderFormProps) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  // The open order form holds off an update until it is saved or closed (update-delivery task 3.1).
  useUnsavedWork('tailoring-order-form', true);
  const { error: toastError, success: toastSuccess, warning: toastWarning } = useToast();
  const { confirm } = useConfirm();
  const { currentStaff } = useStaff();
  const { user: currentAuthUser } = useAuth();
  const { hasPermission } = usePermissions(currentStaff);
  const { workflowStages, orderItemFields, isLegacyVertical, capabilities, vertical } = useVerticalConfig();
  const requiredMeasurements = useRequiredMeasurements(capabilities.body_measurements);
  const tv = useVerticalTerms();
  // Phase 4 of seen-verticals-readiness-task.md: the activity's own
  // measurement set (thobe for men's tailoring, as before; none -- the
  // section is hidden -- for an activity without an approved set).
  // A women's shop: the measurements only with «عرض مقاسات العملاء» (question 6).
  const hasBodyMeasurements = measurementSetFor(capabilities.body_measurements).length > 0
    && canSeeMeasurements(capabilities.body_measurements, hasPermission);
  const estimatesFabricFromMeasurements = capabilities.body_measurements === 'thobe';
  // The shop's services, for service lines and the urgent fee (seen-open-verticals-task.md, wave 1).
  const shopServices = useShopServices(isLegacyVertical ? null : tenantId);
  // The curtain calculator's hems (wave 2, furniture).
  const curtainHems = useCurtainHems(tenantId, vertical === 'furniture');
  // The size matrix (wave 3, specialty clothing).
  const { settings: sizeSettings } = useSizeSettings(tenantId, vertical === 'specialty_clothing');
  // Elsewhere, the shop's fabric per garment (seen-open-verticals-task.md, wave 1).
  const { defaults: garmentFabricDefaults, reference: garmentFabricReference } = useGarmentFabricDefaults(tenantId, !estimatesFabricFromMeasurements, vertical);
  const measurementUnit = useMeasurementUnit(tenantId);
  const fabricEstimateSettings = useFabricEstimateSettings(tenantId);
  const voiceSupported = isSpeechRecognitionSupported();
  const canDiscount = hasPermission('action.discount');

  const [fabrics, setFabrics] = useState<any[]>([]);
  /** Real stock of the branch this order draws from, in meters, by fabric id. */
  const [branchStock, setBranchStock] = useState<Record<string, number> | null>(null);
  const [tailors, setTailors] = useState<{ id: string; name: string }[]>([]);
  // After «إضافة خياط»: the list again, returned so the new one is chosen.
  const reloadTailors = useCallback(async () => {
    const { data } = await supabase.from('staff').select('id, name').eq('tenant_id', tenantId).eq('role', 'tailor').eq('status', 'active');
    const next = (data || []).map((s: any) => ({ id: s.id as string, name: s.name as string }));
    setTailors(next);
    return next;
  }, [tenantId]);
  const [tax, setTax] = useState<TailoringTax>({ enabled: false, vatRatePercentage: 15, taxType: 'exclusive' });
  const [strategy, setStrategy] = useState<'centralized' | 'decentralized'>('centralized');
  const [isAddingTailor, setIsAddingTailor] = useState(false);
  const chooseTailor = (id: string) => setValue('assignedTailorId' as any, id, { shouldDirty: true });
  const [savedOrder, setSavedOrder] = useState<SavedOrder | null>(null);
  const shiftGate = useShiftGate(tenantId); // the shift is opened where the money is taken (phase 2 of the POS task)
  // One id for this form session: a second click or a retry after a dropped
  // response saves the same order instead of a new one.
  const orderIdRef = useRef<string>(globalThis.crypto.randomUUID());
  // seen-order-images-upload-task.md: photos upload as they are added, into
  // this order's folder. Abandoning the form removes them again (no orphan
  // files); saving keeps them. The order waits for a photo still uploading.
  const sessionUploadsRef = useRef<string[]>([]);
  const savedRef = useRef(false);
  const uploads = useUploadsBusy(); const imagesBusy = uploads.busy; // the order's photos and the pieces' additions' photos
  // The page's shape (phase 3 of the no-scroll task): beside each other from 900px, two tabs under it.
  const wide = useMediaQuery('(min-width: 900px)');
  const wideStrip = useMediaQuery('(min-width: 1440px)');
  const roomy = useMediaQuery('(min-height: 800px)') && wide;
  // A short phone (360x640): the money card's lines close up so «التسليم والدفع» fits its tab.
  const dense = !useMediaQuery('(min-height: 700px)') && !wide;
  // seen-order-measure-inline-task.md: the measurements and the preferences on the page itself, where the activity has either.
  const inline = isLegacyVertical || hasBodyMeasurements;
  const snug = !useMediaQuery('(min-height: 830px)');
  const tall = useMediaQuery('(min-height: 920px)');
  const [tab, setTab] = useState<OrderTab>('pieces');
  const [picked, setPicked] = useState(initialPiece ?? 0);
  const formId = useId(); const formRef = useRef<HTMLFormElement>(null);
  const [occasionOpen, setOccasionOpen] = useState(false);
  const rowsRef = useRef<HTMLDivElement>(null);
  const dropUploads = useCallback(() => {
    if (savedRef.current || !sessionUploadsRef.current.length) return;
    const paths = sessionUploadsRef.current;
    sessionUploadsRef.current = [];
    void Promise.all(paths.map((p) => deleteOrderImage(p).catch(() => undefined)));
  }, []);
  const onClose = useCallback(() => { dropUploads(); onCloseProp(); }, [dropUploads, onCloseProp]);
  const onCancel = useCallback(() => { dropUploads(); (onCancelProp ?? onCloseProp)(); }, [dropUploads, onCancelProp, onCloseProp]);

  const firstStageKey = isLegacyVertical || workflowStages.length === 0 ? 'measurements_taken' : workflowStages[0].stage_key;

  const newLine = useCallback(() => ({
    // "ثوب" is a sensible default only for men's tailoring.
    garmentType: isLegacyVertical ? 'ثوب' : '',
    quantity: 1,
    price: 0,
    fabric: '',
    fabricId: '',
    consumedMeters: 0,
    fabricManual: false,
    // No tailoring option chosen in advance: only the customer's own preferences fill the line.
    additions: '',
    embroidery: '',
  }), [isLegacyVertical]);

  const { register, control, handleSubmit, watch, setValue, getValues, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      customerId: initialCustomerId || '',
      deliveryDate: '',
      assignedTailorId: '',
      items: initialLines && initialLines.length ? initialLines.map((l) => ({ ...newLine(), ...l })) : [newLine()],
      status: firstStageKey,
      paidAmount: 0,
      paymentMethod: 'cash',
      paidCash: 0,
      discountAmount: 0,
      notes: '', invoiceNote: '', // the operator's, and the customer's on the invoice (seen-order-invoice-note-task.md)
      internalNotes: '',
      images: [] as string[],
      isTest: false,
    } as any,
  });
  const missingNotice = useMissingFieldsNotice(errors, t); // «يرجى إكمال الحقول التالية…» (phase 4)
  const { fields, append, remove, insert } = useFieldArray({ control, name: 'items' as any });

  const watchItems: any[] = watch('items' as any) || [];
  const watchCustomerId: string = watch('customerId' as any);
  // The customer: the field's row at once, their measurements read alone behind it (phase 1 of seen-order-speed-number-fields-task.md).
  const orderCustomer = useOrderCustomer(tenantId, watchCustomerId);
  const selectedCustomer = orderCustomer.customer;
  // seen-promotional-offers-task.md, phase 7: the offers on these lines (the server works them out again).
  const orderOffers = useCartOffers(tenantId, currentStaff?.branchId, orderOfferLines(watchItems, selectedCustomer as any));
  const totals = computeTailoringTotals(watchItems, canDiscount ? watch('discountAmount' as any) : 0, tax, orderOffers.offers.lineDiscounts);
  // Their measurements as they are on the page; a change waits for the save (phase 2).
  const measures = useOrderMeasurements({
    customer: orderCustomer.measured ? selectedCustomer : null, show: hasBodyMeasurements, set: capabilities.body_measurements, unit: measurementUnit,
    onConfirm: () => formRef.current?.requestSubmit(), onSaved: orderCustomer.setMeasurements,
  });
  const activeMeasurements = measures.changed ? measures.values : selectedCustomer?.measurements;
  // Phase 2 item 3: the chosen customer's preferences fill the lines.
  const stylePrefill = useCustomerStylePrefill({
    // Their preferences once their measurements are read.
    customer: (orderCustomer.measured ? selectedCustomer : undefined) as any,
    lineCount: watchItems.length,
    setLineValue: (index, key, value) => setValue(`items.${index}.${key}` as any, value, { shouldDirty: true }),
    getLineValue: (index, key) => getValues(`items.${index}.${key}` as any),
  });
  // The piece whose card is open; its preferences are on the page once its customer's are in its line.
  const at = Math.max(0, Math.min(picked, fields.length - 1));
  useFirstOrderGuideForm({ customer: !!selectedCustomer, line: watchItems[0], measures: activeMeasurements, shown: hasBodyMeasurements, set: capabilities.body_measurements, missing: requiredMeasurements.missing, date: watch('deliveryDate' as any), saved: !!savedOrder, setTab }); // «دليل أول طلب»
  const measureReady = !selectedCustomer ? (watchCustomerId && orderCustomer.looking ? 'loading' : 'none') : orderCustomer.measured && stylePrefill.settled ? 'ready' : 'loading';
  // A preference changed by hand (what the customer's own filled in does not count): leaving asks first.
  const [styled, setStyled] = useState(false);
  const setStyle = (key: string, value: string) => { setValue(`items.${at}.${key}` as any, value, { shouldDirty: true }); setStyled(true); };
  const addLine = (line: Record<string, unknown>) => { setPicked(fields.length); append(line as any, { shouldFocus: !inline }); };
  const pieceName = (index: number) => `${watchItems[index]?.garmentType || t('orders.line_page.piece')} ${index + 1}`;
  const { removeLine, drop, undoBar } = usePieceUndo({ remove, insert: insert as any, read: (i) => getValues(`items.${i}` as any), nameOf: pieceName, setPicked });

  // ---- data ----
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    (async () => {
      try {
        const [{ data: fabricData }, { data: staffData }, { data: tenantRow }, { data: mainBranch }] = await Promise.all([
          // The shop's length categories (Phase 1): men's tailoring -> `fabric` only, as before.
          supabase.from('inventory_items').select('*').eq('tenant_id', tenantId)
            .or(`category.eq.fabric,category_key.in.(${lengthCategoryKeyList().join(',')})`),
          supabase.from('staff').select('id, name, role, status').eq('tenant_id', tenantId).eq('role', 'tailor').eq('status', 'active'),
          readTenantRow(tenantId),
          supabase.from('branches').select('id').eq('tenant_id', tenantId).eq('is_main', true).maybeSingle(),
        ]);
        if (cancelled) return;

        setFabrics(fabricData || []);
        setTailors((staffData || []).map((s: any) => ({ id: s.id, name: s.name })));
        setTax(resolveTailoringTax(tenantRow));
        const tenantStrategy: 'centralized' | 'decentralized' = tenantRow?.inventory_strategy || 'centralized';
        setStrategy(tenantStrategy);

        // Stock moves in branch_inventory only; inventory_items.quantity is
        // not kept current. Read the branch this order will be cut from.
        const stockBranchId = tenantStrategy === 'centralized'
          ? (mainBranch?.id || currentStaff?.branchId)
          : (currentStaff?.branchId || mainBranch?.id);
        if (stockBranchId) {
          const { data: stockRows, error: stockError } = await supabase
            .from('branch_inventory')
            .select('item_id, quantity, variant_id')
            .eq('tenant_id', tenantId)
            .eq('branch_id', stockBranchId);
          if (!cancelled && !stockError) {
            const map: Record<string, number> = {};
            (stockRows || []).forEach((row: any) => {
              if (!row.variant_id) map[row.item_id] = Number(row.quantity) || 0;
            });
            setBranchStock(map);
          }
        }
      } catch (error) {
        if (!cancelled) handleFirestoreError(error as any, OperationType.LIST, 'data');
      }
    })();
    return () => { cancelled = true; };
    // currentStaff's branch is read once per opening on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  // Opened with a customer (the address says who: the customers page, «كرر الطلب», the till) -- chosen.
  useEffect(() => {
    if (initialCustomerId && initialCustomerId !== getValues('customerId' as any)) setValue('customerId' as any, initialCustomerId, { shouldValidate: true, shouldDirty: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCustomerId]);
  // seen-order-one-page-customer-task.md: the field chooses (or clears) the customer, and the address follows; a piece's page needs one (Q3).
  const pickCustomer = (id: string, row?: FieldCustomer & { measurements?: Record<string, any> | null }) => { if (row) orderCustomer.remember(row); setValue('customerId' as any, id, { shouldValidate: !!id, shouldDirty: true }); onCustomerChange?.(id); };

  // Out of the page: a changed measurement or preference is asked about first.
  const leave = async () => {
    if (!savedOrder && (measures.changed || (inline && styled)) && !(await confirm(t('orders.fit.discard_confirm')))) return;
    onClose();
  };
  const onEscape = useRef(leave);
  useEffect(() => { onEscape.current = leave; });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Not the Esc that closed a list, a calendar or a window.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      void onEscape.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // A piece added at the list's end is brought into view (the list scrolls, the page does not).
  const lineCount = useRef(fields.length);
  useEffect(() => {
    if (fields.length > lineCount.current) rowsRef.current?.scrollTo?.({ top: rowsRef.current.scrollHeight });
    lineCount.current = fields.length;
  }, [fields.length]);

  // ---- per-line fabric ----
  const fabricOptions = useMemo(() => [ // T9: «اختر قماش...» is the field's hint, not a choice with a tick
    ...fabrics.map((item) => ({
      value: item.id, image: item.images?.[0]?.url ?? (typeof item.images?.[0] === 'string' ? item.images[0] : undefined), // its picture, if it has one
      // Without a readable branch balance, show the name alone rather than a stale number.
      label: branchStock ? `${item.name} (${formatItemStock(item, branchStock[item.id] ?? 0)})` : item.name,
    })),
    // The customer's own cloth: «قماش العميل» outside men's tailoring (wave 2), whose wording stays.
    { value: EXTERNAL_FABRIC, label: t(isLegacyVertical ? 'orders.external_fabric' : 'orders.customer_fabric') },
  ], [fabrics, branchStock, t, isLegacyVertical]);

  const lineFabric = (item: any) => {
    const isExternal = item?.fabric === EXTERNAL_FABRIC;
    const fabricRow = fabrics.find((f) => f.id === item?.fabricId);
    // The thobe formula as before; any other activity: the shop's figure for
    // the garment, else the metres by hand.
    const perPieceMeters = !(isExternal || fabricRow)
      ? null
      : estimatesFabricFromMeasurements
        ? estimateFabricMeters(
            fabricInputFromMeasurements(activeMeasurements, fabricRow ? Number(fabricRow.fabric_width_cm) || null : null),
            fabricEstimateSettings
          )
        : defaultPerPieceMeters(garmentFabricDefaults, lineTypeOf(item), garmentFabricReference);
    const contentUnit: ContentUnit = fabricRow?.content_unit === 'yard' ? 'yard' : 'meter';
    return {
      isExternal,
      hasFabric: isExternal || Boolean(fabricRow),
      contentUnit,
      ...computeLineFabric({
        perPieceMeters,
        quantity: item?.quantity,
        isManual: item?.fabricManual,
        manualMeters: item?.consumedMeters,
        isExternal,
      }),
    };
  };

  // ---- submit ----
  const onInvalidSubmit = useCallback((formErrors: any) => {
    missingNotice.notify(formErrors); // «يرجى إكمال الحقول التالية…»: refreshed as fields are fixed, gone when none is left (phase 4)
    // A phone shows one tab at a time: «تأكيد» opens the one that holds the missing field (phase 3 item 7).
    if (!wide) setTab((now) => orderTabWithError(now, { pieces: !!formErrors.items, pay: !!formErrors.deliveryDate }));
    // One piece's card at a time: the first with a field missing, unless the open one has.
    setPicked((now) => (Array.isArray(formErrors.items) && !formErrors.items[now] ? Math.max(0, formErrors.items.findIndex(Boolean)) : now));
    setTimeout(() => {
      // The first one on screen (the other tab's are not drawn).
      const bad = [...document.querySelectorAll<HTMLElement>('[data-tailoring-order-form] [aria-invalid="true"]:not([aria-describedby^="guard-why-"])')].find((el) => el.getClientRects().length > 0); if (bad) scrollIntoOwnBox(bad); // A6, inside its own list only (22-order-no-scroll)
      (bad?.matches('input,select,textarea,button') ? bad : bad?.querySelector<HTMLElement>('input,select,textarea,button'))?.focus({ preventScroll: true });
    }, 100);
  }, [missingNotice, wide]);

  const onSubmit = async (data: any) => { markOrderSave('start'); // seen-full-live-test-2026-12-13-task.md, س1
    if (!tenantId) {
      toastError(t('orders.error_store_code_not_found'));
      return;
    }
    if (strategy === 'decentralized' && !currentStaff?.branchId) {
      toastError(t('orders.error_staff_branch_required'));
      return;
    }

    if (!selectedCustomer) {
      toastError(t('orders.complete_following_fields', { fields: t('common.customer') }));
      return;
    }
    // Their measurements, if the save came before their read did.
    const customer = await orderCustomer.measuredCustomer();
    if (!customer || customer.measurements === undefined) {
      toastError(t('orders.pick.failed'));
      return;
    }
    // Their measurements, on the page (phase 2 ه): the required ones by name, marked and gone to; then the unusual ones, asked about once.
    const verdict = measures.check((data.items as any[]).some((l) => !l?.serviceId), customer);
    if (verdict !== 'ok') {
      if (verdict === 'missing') requiredMeasurements.ok(measures.changed ? measures.values : customer.measurements);
      setTab('measures');
      return;
    }

    const statusKey: string = data.status || firstStageKey;
    const items = (data.items as any[]).map((item) => {
      const fabric = lineFabric(item);
      return {
        ...item,
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
        // Marks the quantity as pieces, so nothing reads it as a fabric amount.
        quantityUnit: 'piece',
        fabricId: fabric.isExternal ? '' : (item.fabricId || ''),
        fabricPerPieceMeters: fabric.perPieceMeters ?? 0,
        fabricManual: fabric.isManual,
        consumedMeters: fabric.consumedMeters,
      };
    });

    try {
      // Money with no open shift: the shift window first, not an order saved without its deposit.
      const deposit = await depositAfterGate(shiftGate, Number(data.paidAmount || 0), t('shift_gate.save_without_deposit'));
      if (deposit === null) return;
      // The changed measurements on the customer first; not saved: no order is made.
      const measuresSaved = await measures.save();
      if (measuresSaved === 'failed') return;
      const result = await createTailoringOrder({
        orderId: orderIdRef.current,
        tenantId,
        staff: currentStaff ? { id: currentStaff.id, name: currentStaff.name, branchId: currentStaff.branchId } : null,
        authUserId: currentAuthUser?.id,
        customer: { id: customer.id, name: customer.name, measurements: measures.changed ? measures.values : customer.measurements },
        queueOnly: measuresSaved === 'queued',
        inventoryStrategy: strategy,
        statusKey,
        legacyStatus: legacyOrderStatusFor(statusKey, workflowStages),
        items,
        totals: computeTailoringTotals(items, canDiscount ? data.discountAmount : 0, tax, orderOffers.offers.lineDiscounts),
        excludedOffers: orderOffers.excluded,
        paidAmount: deposit,
        discountAmount: canDiscount ? Number(data.discountAmount || 0) : 0,
        // What the money was paid with, or cash_on_delivery when nothing was: never `partial` (seen-order-invoice-partial-payment-task.md, Q2).
        paymentMethod: sentPaymentMethod(Number(data.paidAmount || 0), data.paymentMethod, Number(data.paidCash || 0)),
        paymentParts: depositParts(deposit, data.paymentMethod, Number(data.paidCash || 0)), // cash + network: both parts
        deliveryDate: data.deliveryDate,
        occasionDate: (data as any).occasionDate || undefined,
        isUrgent: !!(data as any).isUrgent,
        assignedTailorId: data.assignedTailorId,
        notes: data.notes,
        invoiceNote: (data as any).invoiceNote,
        images: data.images,
        isTest: data.isTest,
        confirmShortage: (missing) => confirm(t('orders.stock_shortage_confirm', { items: missing.join(', ') })),
      });

      if (result.status === 'cancelled') {
        toastWarning(t('orders.order_cancelled_low_stock'));
        return;
      }

      savedRef.current = true;
      // Its customer is now the last dealing: the next order's list is read again.
      forgetPickList(tenantId);
      const queuedOffline = result.status === 'queued';
      if (!queuedOffline && Math.abs(Number((result.order as any)?.offer_discount_amount ?? 0) - totals.offerDiscount) > 0.005) toastWarning(t('offers_ui.server_differs'));
      // The order's choices become the customer's preferences (best effort; not offline).
      if (!queuedOffline && selectedCustomer && items[0]) {
        void rememberCustomerStylePrefs(tenantId, selectedCustomer.id, items[0] as Record<string, unknown>).catch(() => undefined);
      }
      onCreated?.(result.order, { queuedOffline });
      if (queuedOffline) {
        toastSuccess(
          t('orders.order_queued_offline_title', 'سُجِّل الطلب محلياً'),
          t('orders.order_queued_offline_desc', 'لا يوجد اتصال حالياً — سيُرفَع تلقائياً للخادم فور عودة الإنترنت.')
        );
      } else {
        toastSuccess(t('orders.order_added_success'));
      }
      if (result.depositSkipped) {
        // The order is saved; only the deposit was left out.
        toastWarning(t('orders.deposit_needs_shift_title'), t('orders.deposit_needs_shift_desc'));
      }
      if (showReceipt) setSavedOrder({ order: result.order, queuedOffline, depositSkipped: result.depositSkipped, skipped: skippedDeposit(Number(data.paidAmount || 0), deposit, result.depositSkipped, data.paymentMethod, Number(data.paidCash || 0)) });
      else onClose();
    } catch (error: any) {
      console.error('Order submission error:', error);
      handleFirestoreError(error, OperationType.WRITE, 'orders');
    }
  };

  const printReceipt = async () => {
    if (!savedOrder) return;
    try {
      const { printElementDetailed, getConfiguredPaperSize } = await import('../utils/printManager');
      const res = await printElementDetailed('tailoring-order-receipt', {
        paperSize: getConfiguredPaperSize('80mm'),
        title: `${tv('orders.receipt_title')} ${savedOrder.order.order_number || ''}`.trim(),
      });
      if (!res.ok) toastError(res);
    } catch (e) {
      console.error('[TailoringOrderForm] print failed:', e);
      window.print();
    }
  };

  const unitText = (unit: ContentUnit) => t(unit === 'yard' ? 'inventory.unit_yard' : 'inventory.unit_meter');
  const paidAmount = Number(watch('paidAmount' as any) || 0);
  const images: string[] = watch('images' as any) || [];
  const pieceCount = watchItems.reduce((sum, l) => sum + (l?.serviceId ? 0 : Math.max(1, Math.floor(Number(l?.quantity) || 1))), 0);
  const occasionSet = !!watch('occasionDate' as any) || !!watch('isUrgent' as any);
  const occasionOnStrip = wide && wideStrip && !inline;
  const extras = (variant: 'row' | 'icons') => vertical === 'womens_tailoring' && !occasionOnStrip && <OrderOccasionButton variant={variant} set={occasionSet} onOpen={() => setOccasionOpen(true)} />;
  // seen-order-notes-photos-visible-task.md: the two notes and the photos under the payment box, one line on a short page.
  const notesPanel = (compact: boolean) => (
    <OrderNotesPanel compact={compact} register={register as any} notes={watch('notes' as any)} invoiceNote={watch('invoiceNote' as any)}
      onVoice={voiceSupported ? (field, text) => setValue(field as any, addSpoken(field, getValues(field as any), text), { shouldDirty: true }) : undefined}
      images={{ tenantId, orderId: orderIdRef.current, value: images, onChange: (next) => setValue('images' as any, next, { shouldDirty: true }), onBusyChange: uploads.report('notes'), onUploaded: (path) => { sessionUploadsRef.current.push(path); } }} />
  );
  const deliveryDate = (onTopLine: boolean) => (
    <DatePicker
      value={watch('deliveryDate' as any) || ''}
      onChange={(val) => setValue('deliveryDate' as any, val, { shouldValidate: true, shouldDirty: true })}
      // No delivery date in the past (seen-merchant-trial-test-2026-11-26.md, phase 3 item 6).
      minDate={todayYmd()} fit
      triggerClassName={onTopLine ? 'h-[46px] min-h-0 border-0 bg-transparent px-3 shadow-none' : errors.deliveryDate ? 'border-danger ring-2 ring-danger' : undefined}
    />
  );
  const deliveryError = errors.deliveryDate && <p role="alert" className="sr-only">{String(errors.deliveryDate.message)}</p>;
  const tailorField = (onTopLine: boolean) => (
    <OrderTailorField
      value={watch('assignedTailorId' as any) || ''}
      onChange={chooseTailor}
      tailors={tailors}
      onAdd={hasPermission('staff.create') ? () => setIsAddingTailor(true) : undefined}
      label={tv('orders.assigned_tailor')}
      onTopLine={onTopLine}
    />
  );
  const when = (
    <>
      <div className="min-w-0 space-y-1" data-order-date="" aria-invalid={!!errors.deliveryDate}>
        <label className={stripLabelClass}>{t('orders.expected_delivery_date')}</label>
        {deliveryDate(false)}
        {deliveryError}
      </div>
      {/* One tailor per order: the commission trigger works at order level. */}
      {tailorField(false)}
    </>
  );
  const topWhen = (
    <>
      <TopLineField date className={wide ? 'w-[clamp(10.5rem,17vw,16rem)] shrink-0' : 'flex-1'} label={t('orders.fit.delivery_short')} bad={!!errors.deliveryDate}>{deliveryDate(true)}{deliveryError}</TopLineField>
      <div className={wide ? 'w-[clamp(9.5rem,15vw,14rem)] shrink-0' : 'flex-1'}>{tailorField(true)}</div>
    </>
  );
  // The occasion and «مستعجل» -- women's tailoring (seen-open-verticals-task.md, wave 1).
  const occasion = (compact: boolean) => vertical === 'womens_tailoring' && (
    <OccasionFields
      compact={compact}
      occasionDate={watch('occasionDate' as any) || ''}
      isUrgent={!!watch('isUrgent' as any)}
      onChange={(next) => {
        if (next.occasionDate !== undefined) setValue('occasionDate' as any, next.occasionDate, { shouldDirty: true });
        if (next.isUrgent !== undefined) {
          setValue('isUrgent' as any, next.isUrgent, { shouldDirty: true });
          // The shop's urgent fee (a service marked for it) follows the mark.
          const fee = shopServices.find((s) => s.addsToUrgent);
          if (fee) {
            const feeAt = (watchItems as any[]).findIndex((l) => l?.serviceId === fee.id);
            if (next.isUrgent && feeAt < 0) append(serviceLine(fee) as any, { shouldFocus: false });
            if (!next.isUrgent && feeAt >= 0 && fields.length > 1) drop(feeAt);
          }
        }
      }}
    />
  );
  const prefilled = stylePrefill.filledFor && t('orders.customer_prefs_filled', { name: stylePrefill.filledFor });
  const addPiece = () => addLine(applyStylePrefs(newLine(), stylePrefill.prefs()));
  // What the list of pieces offers: the customer's remembered preferences, a service, another piece.
  const lineTools = (
    <>
      <p role="status" className="m-0 min-w-0 flex-1 basis-40 truncate text-sm font-bold text-brand">
        {prefilled}
      </p>
      <AddServiceButton services={shopServices} onAdd={(s) => addLine(serviceLine(s) as any)} />
      <button type="button" onClick={addPiece}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-brand/5 px-4 text-sm font-black text-brand hover:bg-brand/10">
        <Plus size={14} aria-hidden="true" /> {t('orders.add_item')}
      </button>
    </>
  );
  /** A piece's own data, for its row and for its card. */
  const pieceProps = (index: number) => {
    const item = watchItems[index] || {};
    const fabric = lineFabric(item);
    const own = pieceOwn(item, isLegacyVertical ? [] : orderItemFields, vertical);
    return {
      index, item, fabric, fabricOptions,
      errors: (errors.items as any)?.[index],
      register: register as any,
      setValue: setValue as any,
      pieceName: pieceName(index),
      typePlaceholder: t(isLegacyVertical ? 'orders.item_type_placeholder' : 'orders.item_type_placeholder_generic'),
      fabricValue: item.fabric === EXTERNAL_FABRIC ? EXTERNAL_FABRIC : (item.fabricId || ''),
      onFabric: (val: string) => {
        const row = fabrics.find((f) => f.id === val);
        setValue(`items.${index}.fabricId` as any, row ? row.id : '');
        setValue(`items.${index}.fabric` as any, row ? row.name : (val === EXTERNAL_FABRIC ? EXTERNAL_FABRIC : ''), { shouldValidate: true, shouldDirty: true });
        // A typed total belonged to the previous cloth.
        setValue(`items.${index}.fabricManual` as any, false);
        setValue(`items.${index}.consumedMeters` as any, 0);
      },
      showFabric: capabilities.fabric_consumption && fabric.hasFabric,
      unit: unitText(fabric.contentUnit),
      fabricHint: estimatesFabricFromMeasurements ? t('measurements.fabric_estimate_missing') : t('orders.fabric_enter_manually', 'أدخل الأمتار المستهلكة لهذا الصنف يدوياً'),
      labourOnly: !isLegacyVertical && item.fabric === EXTERNAL_FABRIC,
      detailsFilled: own.filled,
      details: own.any ? (
        <PieceOwnFields index={index} item={item} fields={orderItemFields} vertical={vertical} watch={watch} setValue={setValue as any} sizeSettings={sizeSettings} curtainHems={curtainHems}
          fabricWidthCm={Number(fabrics.find((f) => f.id === item.fabricId)?.fabric_width_cm) || null} />
      ) : null,
      canRemove: fields.length > 1,
      onRemove: () => removeLine(index),
    };
  };
  const serviceProps = (index: number) => ({
    index, name: watchItems[index].garmentType, quantity: Math.max(1, Math.floor(Number(watchItems[index].quantity) || 1)), price: Number(watchItems[index].price) || 0,
    onPrice: (n: number) => setValue(`items.${index}.price` as any, n, { shouldValidate: true, shouldDirty: true }),
    onQuantity: (n: number) => setValue(`items.${index}.quantity` as any, Math.max(1, Math.floor(n) || 1), { shouldValidate: true, shouldDirty: true }),
    onRemove: () => removeLine(index), canRemove: fields.length > 1,
  });
  const customerField = (
    <OrderCustomerField tenantId={tenantId} canAdd={hasPermission('customers.create')} autoFocus={!initialCustomerId} onChange={pickCustomer} onTopLine={inline}
      customer={selectedCustomer ? { id: selectedCustomer.id, name: selectedCustomer.name, phone: selectedCustomer.phone, companyName: selectedCustomer.company_name } : null}
      pending={!!watchCustomerId && !selectedCustomer && orderCustomer.looking}
      error={errors.customerId ? String(errors.customerId.message) : undefined}
    />
  );
  const money = (shape: { tight?: boolean; dense?: boolean; snug?: boolean }) => (
    <OrderMoneyCard
      totals={totals}
      tax={tax}
      offers={orderOffers.offers}
      onToggleOffer={orderOffers.toggle}
      canDiscount={canDiscount}
      control={control as any}
      paymentMethod={watch('paymentMethod' as any)}
      onPaymentMethod={(id) => setValue('paymentMethod' as any, id)}
      paidAmount={paidAmount} onPaidAmount={(n) => setValue('paidAmount' as any, n, { shouldDirty: true })}
      paidCash={Number(watch('paidCash' as any) || 0)} onPaidCash={(n) => setValue('paidCash' as any, n)}
      shiftNotice={inline && wide ? undefined : shiftGate.notice(paidAmount, 'onBrand', inline)} shiftClosed={shiftGate.open === false}
      {...shape}
    />
  );
  const saveLabel = (name: string) => (imagesBusy ? t('orders.images.waiting_upload') : isSubmitting ? t('orders.saving') : t(name));

  // seen-order-measure-inline-task.md: the order, the measurements and the preferences in one page, one save.
  const missingAny = Object.keys(errors).length > 0;
  const measuresBad = (measures.invalid?.size ?? 0) > 0;
  const itemAt = watchItems[at] || {};
  const pieceTabs = (choose: boolean) => (
    <OrderPieceTabs selected={at} onSelect={setPicked} canRemove={!choose && fields.length > 1} onRemove={removeLine} stack={!wide} addLabel={t('orders.add_tailoring')} onAdd={choose ? undefined : addPiece}
      pieces={watchItems.map((l, i) => ({ name: l?.serviceId ? l.garmentType : pieceName(i), quantity: Math.max(1, Math.floor(Number(l?.quantity) || 1)), price: Number(l?.price) || 0, bad: !!(errors.items as any)?.[i] }))}>
      {!choose && shopServices.length > 0 && <AddServiceButton short services={shopServices} onAdd={(s) => addLine(serviceLine(s) as any)} />}
    </OrderPieceTabs>
  );
  const inlinePage = () => {
    const card = itemAt.serviceId ? <OrderServiceCard key={fields[at]?.id} {...serviceProps(at)} /> : <OrderPieceCard key={fields[at]?.id} {...pieceProps(at)} />;
    const meters = estimatesFabricFromMeasurements && hasBodyMeasurements && !itemAt.serviceId
      ? estimateFabricMeters(fabricInputFromMeasurements(activeMeasurements, Number(fabrics.find((f) => f.id === itemAt.fabricId)?.fabric_width_cm) || null), fabricEstimateSettings) : undefined;
    return (
      <OrderInlinePage wide={wide} tab={tab} onTab={setTab} formId={formId} saving={isSubmitting || imagesBusy} saveLabel={saveLabel('orders.fit.save_order')} total={totals.total} count={pieceCount}
        tabs={[
          { key: 'pieces', name: `${t('orders.fit.tab_pieces')} (${fields.length})`, bad: !!errors.items },
          ...(hasBodyMeasurements ? [{ key: 'measures' as const, name: t('orders.fit.tab_measures'), bad: measuresBad }] : []),
          ...(isLegacyVertical ? [{ key: 'prefs' as const, name: t('orders.fit.tab_prefs') }] : []),
          { key: 'pay', name: t('orders.fit.tab_pay_short'), bad: !!errors.deliveryDate },
        ]}
        area={<OrderMeasureArea wideWindow={wide} tab={tab} onTab={setTab} ready={measureReady} index={at} line={itemAt} service={!!itemAt.serviceId} onStyle={setStyle} measures={measures}
          showMeasurements={hasBodyMeasurements} showStyles={isLegacyVertical} set={capabilities.body_measurements} unit={measurementUnit} pieces={pieceTabs(!wide)}
          photos={{ tenantId, orderId: orderIdRef.current, onChange: (next) => setValue(`items.${at}.attributes.additions_images` as any, next, { shouldDirty: true }), onBusyChange: uploads.report('additions'), onUploaded: (path) => { sessionUploadsRef.current.push(path); } }} />}
        pieces={<>{pieceTabs(false)}{prefilled && <p role="status" className="m-0 text-sm font-bold text-brand">{prefilled}</p>}</>}
        card={card} when={topWhen} extras={extras('row')} notes={notesPanel} meters={meters} money={money({ tight: !tall || !wide, dense: !wide && dense, snug })}
        note={wide || missingAny || (tab === 'measures' && meters !== undefined) ? <OrderInlineNote missing={missingAny} notice={wide && shiftGate.notice(paidAmount, 'plain', true)} meters={meters} filled={wide ? prefilled || undefined : undefined} /> : undefined} />
    );
  };

  // seen-quick-start-and-no-scroll-order-task.md, phase 3: the page is the window's
  // height and never scrolls -- a top line, one strip (the customer, the delivery,
  // the tailor), the pieces beside the money, and the bar at the bottom as part of
  // the page. Only the list of pieces scrolls. Under 900px the pieces and «التسليم
  // والدفع» are two tabs. Notes, photos, a piece's details and its fabric by hand
  // are windows (OrderWindow): nothing the old page had is gone.
  return (
    <>
      <section aria-label={savedOrder ? t('orders.receipt_saved') : t('orders.create_new_order')} data-tailoring-order-form={savedOrder ? undefined : ''} data-order-saved={savedOrder ? '' : undefined} dir={isRtl ? 'rtl' : 'ltr'}
        className={cn('flex min-h-0 w-full flex-1 flex-col text-start', FIT_GAP)}>
        <OrderPageHeader saved={!!savedOrder} backLabel={backLabel ?? t('orders.back_to_orders')} onBack={() => void leave()}
          fields={inline && !savedOrder ? (
            <>
              <div className="min-w-0 flex-1">{customerField}</div>
              {wide && topWhen}
            </>
          ) : undefined}>
          {!savedOrder && <>{(inline ? wide : !wide) && extras('icons')}<OrderMoreMenu register={register as any} /></>}
        </OrderPageHeader>

        {savedOrder ? (
          <OrderSavedSummary saved={savedOrder} title={tv('orders.receipt_title')} fallbackItems={getValues('items' as any) || []} isRtl={isRtl} onPrint={printReceipt} onDone={onClose} onNewOrder={onNewOrder}
            tenantId={tenantId} taxOn={tax.enabled} manager={currentStaff?.role === 'owner' || currentStaff?.role === 'admin'} shift={shiftGate} />
        ) : inline ? (
          <>
            <form id={formId} ref={formRef} onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} hidden />
            {topSlot}
            {inlinePage()}
          </>
        ) : (
        <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} className={cn('flex min-h-0 flex-1 flex-col', FIT_GAP)}>
          {topSlot}

          {/* The customer, chosen here in its field (seen-order-one-page-customer-task.md), then when and who. */}
          <section aria-label={t('common.customer')} data-order-strip
            className={cn(ORDER_FIT_CARD, 'grid shrink-0 items-end gap-3', wide ? 'p-2 main-640:px-3' : 'px-2', wide && (occasionOnStrip && vertical === 'womens_tailoring' ? 'grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))_minmax(0,0.8fr)]' : 'grid-cols-[minmax(0,1.3fr)_repeat(2,minmax(0,1fr))]'))}>
            {customerField}
            {wide && when}
            {occasionOnStrip && occasion(true)}
          </section>

          {!wide && (
            <div role="group" aria-label={t('orders.fit.tabs_label')} data-order-tabs className="flex shrink-0 overflow-hidden rounded-2xl border border-border bg-surface">
              {(['pieces', 'pay'] as const).map((key) => (
                <button key={key} type="button" data-tab={key} aria-pressed={tab === key} onClick={() => setTab(key)}
                  className={cn('h-12 min-w-0 flex-1 truncate rounded-none! px-2 text-sm font-bold', tab === key ? 'bg-brand text-white' : 'text-content-muted hover:text-content')}>
                  {key === 'pieces' ? `${t('orders.fit.tab_pieces')} (${fields.length})` : t('orders.fit.tab_pay')}
                </button>
              ))}
            </div>
          )}

          <div className={cn('grid min-h-0 flex-1', FIT_GAP, wide && 'grid-cols-[minmax(0,1fr)_20rem]')}>
            {/* Items: the one part of the page that scrolls. */}
            <section aria-label={t('orders.required_items')} data-layout-column data-order-pieces hidden={!wide && tab !== 'pieces'}
              className={cn(ORDER_FIT_CARD, 'flex min-h-0 min-w-0 flex-col')}>
              {/* The list's own line: over it on a computer, under the pieces on a phone (the list keeps the height). */}
              {wide && (
                <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
                  <h3 className="m-0 flex shrink-0 items-center gap-2 text-base font-black text-content">
                    <ShoppingBag size={16} aria-hidden="true" />
                    {t('orders.fit.tab_pieces')} <span className="text-sm font-medium text-content-muted">({fields.length})</span>
                  </h3>
                  {lineTools}
                </div>
              )}

              <div ref={rowsRef} data-order-rows className="order-rows min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2">
                {fields.map((field, index) => {
                  if (!watchItems[index]?.serviceId) return <OrderPieceRow key={field.id} {...pieceProps(index)} />;
                  const service = serviceProps(index);
                  return <ServiceLineRow key={field.id} {...service} lineTotal={service.quantity * service.price} />;
                })}
                {!wide && <div className="flex flex-wrap items-center justify-end gap-2" data-order-line-tools>{lineTools}</div>}
              </div>
            </section>

            {/* When, the money, and the notes and photos. */}
            <div data-layout-column data-order-side hidden={!wide && tab !== 'pay'} className={cn('flex min-h-0 min-w-0 flex-col overflow-y-auto', FIT_GAP)}>
              {!wide && <div className="grid shrink-0 grid-cols-2 gap-2" data-order-when>{when}</div>}
              {money({ tight: !roomy, dense })}
              {wide && extras('row')}
              {notesPanel(wide ? !roomy : dense)}
            </div>
          </div>

          <div data-order-actions className={ORDER_FIT_BAR}>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="m-0 text-lg font-black text-content" data-order-bar-total><PriceDisplay amount={totals.total} /></p>
              {Object.keys(errors).length > 0 ? (
                <p className="m-0 flex items-center gap-1 truncate text-sm font-bold text-danger">
                  <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{t('orders.fill_required_fields')}</span>
                </p>
              ) : (
                <p className="m-0 truncate text-sm font-medium text-content-muted">{t('orders.fit.count', { count: pieceCount })}</p>
              )}
            </div>
            <button type="button" onClick={onCancel} className="min-h-12 shrink-0 rounded-xl px-3 main-640:px-6 text-sm main-640:text-base font-bold text-content-muted hover:bg-surface-muted hover:text-content">{t('common.cancel')}</button>
            <button type="submit" disabled={isSubmitting || imagesBusy}
              className="min-h-12 shrink-0 rounded-xl bg-brand px-5 main-640:px-10 text-sm main-640:text-base font-bold text-white shadow-lg shadow-brand/20 hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saveLabel('orders.confirm_create_order')}
            </button>
          </div>
        </form>
        )}
      </section>

      {!savedOrder && <OrderWindow open={occasionOpen} onClose={() => setOccasionOpen(false)} title={t('orders.fit.occasion')} name="occasion">{occasion(false)}</OrderWindow>}
      {shiftGate.window}{undoBar}
      <OrderTailorWindow open={isAddingTailor} onClose={() => setIsAddingTailor(false)} tailors={tailors} onReload={reloadTailors} onChoose={chooseTailor} tenantId={tenantId} currentStaffEmail={currentStaff?.email} />
    </>
  );
}
