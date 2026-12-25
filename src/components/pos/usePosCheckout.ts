import React from 'react';
import { b2bSaleProblem, EMPTY_B2B, saleBuyerName, type B2BData } from './b2bBuyer';
import { flushSync } from 'react-dom';
import type { Customer, OrderItem, OrderStatus } from '../../types';
import type { PosPayWay } from './usePosPayment';
import { wayAndParts } from '../../utils/splitPayment';
import { supabase } from '../../lib/supabase/client';
import { saleTimestamp, takeOfflineNumber, topUpOfflineNumbers } from '../../lib/offline/offlineNumbers';
import { enqueuePosSale, decidePosSaleFailureAction, SALE_TIMEOUT_MS } from '../../lib/offline/outbox';
import { generateOrderNumber } from '../../lib/utils';
import { hasValidTaxSettings } from '../../utils/b2bHelper';
import { notifyNewOrderForStaff } from '../../utils/orderNotify';
import { submitZatcaInvoice } from '../../utils/zatcaSubmit';
import { generateZatcaQR } from '../../lib/zatca';
import { measurementText, unitLabelKey, type MeasurementUnit } from '../../utils/measurementUnits';
import { measurementRows } from '../../constants/measurementFields';
import type { InvoiceData } from '../printing/InvoiceReceipt';
import { isAutoPrintOn } from './autoPrint';
import { buildPosSalePayload } from './buildPosSalePayload';
import type { usePosOffers } from './usePosOffers';
import { celebrate } from '../celebrate/celebrate';

/*
 * seen-split-large-files-task.md, wave D: the till's checkout, moved out of
 * POS.tsx as it was. POS still owns every piece of state; it hands them in
 * each render, and gets back the same handleCheckout it used to define.
 * Guarded by buildPosSalePayload.test.ts and golden path 02.
 */

// Body measurements live on the Customer record (not per order item), so a
// custom-garment item's printed measurement table is the selected
// customer's own measurements at checkout time -- only for 'custom' items,
// and only the fields that are actually filled in.
function buildInvoiceMeasurements(
  item: { type?: string },
  customer: Customer | null,
  t: (key: string) => string,
  measurementUnit: MeasurementUnit,
  set: 'thobe' | 'womens' = 'thobe'
): { label: string; value: string | number }[] | undefined {
  if (item.type !== 'custom' || !customer?.measurements) return undefined;
  // A women's shop's receipt never carries the measurements (seen-open-verticals-task.md, question 6).
  if (set === 'womens') return undefined;
  // The customer's receipt: values only, never the tailor's notes.
  const list = measurementRows(customer.measurements, false, set).filter((row) => row.value > 0).map((row) => ({
    label: row.label ?? t(row.labelKey),
    value: measurementText(row.value, measurementUnit, t(unitLabelKey(measurementUnit))),
  }));
  return list.length > 0 ? list : undefined;
}

export interface PosCheckoutDeps {
  isSubmittingRef: React.MutableRefObject<boolean>;
  loading: boolean;
  setLoading: (v: boolean) => void;
  cart: OrderItem[];
  setCart: (v: OrderItem[]) => void;
  t: any;
  toastError: (...args: any[]) => void;
  toastSuccess: (...args: any[]) => void;
  toastWarning: (...args: any[]) => void;
  handleError: (...args: any[]) => void;
  alertModal: (opts: any) => Promise<unknown>;
  router: { refresh: () => void };
  isServiceItem: (itemId?: string) => boolean;
  variantStock: Record<string, number>;
  branchStock: Record<string, number>;
  isB2B: boolean;
  setIsB2B: (v: boolean) => void;
  b2bData: B2BData;
  setB2bData: (v: B2BData) => void;
  /** «أكمل بيانات المنشأة» (seen-b2b-tax-invoice-official-task.md, Q2). */
  setIsB2bModalOpen: (v: boolean) => void;
  taxSettingsUnavailable: boolean;
  isTaxEnabled: boolean;
  taxSettings: any;
  selectedCustomer: Customer | null;
  setSelectedCustomer: (v: Customer | null) => void;
  customerUnpaidBalance: number;
  paymentMethod: PosPayWay;
  paidAmount: number;
  /** «نقدي + شبكة»: the cash part of what is paid now (seen-split-payment-task.md, phase 3). */
  paidCash?: number;
  setPaidAmount: (v: number) => void;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  posOffers: ReturnType<typeof usePosOffers<OrderItem>>;
  currentStaff: { name?: string } | null | undefined;
  tenantId: string;
  shiftId: string | undefined;
  totalAmount: number;
  subTotalAmount: number;
  taxAmount: number;
  calculatedDiscountAmount: number;
  setCompletedOrder: (v: any) => void;
  hasBodyMeasurements: boolean;
  measurementUnit: MeasurementUnit;
  capabilities: { body_measurements?: string | null };
  fetchCashDrawerBalance: () => Promise<void>;
  getInvoiceData: () => InvoiceData | null;
}

