import { SizeMatrixField, useSizeSettings } from './orders/SizeMatrixField';
import { CurtainCalculator, useCurtainHems } from './orders/CurtainCalculator';
import { CURTAIN_PIECE } from '../utils/curtainCalc';
import { AddServiceButton, ServiceLineRow, serviceLine, useShopServices } from './orders/OrderServiceLines';
import { useGarmentFabricDefaults } from '../hooks/useGarmentFabricDefaults';
import { defaultPerPieceMeters, fieldsForGarment, lineTypeOf } from '../utils/garmentFields';
import { OccasionFields } from './orders/OccasionFields';
import { canSeeMeasurements } from '../utils/measurementPrivacy';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUnsavedWork } from '../lib/unsavedWork';
import { useTranslation } from 'react-i18next';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2, Plus, Printer, ShoppingBag } from 'lucide-react';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, OrderPageHeader, orderTabWithError, type OrderTab } from './orders/OrderPageHeader';
import { useMediaQuery } from '../lib/useMediaQuery';
import { supabase } from '../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../lib/appErrors';
import { cn } from '../lib/utils';
import { isRtlLang } from '../lib/direction';
import { orderSchema } from '../lib/validations';
import { Customer } from '../types';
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
import { lengthCategoryKeyList } from '../utils/itemUnits';
import { useVerticalTerms } from '../hooks/useVerticalTerms';
import { createTailoringOrder } from '../services/tailoringOrderService';
import { useCartOffers } from '../hooks/useCartOffers'; import { orderOfferLines } from '../lib/offers/offersCart';
import { formatItemStock, type ContentUnit } from '../utils/fabricUomConverter';
import { measurementRows, measurementSetFor } from '../constants/measurementFields';
import { estimateFabricMeters, fabricInputFromMeasurements } from '../utils/fabricEstimate';
import { computeLineFabric, computeTailoringTotals, resolveTailoringTax, type TailoringTax } from '../utils/tailoringOrder';
import { PriceDisplay } from './PriceDisplay';
import { deleteOrderImage } from '../lib/orderImages';
import { useCustomerStylePrefill, rememberCustomerStylePrefs } from './orders/useCustomerStylePrefill';
import { applyStylePrefs, countStylePrefs } from '../utils/customerStylePrefs';
import { DatePicker, todayYmd } from './ui/DatePicker';
import { stripLabelClass } from './orders/form/formClasses';
import DynamicOrderItemFields from './orders/form/DynamicOrderItemFields';
import { OrderCustomerCard } from './orders/form/OrderCustomerCard';
import { lineMeasureState } from './orders/form/OrderLineMeasureButton';
import { OrderPieceRow } from './orders/form/OrderPieceRow';
import { OrderMoneyCard } from './orders/form/OrderMoneyCard';
import { OrderExtraButtons, OrderImagesWindow, OrderNotesWindow, type OrderExtra } from './orders/form/OrderExtras';
import { OrderWindow } from './orders/form/OrderWindow';
import { OrderLineMeasurePage } from './orders/OrderLineMeasurePage';
import { getCachedCustomers } from '../lib/offline/cacheSync';
import { OrderTailorField, OrderTailorWindow } from './orders/form/OrderTailorField';
import { useRequiredMeasurements } from './measurements/useRequiredMeasurements';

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
  /** Another step is shown over the order, which stays loaded: its keys are not this page's. */
  behind?: boolean;
  /** «تغيير العميل»: back to the pick, the pieces kept. */
  onChangeCustomer?: () => void;
  /** The piece whose «المقاسات والتفضيلات» page is open (the address has it), and what opens and closes it. */
  measureLine?: number | null;
  onMeasureLine?: (index: number | null) => void;
}