export function usePosCheckout({
  isSubmittingRef,
  loading,
  setLoading,
  cart,
  setCart,
  t,
  toastError,
  toastSuccess,
  toastWarning,
  handleError,
  alertModal,
  router,
  isServiceItem,
  variantStock,
  branchStock,
  isB2B,
  setIsB2B,
  b2bData,
  setB2bData,
  setIsB2bModalOpen,
  taxSettingsUnavailable,
  isTaxEnabled,
  taxSettings,
  selectedCustomer,
  setSelectedCustomer,
  customerUnpaidBalance,
  paymentMethod,
  paidAmount,
  paidCash = 0,
  setPaidAmount,
  discountType,
  discountValue,
  posOffers,
  currentStaff,
  tenantId,
  shiftId,
  totalAmount,
  subTotalAmount,
  taxAmount,
  calculatedDiscountAmount,
  setCompletedOrder,
  hasBodyMeasurements,
  measurementUnit,
  capabilities,
  fetchCashDrawerBalance,
  getInvoiceData,
}: PosCheckoutDeps) {
  const handleCheckout = async () => {
    // Real synchronous re-entrancy guard (see isSubmittingRef's own comment
    // above) -- must be the first thing this function does, before any
    // other check or async work.
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
    if (loading) return;
    if (cart.length === 0) {
      toastError(t('pos.empty_cart'), t('pos.add_products_to_checkout'));
      return;
    }

    // Verify stock before checkout for ready_made items
    for (const item of cart) {
      if (item.type === 'ready_made' && item.itemId) {
        const availableStock = isServiceItem(item.itemId) ? Infinity : item.variantId ? (variantStock[item.variantId] || 0) : (branchStock[item.itemId] || 0);
        if (item.quantity > availableStock) {
          toastError(t('pos.insufficient_stock_checkout'), `${item.name} (${t('inventory.available')}: ${availableStock})`);
          return;
        }
      }
    }

    setLoading(true);
    try {
      const hasCustom = cart.some(i => i.type === 'custom');
      const hasReadyMade = cart.some(i => i.type === 'ready_made');
      
      let orderStatus: OrderStatus | 'partial_delivered' = 'delivered';
      if (hasCustom && hasReadyMade) {
        orderStatus = 'partial_delivered';
      } else if (hasCustom) {
        orderStatus = 'measurements_taken';
      }

      const orderNumber = generateOrderNumber();
      let qrCodeBase64 = "";
      
      let invoiceType = 'simplified_b2c';
      const b2bCompanyName = isB2B ? b2bData.companyName : '';
      const b2bTRN = isB2B ? b2bData.trn : '';
      
      if (isB2B) {
         // seen-b2b-tax-invoice-official-task.md, Q2 and Q5: a missing or wrong piece opens
         // «أكمل بيانات المنشأة» (with «أصدر فاتورة مبسطة بدلها») instead of sending the sale.
         if (b2bSaleProblem(taxSettings?.trn, b2bData)) {
             setIsB2bModalOpen(true);
             setLoading(false);
             return;
         }
         invoiceType = 'standard_b2b';
      }

      // ZATCA Phase 0 (seen-zatca-readiness-task.md): this used to fall
      // back to a placeholder trade name/TRN ("مؤسسة وضوح الشاملة" --
      // literally a leftover from the "wdooh" template this app was built
      // on -- and TRN 300000000000003) whenever a tenant hadn't filled in
      // real tax settings yet, silently printing a fake business name and
      // tax number on a real customer-facing tax invoice with no warning.
      // Blocked outright now instead: no invoice may be issued under a
      // fabricated identity.
      //
      // Only enforced when tax invoicing is actually enabled (isTaxEnabled)
      // or the sale itself is marked B2B (a standard tax invoice always
      // needs the seller's own TRN, regardless of the tenant-wide toggle).
      // A merchant who hasn't turned isTaxEnabled on (the default) has no
      // TRN/legal-name fields in Settings at all, so this used to block
      // every sale, plain B2C included, with no way out of the app's own UI
      // (found live via /qa-test on staging: 2026-09-20).
      // P3.1 / RELIABILITY-11: never sell without VAT because the settings
      // could not be loaded (offline, nothing kept on this device yet).
      if (taxSettingsUnavailable) {
        toastError(
          t('pos.tax_settings_offline_title', 'تعذّر تحميل إعدادات الضريبة'),
          t('pos.tax_settings_offline_desc', 'اتصل بالإنترنت مرة واحدة ليحفظ الجهاز إعدادات الضريبة، ثم يمكنك البيع بدون إنترنت.')
        );
        setLoading(false);
        return;
      }

      if ((isTaxEnabled || isB2B) && !hasValidTaxSettings(taxSettings)) {
        toastError(
          t('pos.tax_settings_required_title', 'أكمل إعدادات الضريبة أولاً'),
          t('pos.tax_settings_required_desc', 'يجب إدخال الاسم التجاري في الإعدادات قبل إصدار أي فاتورة.')
        );
        setLoading(false);
        return;
      }

      // P3.2: whole seconds, the way the server writes the time into the QR.
      const timestamp = saleTimestamp();
      const sellerName = taxSettings?.legalName;
      const trn = taxSettings?.trn;

      // seen-cto-sprint1-financial-engine-task.md (POS-01): the QR used to
      // be built here from totalAmount/taxAmount computed in THIS browser,
      // before create_pos_sale ever ran -- exactly the "browser is the
      // source of truth" pattern this fix closes. The real QR (built from
      // the server's own authoritative total/tax, with the real seller
      // name/TRN read from the tenant row, not whatever this tab had
      // loaded) now comes back from create_pos_sale itself once the sale
      // succeeds (see saleResult.qr_code below). This client-side
      // generateZatcaQR() call only remains as a last-resort placeholder
      // for the OFFLINE-QUEUED path, where no server round-trip has
      // happened yet to get a real one from.
      const isUuid = (val: string | undefined | null) =>
        val ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val) : false;

      const customerId = (selectedCustomer?.id && isUuid(selectedCustomer.id)) ? selectedCustomer.id : null;
      const customerName = saleBuyerName(selectedCustomer?.name, isB2B, b2bData.companyName); // a business sale is to the company (INV-165 read «عميل نقدي»)
      let invoiceNumber = `INV-${orderNumber}`;

      /* --------------------------------------------------------------------
         Was: 6 separate writes with no shared transaction (orders ->
         order_items -> order_history -> tax_invoices -> audit log -> a
         per-item stock deduction loop whose failures were only
         console.error'd). Any interruption mid-sequence left an order with
         no items, no invoice, or silently un-deducted stock.

         One atomic, idempotent RPC instead (seen-offline-sync-architecture
         -task.md Phase 0) -- operationId doubles as the new order's id, so
         a retried submission after a dropped connection can never create
         the sale twice, and any failure (including insufficient stock)
         rolls back the whole sale instead of leaving it half-written.
         -------------------------------------------------------------------- */
      // A customer's credit limit (seen-open-verticals-task.md, wave 1): a warning, not a block --
      // what this sale leaves unpaid plus what they already owe, past the limit.
      const creditLimit = Number((selectedCustomer as any)?.credit_limit);
      const leftUnpaid = Math.max(0, Number(totalAmount) - (Number(paidAmount) || 0));
      if (creditLimit > 0 && leftUnpaid > 0 && customerUnpaidBalance + leftUnpaid > creditLimit) {
        toastError(t('customers.credit_limit_exceeded', { limit: creditLimit.toFixed(2) }));
      }

      const operationId = globalThis.crypto.randomUUID();
      // «نقدي + شبكة»: the larger part's way and both parts; any other way as it is (seen-split-payment-task.md, phase 3).
      const pay = wayAndParts(paymentMethod, Number(paidAmount) || 0, paidCash);

      const salePayload = buildPosSalePayload(
        cart,
        { customerId, customerName },
        { paymentMethod: pay.method, paidAmount, paymentParts: pay.parts, discountType, discountValue },
        { operationId, shiftId, orderStatus, timestamp, isB2B, b2bCompanyName, b2bTRN, b2bCr: b2bData.crNumber, b2bAddress: b2bData.address, invoiceType, excludedOffers: posOffers.excluded, createdBy: currentStaff?.name },
      );

      let queuedOffline = false;
      // P3.2: offline with no reserved number left -- a provisional receipt, not a tax invoice.
      let provisionalReceipt = false;

      // Wrapped in its own try/catch: postgrest-js normally resolves with
      // {error} even on a network failure, but that's an implementation
      // detail of the library, not a guarantee -- a thrown exception here
      // must reach the exact same isNetworkFailure/enqueuePosSale fallback
      // below instead of skipping straight to the outer catch, which
      // previously showed a generic "connection failed" toast with no
      // print and nothing queued.
      let saleResult: any = null;
      let saleError: any = null;
      try {
        // P3.3 / RELIABILITY-10: a slow or stuck server is treated as offline after
        // 15 seconds -- the sale goes to the queue (create_pos_sale is idempotent).
        const res = await supabase.rpc('create_pos_sale', salePayload).abortSignal(AbortSignal.timeout(SALE_TIMEOUT_MS));
        saleResult = res.data;
        saleError = res.error ? Object.assign(res.error, { status: res.status }) : null;
      } catch (rpcThrow) {
        saleError = rpcThrow;
      }

      if (saleError) {
        const failureAction = decidePosSaleFailureAction(saleError, isB2B);
        if (failureAction.kind === 'rethrow') throw saleError;
        if (failureAction.kind === 'b2b_offline_blocked') {
          throw new Error(t('pos.b2b_requires_connection', 'الفواتير الضريبية القياسية (B2B) تتطلب اتصالاً حياً بالإنترنت — لا يمكن إصدارها أوفلاين.'));
        }
        // P3.2 / RELIABILITY-02: the number and the time printed are the ones
        // the server keeps (a slot reserved for this device, and sold_at).
        const reserved = tenantId ? takeOfflineNumber(tenantId) : null;
        await enqueuePosSale(operationId, {
          ...salePayload,
          p_order: {
            ...salePayload.p_order,
            sold_at: timestamp,
            ...(reserved ? { offline_number: { block_id: reserved.block_id, slot: reserved.slot } } : {}),
          },
        });
        queuedOffline = true;
        provisionalReceipt = !reserved;
        if (reserved) invoiceNumber = `INV-${reserved.invoiceNumber}`;
        // No server round-trip has happened yet to get a real QR/total
        // from (see the finalTotal/finalTaxAmount fallback below) -- this
        // is a best-effort estimate from this tab's own cart math purely
        // so the printed receipt isn't blank while offline; the real
        // numbers (and tax reporting) only exist once the queue replays.
        qrCodeBase64 = (isTaxEnabled || isB2B) && !provisionalReceipt
          ? generateZatcaQR(sellerName, trn, timestamp, totalAmount.toFixed(2), taxAmount.toFixed(2))
          : '';
      }

      // «مبروك» the shop's first sale (seen-first-time-celebrations-task.md); a queued one, when it syncs.
      if (!queuedOffline) void celebrate(['first_sale', 'first_payment']);
      const newOrder = { id: operationId };
      // Only available when the sale actually reached the server (not
      // queued offline) -- create_pos_sale returns the order's real
      // tracking_token (seen-whatsapp-instant-send-task.md follow-up:
      // needed for the WhatsApp invoice link, /track/:token -- the public,
      // no-auth customer tracking page, not the nonexistent /order/:id
      // this used to build).
      const trackingToken: string | undefined = !queuedOffline ? saleResult?.tracking_token : undefined;

      // seen-cto-sprint1-financial-engine-task.md (POS-01): once the sale
      // actually reached the server, print/show the numbers IT computed
      // (catalog prices, role-capped discount, real VAT) -- never the
      // client's own pre-submit estimate, which may differ (e.g. a
      // discount the cashier typed got capped by their role). The
      // client-computed totals remain the fallback only for a sale that
      // got queued offline, where no server round-trip has happened yet
      // to get real numbers from -- that receipt is necessarily a
      // best-effort estimate until the queue replays.
      const finalTotal = !queuedOffline && saleResult ? Number(saleResult.total_amount) : totalAmount;
      const finalSubtotal = !queuedOffline && saleResult ? Number(saleResult.subtotal) : subTotalAmount;
      const finalTaxAmount = !queuedOffline && saleResult ? Number(saleResult.tax_amount) : taxAmount;
      const finalDiscountAmount = !queuedOffline && saleResult ? Number(saleResult.discount_amount) : calculatedDiscountAmount;
      if (!queuedOffline && posOffers.differs(saleResult)) toastWarning(t('offers_ui.server_differs'));
      if (!queuedOffline && saleResult) {
        invoiceNumber = saleResult.invoice_number || invoiceNumber;
        qrCodeBase64 = saleResult.qr_code || '';
      }
      // مراجعة-الفريق-التقني-الكامل-2026-10-19.md (امتثال، حرجة): كان رفض
      // زاتكا لفاتورة B2B يُكتشَف بعد فوات الأوان -- toast عابر بعد أن
      // الكاشير رأى شاشة "تم بنجاح" وربما سلّم الفاتورة للعميل فعلاً. زاتكا
      // نفسها تتطلب Clearance متزامنة لفواتير B2B تحديداً (بعكس Reporting
      // غير المتزامنة خلال 24 ساعة لفواتير B2C) -- فالانتظار هنا قبل
      // اعتبار البيع مكتملاً هو السلوك الصحيح تقنياً، لا مجرد تشديد. هذا
      // لا يُلغي البيع/خصم المخزون المُلتزَم بهما فعلاً داخل create_pos_sale
      // (لا توجد بعد RPC عكس/إلغاء مخصّصة لذلك)، لكنه يمنع ظهور الأمر وكأنه
      // اكتمل بنجاح ضريبياً بينما زاتكا رفضته فعلياً -- الكاشير يرى تنبيهاً
      // حاجباً (alertModal) يجب إقراره صراحة قبل المتابعة، لا toast عابر.
      let zatcaRejected = false;
      if (!queuedOffline) {
        void notifyNewOrderForStaff(newOrder.id);
        if (tenantId) void topUpOfflineNumbers(tenantId);
        if (isB2B) {
          // loading (مضبوطة true بالفعل أعلى الدالة) تبقى كما هي خلال هذا
          // الانتظار -- زر الدفع يبقى معطَّلاً/بحالة تحميل، لا حاجة لحالة نص جديدة.
          const zatcaResult = await submitZatcaInvoice(newOrder.id, isB2B);
          if (zatcaResult.status === 'rejected') {
            zatcaRejected = true;
            await alertModal({
              title: t('pos.zatca_clearance_rejected_title', 'رفضت زاتكا الفاتورة'),
              description: t('pos.zatca_clearance_rejected_desc', 'تم تسجيل البيع والمخزون محلياً، لكن زاتكا رفضت اعتماد الفاتورة الضريبية. هذا البيع يحتاج مراجعة يدوية فورية من سجل الفواتير الضريبية -- لا تُسلِّم هذه الفاتورة للعميل كفاتورة ضريبية سارية.',
              ),
              danger: true,
            });
          }
        } else {
          // B2C: Reporting غير متزامنة خلال 24 ساعة حسب مواصفة زاتكا نفسها
          // -- الانتظار هنا غير مطلوب ولا مبرَّر، يبقى "أرسل ولا تنتظر" كما كان.
          void submitZatcaInvoice(newOrder.id, isB2B);
        }
      }

      setCart([]);
      setSelectedCustomer(null);
      setIsB2B(false);
      setB2bData(EMPTY_B2B);
      setPaidAmount(0);
      setCompletedOrder({
         id: newOrder.id,
         trackingToken,
         invoiceNumber,
         invoiceType,
         // The receipt prints both ways for a sale paid in parts («نقدي + شبكة خارجية»).
         paymentMethod: pay.parts ? 'split' : pay.method,
         total: finalTotal, subTotal: finalSubtotal,
         taxAmount: finalTaxAmount,
         discountAmount: finalDiscountAmount, offers: posOffers.receiptOffers(queuedOffline ? null : saleResult),
         // Was absent entirely -- the printed receipt (invoiceData below)
         // had no way to know this sale was a partial payment, so it always
         // showed the full grand total as "paid" with nothing remaining,
         // even though paidAmount was already tracked in POS state and
         // already sent to the server (paid_amount in handleCheckout above).
         paidAmount: Number(paidAmount) >= 0 ? Number(paidAmount) : 0,
         customerName,
         customerPhone: selectedCustomer?.phone,
         customerVat: b2bTRN,
         customerCr: isB2B ? b2bData.crNumber : undefined, customerAddress: isB2B ? b2bData.address : undefined,
         items: posOffers.pricedCart.map(item => ({
           name: item.name || item.garmentType || 'منتج مخصص',
           quantity: item.quantity, offerDiscount: item.offerDiscount,
           // «2.5 م × السعر» for a line sold by length (Phase 5).
           quantityUnit: (item as any).isLength ? t('pos.unit_meter_short', 'م') : undefined,
           price: item.price,
           // Was dropped here -- every printed receipt line item rendered
           // as if it were VAT-inclusive regardless of how this product is
           // actually configured (ProductFormFields.tsx lets a product be
           // exclusive or exempt too).
           taxType: item.taxType,
           measurements: hasBodyMeasurements ? buildInvoiceMeasurements(item, selectedCustomer, t, measurementUnit, capabilities.body_measurements === 'womens' ? 'womens' : 'thobe') : undefined
         })),
         qrCode: qrCodeBase64,
         issuedAt: timestamp,
         provisional: provisionalReceipt,
      });
      try {
        await fetchCashDrawerBalance();
      } catch (err) {
        console.error('Failed to trigger fetchCashDrawerBalance after order:', err);
      }
      if (!queuedOffline) {
        router.refresh();
      }
      if (queuedOffline) {
        toastSuccess(
          t('pos.sale_queued_offline_title', 'سُجِّلت الفاتورة محلياً'),
          provisionalReceipt
            ? t('pos.sale_queued_provisional_desc', 'طُبع إيصال مؤقت (لا توجد أرقام فواتير محجوزة على هذا الجهاز). تصدر الفاتورة الضريبية فور عودة الإنترنت.')
            : t('pos.sale_queued_offline_desc', 'لا يوجد اتصال حالياً — ستُرسَل تلقائياً للخادم فور عودة الإنترنت.')
        );
      } else if (zatcaRejected) {
        // alertModal الحاجبة أعلى الدالة أبلغت الكاشير صراحة بالفعل -- toast
        // "تم بنجاح" هنا سيناقض تلك الرسالة مباشرة، فلا داعي له إطلاقاً.
      } else if (saleResult?.stock_conflicts > 0) {
        /* Phase 4: a stock deduction lost the race against another
           (likely offline) device selling the same item -- the sale
           itself still succeeded and must not be hidden as a failure,
           but the cashier needs to know a line needs manual stock
           reconciliation. */
        toastError(
          t('pos.stock_conflict_title', 'الفاتورة صدرت، لكن يوجد تعارض مخزون'),
          t('pos.stock_conflict_desc', 'صنف واحد أو أكثر بِيع أكثر من المتاح فعلياً (على الأرجح جهاز آخر باع نفس القطعة). راجع المخزون يدوياً.')
        );
      } else {
        toastSuccess(t('pos.tax_invoice_issued'));
      }

      // Read now: the setting may have changed in Settings since the POS opened.
      if (isAutoPrintOn() && !zatcaRejected) {
        flushSync(() => {
          // ensure state is flushed before printing
        });
        setTimeout(async () => {
          try {
            const { printElementDetailed, getConfiguredPaperSize } = await import('../../utils/printManager');
            // الفاتورة الضريبية الكاملة (B2B) تُطبع على ورق A4، أما إيصال الكاشير
            // فيتبع إعداد الطابعة إن وُجد، وإلا مقاس الورق في تخطيط الفاتورة
            // (lib/invoiceLayout.ts paperSizeFromLayout).
            const paperSize =
              getInvoiceData()?.invoiceType === 'standard_b2b' ? 'A4' : getConfiguredPaperSize('80mm');

            const res = await printElementDetailed('pos-invoice-print-area', {
              paperSize,
              title: t('pos.cashier_invoice_print_title'),
            });
            if (!res.ok) {
              console.error('Print failed in POS:', res.message);
              toastError(res);
            }
          } catch (printErr) {
            console.error('Print error in POS:', printErr);
            window.print();
          }
        }, 250);
      }
    } catch (error) {
      console.error('Checkout error:', error);
      handleError(error as any, t('pos.checkout_failed'));
    } finally {
      setLoading(false);
    }
    } finally {
      isSubmittingRef.current = false;
    }
  };
  return handleCheckout;
}