const EXTERNAL_FABRIC = 'custom';
const CUSTOMER_COLUMNS = 'id, name, phone, measurements, company_name';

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
  onClose: onCloseProp, tenantId, initialCustomerId, initialLines, topSlot, showReceipt, onCreated, backLabel,
  onCancel: onCancelProp, behind, onChangeCustomer, measureLine = null, onMeasureLine,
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
  const measurementSet = capabilities.body_measurements === 'womens' ? 'womens' : 'thobe';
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

  const [isLoading, setIsLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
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
  const [savedOrder, setSavedOrder] = useState<{ order: Record<string, any>; queuedOffline: boolean; depositSkipped: boolean } | null>(null);
  // One id for this form session: a second click or a retry after a dropped
  // response saves the same order instead of a new one.
  const orderIdRef = useRef<string>(globalThis.crypto.randomUUID());
  // seen-order-images-upload-task.md: photos upload as they are added, into
  // this order's folder. Abandoning the form removes them again (no orphan
  // files); saving keeps them. The order waits for a photo still uploading.
  const sessionUploadsRef = useRef<string[]>([]);
  const savedRef = useRef(false);
  const [imagesBusy, setImagesBusy] = useState(false);
  // The page's shape (phase 3 of the no-scroll task): beside each other from 900px, two tabs under it.
  const wide = useMediaQuery('(min-width: 900px)');
  const wideStrip = useMediaQuery('(min-width: 1440px)');
  const roomy = useMediaQuery('(min-height: 800px)') && wide;
  // A short phone (360x640): the money card's lines close up so «التسليم والدفع» fits its tab.
  const dense = !useMediaQuery('(min-height: 700px)') && !wide;
  const [tab, setTab] = useState<OrderTab>('pieces');
  const [extra, setExtra] = useState<OrderExtra | null>(null);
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
      discountAmount: 0,
      notes: '',
      internalNotes: '',
      images: [] as string[],
      isTest: false,
    } as any,
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' as any });

  const watchItems: any[] = watch('items' as any) || [];
  const watchCustomerId: string = watch('customerId' as any);
  const selectedCustomer = customers.find((c) => c.id === watchCustomerId);
  // seen-promotional-offers-task.md, phase 7: the offers on these lines (the server works them out again).
  const orderOffers = useCartOffers(tenantId, currentStaff?.branchId, orderOfferLines(watchItems, selectedCustomer as any));
  const totals = computeTailoringTotals(watchItems, canDiscount ? watch('discountAmount' as any) : 0, tax, orderOffers.offers.lineDiscounts);
  const activeMeasurements = selectedCustomer?.measurements;
  // The piece whose page is open: a piece of this order (not a service), its customer read.
  const measuredItem = measureLine !== null && !watchItems[measureLine]?.serviceId ? watchItems[measureLine] : undefined;
  const measuring = !behind && !savedOrder && !!selectedCustomer && !!measuredItem;
  const offersLinePage = isLegacyVertical || hasBodyMeasurements;
  const pieceName = (index: number) => `${watchItems[index]?.garmentType || t('orders.line_page.piece')} ${index + 1}`;
  // Phase 2 item 3: the chosen customer's preferences fill the lines.
  const stylePrefill = useCustomerStylePrefill({
    customer: selectedCustomer as any,
    lineCount: watchItems.length,
    setLineValue: (index, key, value) => setValue(`items.${index}.${key}` as any, value, { shouldDirty: true }),
  });

  // ---- data ----
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    (async () => {
      try {
        const [{ data: custData }, { data: fabricData }, { data: staffData }, { data: tenantRow }, { data: mainBranch }] = await Promise.all([
          // Only what the form shows: the customer's card and their measurements.
          supabase.from('customers').select(CUSTOMER_COLUMNS).eq('tenant_id', tenantId),
          // The shop's length categories (Phase 1): men's tailoring -> `fabric` only, as before.
          supabase.from('inventory_items').select('*').eq('tenant_id', tenantId)
            .or(`category.eq.fabric,category_key.in.(${lengthCategoryKeyList().join(',')})`),
          supabase.from('staff').select('id, name, role, status').eq('tenant_id', tenantId).eq('role', 'tailor').eq('status', 'active'),
          supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
          supabase.from('branches').select('id').eq('tenant_id', tenantId).eq('is_main', true).maybeSingle(),
        ]);
        if (cancelled) return;

        setCustomers((custData || []) as unknown as Customer[]);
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
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // currentStaff's branch is read once per opening on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  // The customer is chosen on the step before, and changed there: the address says who.
  useEffect(() => {
    if (initialCustomerId && initialCustomerId !== getValues('customerId' as any)) {
      setValue('customerId' as any, initialCustomerId, { shouldValidate: true, shouldDirty: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCustomerId]);

  // A customer the list was read before («عميل جديد» from «تغيير العميل»), or past its end: read alone, then from the device.
  const [customerLookup, setCustomerLookup] = useState(false);
  useEffect(() => {
    if (isLoading || !watchCustomerId || selectedCustomer) return;
    let cancelled = false;
    setCustomerLookup(true);
    void (async () => {
      let row: any = null;
      try {
        row = (await supabase.from('customers').select(CUSTOMER_COLUMNS).eq('tenant_id', tenantId).eq('id', watchCustomerId).maybeSingle()).data;
        row ??= (await getCachedCustomers(tenantId)).find((c) => c.id === watchCustomerId) ?? null;
      } catch { /* not found: the card asks for a customer */ }
      if (cancelled) return;
      if (row) setCustomers((prev) => (prev.some((c) => c.id === row.id) ? prev : [row as Customer, ...prev]));
      setCustomerLookup(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, watchCustomerId, !selectedCustomer, tenantId]);

  useEffect(() => {
    // Under the pick or a piece's page, Esc is theirs.
    if (behind || measuring) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return; // not the Esc that closed a list or a calendar
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [behind, measuring, onClose]);

  // Back from a piece's page: the order at that piece.
  const lastMeasured = useRef<number | null>(null);
  useEffect(() => {
    if (measuring) { lastMeasured.current = measureLine; return; }
    const index = lastMeasured.current;
    lastMeasured.current = null;
    const button = index === null ? null : document.getElementById(`order-item-${index}-measure`);
    button?.scrollIntoView?.({ block: 'center' });
    button?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measuring]);

  // A piece added at the list's end is brought into view (the list scrolls, the page does not).
  const lineCount = useRef(fields.length);
  useEffect(() => {
    if (fields.length > lineCount.current) rowsRef.current?.scrollTo?.({ top: rowsRef.current.scrollHeight });
    lineCount.current = fields.length;
  }, [fields.length]);

  // ---- per-line fabric ----
  const fabricOptions = useMemo(() => [ // T9: «اختر قماش...» is the field's hint, not a choice with a tick
    ...fabrics.map((item) => ({
      value: item.id,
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
    const missing: string[] = [];
    if (formErrors.customerId) missing.push(t('common.customer'));
    if (formErrors.deliveryDate) missing.push(t('orders.expected_delivery_date'));
    if (Array.isArray(formErrors.items)) {
      formErrors.items.forEach((itemErr: any, idx: number) => {
        if (!itemErr) return;
        const field = (key: string) => t('orders.missing_item_field', { field: t(key), index: idx + 1 });
        if (itemErr.garmentType) missing.push(field('orders.item_type'));
        if (itemErr.fabric) missing.push(field('orders.fabric'));
        if (itemErr.price) missing.push(field('orders.piece_price'));
        if (itemErr.quantity) missing.push(field('orders.quantity_pieces'));
      });
    } else if (formErrors.items) {
      missing.push(t('orders.required_items'));
    }
    toastError(missing.length > 0
      ? t('orders.complete_following_fields', { fields: missing.join(t('common.list_separator')) })
      : t('orders.fill_required_fields'));
    // A phone shows one tab at a time: «تأكيد» opens the one that holds the missing field (phase 3 item 7).
    setTab((now) => orderTabWithError(now, { pieces: !!formErrors.items, pay: !!formErrors.deliveryDate }));
    setTimeout(() => {
      // The first one on screen (the other tab's are not drawn).
      const bad = [...document.querySelectorAll<HTMLElement>('[data-tailoring-order-form] [aria-invalid="true"]')].find((el) => el.getClientRects().length > 0); bad?.scrollIntoView({ behavior: 'smooth', block: 'center' }); // A6: and the cursor goes there
      (bad?.matches('input,select,textarea,button') ? bad : bad?.querySelector<HTMLElement>('input,select,textarea,button'))?.focus({ preventScroll: true });
    }, 100);
  }, [t, toastError]);

  const onSubmit = async (data: any) => {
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
    // A required measurement still empty: the piece is named and its page opens (the shop's own rule, phase 3 item 6).
    const firstPiece = (data.items as any[]).findIndex((l) => !l?.serviceId);
    const missingMeasurements = hasBodyMeasurements && firstPiece >= 0 ? requiredMeasurements.missing(selectedCustomer.measurements) : [];
    if (missingMeasurements.length > 0) {
      toastError(t('orders.line_measure.required_missing', { piece: pieceName(firstPiece), fields: missingMeasurements.join(t('common.list_separator')) }));
      onMeasureLine?.(firstPiece);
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
      const result = await createTailoringOrder({
        orderId: orderIdRef.current,
        tenantId,
        staff: currentStaff ? { id: currentStaff.id, name: currentStaff.name, branchId: currentStaff.branchId } : null,
        authUserId: currentAuthUser?.id,
        customer: selectedCustomer ? { id: selectedCustomer.id, name: selectedCustomer.name, measurements: selectedCustomer.measurements } : null,
        inventoryStrategy: strategy,
        statusKey,
        legacyStatus: legacyOrderStatusFor(statusKey, workflowStages),
        items,
        totals: computeTailoringTotals(items, canDiscount ? data.discountAmount : 0, tax, orderOffers.offers.lineDiscounts),
        excludedOffers: orderOffers.excluded,
        paidAmount: Number(data.paidAmount || 0),
        discountAmount: canDiscount ? Number(data.discountAmount || 0) : 0,
        paymentMethod: data.paymentMethod || 'cash',
        deliveryDate: data.deliveryDate,
        occasionDate: (data as any).occasionDate || undefined,
        isUrgent: !!(data as any).isUrgent,
        assignedTailorId: data.assignedTailorId,
        notes: data.notes,
        images: data.images,
        isTest: data.isTest,
        confirmShortage: (missing) => confirm(t('orders.stock_shortage_confirm', { items: missing.join(', ') })),
      });

      if (result.status === 'cancelled') {
        toastWarning(t('orders.order_cancelled_low_stock'));
        return;
      }

      savedRef.current = true;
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
      if (showReceipt) setSavedOrder({ order: result.order, queuedOffline, depositSkipped: result.depositSkipped });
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
  const occasionOnStrip = wide && wideStrip;
  const extras = (variant: 'row' | 'icons') => (
    <OrderExtraButtons variant={variant} hasNotes={!!String(watch('notes' as any) || '').trim()} imageCount={images.length} onOpen={setExtra}
      occasion={vertical === 'womens_tailoring' && !occasionOnStrip ? { set: occasionSet } : undefined} />
  );
  const when = (
    <>
      <div className="min-w-0 space-y-1" aria-invalid={!!errors.deliveryDate}>
        <label className={stripLabelClass}>{t('orders.expected_delivery_date')}</label>
        <DatePicker
          value={watch('deliveryDate' as any) || ''}
          onChange={(val) => setValue('deliveryDate' as any, val, { shouldValidate: true, shouldDirty: true })}
          // No delivery date in the past (seen-merchant-trial-test-2026-11-26.md, phase 3 item 6).
          minDate={todayYmd()} fit
          triggerClassName={errors.deliveryDate ? 'border-danger ring-2 ring-danger' : undefined}
        />
        {errors.deliveryDate && <p role="alert" className="sr-only">{String(errors.deliveryDate.message)}</p>}
      </div>
      {/* One tailor per order: the commission trigger works at order level. */}
      <OrderTailorField
        value={watch('assignedTailorId' as any) || ''}
        onChange={chooseTailor}
        tailors={tailors}
        onAdd={hasPermission('staff.create') ? () => setIsAddingTailor(true) : undefined}
        label={tv('orders.assigned_tailor')}
      />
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
            const at = (watchItems as any[]).findIndex((l) => l?.serviceId === fee.id);
            if (next.isUrgent && at < 0) append(serviceLine(fee) as any);
            if (!next.isUrgent && at >= 0 && fields.length > 1) remove(at);
          }
        }
      }}
    />
  );
  // What the list of pieces offers: the customer's remembered preferences, a service, another piece.
  const lineTools = (
    <>
      <p role="status" className="m-0 min-w-0 flex-1 basis-40 truncate text-sm font-bold text-brand">
        {stylePrefill.filledFor && t('orders.customer_prefs_filled', { name: stylePrefill.filledFor })}
      </p>
      <AddServiceButton services={shopServices} onAdd={(s) => append(serviceLine(s) as any)} />
      <button type="button" onClick={() => append(applyStylePrefs(newLine(), stylePrefill.prefs()))}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-brand/5 px-4 text-sm font-black text-brand hover:bg-brand/10">
        <Plus size={14} aria-hidden="true" /> {t(offersLinePage ? 'orders.add_tailoring' : 'orders.add_item')}
      </button>
    </>
  );
  // seen-quick-start-and-no-scroll-order-task.md, phase 3: the page is the window's
  // height and never scrolls -- a top line, one strip (the customer, the delivery,
  // the tailor), the pieces beside the money, and the bar at the bottom as part of
  // the page. Only the list of pieces scrolls. Under 900px the pieces and «التسليم
  // والدفع» are two tabs. Notes, photos, a piece's details and its fabric by hand
  // are windows (OrderWindow): nothing the old page had is gone.
  return (
    <>
      <section aria-label={t('orders.create_new_order')} data-tailoring-order-form hidden={measuring} dir={isRtl ? 'rtl' : 'ltr'}
        className={cn('flex min-h-0 w-full flex-1 flex-col text-start', FIT_GAP)}>
        <OrderPageHeader saved={!!savedOrder} backLabel={backLabel ?? t('orders.back_to_orders')} onBack={onClose}>
          {!savedOrder && !wide && extras('icons')}
        </OrderPageHeader>

        {savedOrder ? (
          <div className="flex min-h-0 flex-1 flex-col items-center gap-3 pb-4" data-order-saved>
            <div id="tailoring-order-receipt" className="min-h-0 w-full max-w-md overflow-y-auto bg-surface border border-border rounded-2xl p-5 space-y-4 text-content" dir={isRtl ? 'rtl' : 'ltr'}>
              <div className="text-center space-y-1">
                <h4 className="text-lg font-black">{tv('orders.receipt_title')}</h4>
                {savedOrder.order.order_number && (
                  <p className="text-sm font-bold text-content-muted" dir="ltr">{savedOrder.order.order_number}</p>
                )}
                {savedOrder.queuedOffline && (
                  <p className="text-sm font-bold text-warning">{t('orders.order_queued_offline_title', 'سُجِّل الطلب محلياً')}</p>
                )}
              </div>
              <dl className="text-sm space-y-1.5">
                <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('common.customer')}</dt><dd className="font-black">{savedOrder.order.customer_name}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.expected_delivery_date')}</dt><dd className="font-black" dir="ltr">{String(savedOrder.order.delivery_date || '').slice(0, 10)}</dd></div>
              </dl>
              <ul className="border-y border-border py-3 space-y-2 text-sm">
                {(savedOrder.order.items as any[] || getValues('items' as any) || []).map((item: any, idx: number) => (
                  <li key={idx} className="flex justify-between gap-3">
                    <span className="font-bold">{item.garmentType} × {item.quantity}</span>
                    <span className="font-black"><PriceDisplay amount={Number(item.price) * Number(item.quantity)} /></span>
                  </li>
                ))}
              </ul>
              <dl className="text-sm space-y-1.5">
                {Number(savedOrder.order.discount_amount) > 0 && (
                  <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.discount_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(savedOrder.order.discount_amount)} /></dd></div>
                )}
                {Number(savedOrder.order.tax_amount) > 0 && (
                  <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.vat_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(savedOrder.order.tax_amount)} /></dd></div>
                )}
                <div className="flex justify-between gap-3 text-base"><dt className="font-black">{t('orders.grand_total')}</dt><dd className="font-black"><PriceDisplay amount={Number(savedOrder.order.total_amount)} /></dd></div>
                <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.amount_paid')}</dt><dd className="font-black"><PriceDisplay amount={Number(savedOrder.order.paid_amount)} /></dd></div>
                <div className="flex justify-between gap-3"><dt className="text-content-muted font-bold">{t('orders.remaining_label')}</dt><dd className="font-black"><PriceDisplay amount={Number(savedOrder.order.total_amount) - Number(savedOrder.order.paid_amount)} /></dd></div>
              </dl>
            </div>
            {savedOrder.depositSkipped && (
              <p role="alert" className="w-full max-w-md shrink-0 text-sm font-bold text-warning bg-[var(--seen-warning-bg)] border border-warning/20 rounded-xl p-3">
                {t('orders.deposit_needs_shift_desc')}
              </p>
            )}
            <div className="flex w-full max-w-md shrink-0 flex-wrap gap-3">
              <button type="button" onClick={printReceipt} className="flex-1 min-w-[140px] bg-brand text-white py-3 rounded-xl font-bold hover:bg-brand/90 transition-colors flex items-center justify-center gap-2">
                <Printer size={18} /> {t('orders.receipt_print')}
              </button>
              <button type="button" onClick={onClose} className="flex-1 min-w-[140px] border border-border py-3 rounded-xl font-bold text-content hover:bg-surface-muted transition-colors">
                {t('common.close')}
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} className={cn('flex min-h-0 flex-1 flex-col', FIT_GAP)}>
          {topSlot}

          {/* The customer, chosen on the step before (seen-order-flow-customer-first-task.md, phase 3), then when and who. */}
          <section aria-label={t('common.customer')} data-order-strip
            className={cn(ORDER_FIT_CARD, 'grid shrink-0 items-end gap-3', wide ? 'p-2 main-640:px-3' : 'px-2', wide && (occasionOnStrip && vertical === 'womens_tailoring' ? 'grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))_minmax(0,0.8fr)]' : 'grid-cols-[minmax(0,1.3fr)_repeat(2,minmax(0,1fr))]'))}>
            <OrderCustomerCard
              customer={selectedCustomer ? { id: selectedCustomer.id, name: selectedCustomer.name, phone: selectedCustomer.phone, companyName: (selectedCustomer as any).company_name ?? selectedCustomer.companyName } : null}
              loading={isLoading || customerLookup}
              error={errors.customerId ? String(errors.customerId.message) : undefined}
              onChange={onChangeCustomer}
            />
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
                  const item = watchItems[index] || {};
                  // A service line: its name, how many and its price (wave 1).
                  if (item.serviceId) {
                    const q = Math.max(1, Math.floor(Number(item.quantity) || 1));
                    return (
                      <ServiceLineRow key={field.id} index={index} name={item.garmentType} quantity={q}
                        register={register as any}
                        onQuantity={(n) => setValue(`items.${index}.quantity` as any, Math.max(1, Math.floor(n) || 1), { shouldValidate: true, shouldDirty: true })}
                        onRemove={() => remove(index)} canRemove={fields.length > 1}
                        lineTotal={q * (Number(item.price) || 0)} />
                    );
                  }
                  const fabric = lineFabric(item);
                  // The activity's own fields for this piece, its size table, its curtain: behind «تفاصيل».
                  const ownFields = isLegacyVertical ? [] : fieldsForGarment(orderItemFields, lineTypeOf(item));
                  const sizes = vertical === 'specialty_clothing';
                  const curtain = vertical === 'furniture' && lineTypeOf(item) === CURTAIN_PIECE;
                  const filled = (v: unknown) => v !== undefined && v !== null && v !== '' && v !== false;
                  return (
                    <OrderPieceRow
                      key={field.id}
                      index={index}
                      item={item}
                      errors={(errors.items as any)?.[index]}
                      register={register as any}
                      setValue={setValue as any}
                      pieceName={pieceName(index)}
                      typePlaceholder={t(isLegacyVertical ? 'orders.item_type_placeholder' : 'orders.item_type_placeholder_generic')}
                      fabricOptions={fabricOptions}
                      fabricValue={item.fabric === EXTERNAL_FABRIC ? EXTERNAL_FABRIC : (item.fabricId || '')}
                      onFabric={(val) => {
                        const row = fabrics.find((f) => f.id === val);
                        setValue(`items.${index}.fabricId` as any, row ? row.id : '');
                        setValue(`items.${index}.fabric` as any, row ? row.name : (val === EXTERNAL_FABRIC ? EXTERNAL_FABRIC : ''), { shouldValidate: true, shouldDirty: true });
                        // A typed total belonged to the previous cloth.
                        setValue(`items.${index}.fabricManual` as any, false);
                        setValue(`items.${index}.consumedMeters` as any, 0);
                      }}
                      fabric={fabric}
                      showFabric={capabilities.fabric_consumption && fabric.hasFabric}
                      unit={unitText(fabric.contentUnit)}
                      fabricHint={estimatesFabricFromMeasurements ? t('measurements.fabric_estimate_missing') : t('orders.fabric_enter_manually', 'أدخل الأمتار المستهلكة لهذا الصنف يدوياً')}
                      labourOnly={!isLegacyVertical && item.fabric === EXTERNAL_FABRIC}
                      measure={offersLinePage ? {
                        forward: isRtl ? 'left' : 'right',
                        onOpen: () => onMeasureLine?.(index),
                        state: lineMeasureState({
                          takesMeasurements: hasBodyMeasurements,
                          hasAny: measurementRows(activeMeasurements, false, measurementSet).length > 0,
                          missing: requiredMeasurements.missing(activeMeasurements).length,
                          prefs: isLegacyVertical ? countStylePrefs(item) : 0,
                        }),
                      } : undefined}
                      detailsFilled={ownFields.filter((f) => filled(item.attributes?.[f.field_key])).length}
                      details={ownFields.length > 0 || sizes || curtain ? (
                        <>
                          <DynamicOrderItemFields index={index} fields={orderItemFields} watch={watch} setValue={setValue} />
                          {sizes && (
                            <SizeMatrixField
                              index={index}
                              value={item.attributes?.size_matrix}
                              settings={sizeSettings}
                              onChange={(matrix, total, meters) => {
                                setValue(`items.${index}.attributes.size_matrix` as any, matrix, { shouldDirty: true });
                                if (total > 0) setValue(`items.${index}.quantity` as any, total, { shouldValidate: true, shouldDirty: true });
                                // The cloth from stock follows the sizes (qty x metres each).
                                if (meters > 0 && item.fabricId) {
                                  setValue(`items.${index}.fabricManual` as any, true, { shouldDirty: true });
                                  setValue(`items.${index}.consumedMeters` as any, meters, { shouldValidate: true, shouldDirty: true });
                                }
                              }}
                            />
                          )}
                          {curtain && (
                            <CurtainCalculator
                              index={index}
                              value={item.attributes?.curtain}
                              hems={curtainHems}
                              fabricWidthCm={Number(fabrics.find((f) => f.id === item.fabricId)?.fabric_width_cm) || null}
                              onChange={(next) => setValue(`items.${index}.attributes.curtain` as any, next, { shouldDirty: true })}
                              onApplyMeters={(meters) => {
                                setValue(`items.${index}.fabricManual` as any, true, { shouldDirty: true });
                                setValue(`items.${index}.consumedMeters` as any, meters, { shouldValidate: true, shouldDirty: true });
                              }}
                            />
                          )}
                        </>
                      ) : null}
                      canRemove={fields.length > 1}
                      onRemove={() => remove(index)}
                    />
                  );
                })}
                {!wide && <div className="flex flex-wrap items-center justify-end gap-2" data-order-line-tools>{lineTools}</div>}
              </div>
            </section>

            {/* When, the money, and the notes and photos. */}
            <div data-layout-column data-order-side hidden={!wide && tab !== 'pay'} className={cn('flex min-h-0 min-w-0 flex-col overflow-y-auto', FIT_GAP)}>
              {!wide && <div className="grid shrink-0 grid-cols-2 gap-2" data-order-when>{when}</div>}
              <OrderMoneyCard
                totals={totals}
                tax={tax}
                offers={orderOffers.offers}
                onToggleOffer={orderOffers.toggle}
                canDiscount={canDiscount}
                register={register as any}
                paymentMethod={watch('paymentMethod' as any)}
                onPaymentMethod={(id) => setValue('paymentMethod' as any, id)}
                paidAmount={paidAmount}
                tight={!roomy}
                dense={dense}
              />
              {wide && extras('row')}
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
            <button type="button" onClick={onCancel} className="min-h-12 shrink-0 rounded-xl px-3 main-640:px-6 text-sm main-640:text-base font-bold text-content-muted hover:bg-surface-muted hover:text-content">
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || imagesBusy}
              className="min-h-12 shrink-0 rounded-xl bg-brand px-5 main-640:px-10 text-sm main-640:text-base font-bold text-white shadow-lg shadow-brand/20 hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {imagesBusy ? t('orders.images.waiting_upload') : isSubmitting ? t('orders.saving') : t('orders.confirm_create_order')}
            </button>
          </div>
        </form>
        )}
      </section>

      {!savedOrder && (
        <>
          <OrderNotesWindow open={extra === 'notes'} onClose={() => setExtra(null)} register={register as any}
            onVoice={voiceSupported ? (text) => setValue('notes' as any, [getValues('notes' as any), text].filter(Boolean).join(' '), { shouldDirty: true }) : undefined} />
          <OrderImagesWindow open={extra === 'images'} onClose={() => setExtra(null)}
            tenantId={tenantId}
            orderId={orderIdRef.current}
            value={images}
            onChange={(next) => setValue('images' as any, next, { shouldDirty: true })}
            onBusyChange={setImagesBusy}
            onUploaded={(path) => { sessionUploadsRef.current.push(path); }}
          />
          <OrderWindow open={extra === 'occasion'} onClose={() => setExtra(null)} title={t('orders.fit.occasion')} name="occasion">{occasion(false)}</OrderWindow>
        </>
      )}
      <OrderTailorWindow open={isAddingTailor} onClose={() => setIsAddingTailor(false)} tailors={tailors} onReload={reloadTailors} onChoose={chooseTailor} tenantId={tenantId} currentStaffEmail={currentStaff?.email} />
      {measuring && selectedCustomer && measuredItem && measureLine !== null && (
        <OrderLineMeasurePage
          title={t('orders.line_page.title', { piece: pieceName(measureLine) })}
          customer={{ id: selectedCustomer.id, name: selectedCustomer.name, measurements: selectedCustomer.measurements }}
          line={measuredItem}
          set={capabilities.body_measurements}
          showMeasurements={hasBodyMeasurements}
          showStyles={isLegacyVertical}
          measurementUnit={measurementUnit}
          fabricEstimateSettings={fabricEstimateSettings}
          fabricWidthCm={Number(fabrics.find((f) => f.id === measuredItem.fabricId)?.fabric_width_cm) || null}
          onDone={(result) => {
            Object.entries(result.line).forEach(([key, value]) => setValue(`items.${measureLine}.${key}` as any, value, { shouldDirty: true }));
            const saved = result.measurements;
            if (saved) setCustomers((prev) => prev.map((c) => (c.id === selectedCustomer.id ? { ...c, measurements: saved } : c)));
            onMeasureLine?.(null);
          }}
          onCancel={() => onMeasureLine?.(null)}
        />
      )}
    </>
  );
}
