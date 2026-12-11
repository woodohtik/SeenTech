import { posLinePrice } from '../utils/posLinePrice'; import { Link, useNavigate } from 'react-router-dom';
import { usePosLengthStep } from '../hooks/usePosLengthStep';
import { ThermalInvoice, StandardInvoice, InvoiceData } from "./printing/InvoiceReceipt";
import { useUnsavedWork } from '../lib/unsavedWork';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { formatSaudiPhone } from '../utils/phoneUtils';
import { fuzzyIncludes } from '../utils/fuzzySearch';
import { Search, ShoppingCart, Package, Barcode, X, Ruler, Zap, LayoutGrid, List, Keyboard } from 'lucide-react';
import { supabase } from '../lib/supabase/client';
import { resolveTaxSettings } from '../utils/taxSettings';
import { cachedOpenShift, cachedTaxSettings, rememberTaxSettings } from '../lib/offline/posOfflineState';
import { topUpOfflineNumbers } from '../lib/offline/offlineNumbers';
import { refreshCustomersCache, refreshInventoryCache, refreshBranchStockCache, getCachedCustomers, getCachedInventory, getCachedBranchStock, getCachedVariantStock } from '../lib/offline/cacheSync';
import { getLastKnown, saveLastKnown } from '../lib/offline/lastKnownCache';
import { isNetworkFailure } from '../lib/offline/outbox';
import { handleError, OperationType, getFriendlyErrorMessage } from '../lib/appErrors';
import { Transition, Dialog } from '@headlessui/react';
import { Customer, InventoryItem, OrderItem, Order, PaymentMethod, ProductVariant, TaxInvoice, Tenant } from '../types';
import { fetchTaxInvoiceForOrder, issueTaxInvoiceForOrder } from '../services/taxInvoiceService';
import { cn } from '../lib/utils';
import { SmartSelect } from './ui/SmartSelect';
import { IconInput } from './ui/IconInput';
import { VoiceMicButton } from './ui/VoiceMicButton';
import { isSpeechRecognitionSupported } from '../hooks/useSpeechRecognition';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { PriceDisplay } from './PriceDisplay';
import { decodeInventoryDescription } from '../utils/b2bHelper';
import { computeCartTotals } from '../utils/cartTotals';
import { QRCodeSVG } from 'qrcode.react';
import { useStaff } from '../contexts/StaffContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { newOrderPath } from './orders/NewOrderPage'; import { clearPosResume, readPosResume, savePosResume, type PosResume } from './pos/posResume';
import Branding from './Branding';
import { shareOrDownloadInvoicePDF } from '../utils/pdfGenerator';
import { openWhatsApp, whatsappMessage } from '../utils/whatsapp';
import { buildPosInvoiceData } from './pos/posInvoiceData';
import { useSaleBranchName } from './pos/useSaleBranchName';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import { useRouter, useRefreshCounter } from '../hooks/useRouter';
import { useTranslation } from 'react-i18next';
import ScannerModal from './ScannerModal';
import WhatsAppPhoneModal from './ui/WhatsAppPhoneModal';
import VariantPickerModal from './ui/VariantPickerModal';

import { isRtlLang } from '../lib/direction';
import { useMeasurementUnit } from '../hooks/useMeasurementUnit';
import { measurementSetFor } from '../constants/measurementFields';
import { isLengthItem } from '../utils/itemUnits';
import { isOrdersModuleOn } from '../services/verticalService';
import { useVerticalTerms } from '../hooks/useVerticalTerms';
import { firstLengthQuantity, roundMeters, stepMeters, toMeters, type LengthUnit } from '../utils/lengthSale';
import { useVerticalConfig } from '../hooks/useVerticalConfig';
import { useTenantCategoryPicker } from '../hooks/useTenantCategoryPicker';
import { LEGACY_INVENTORY_CATEGORY_SEED } from '../services/categoryService';
import { ownMessageOr } from '../lib/userFacingError';
import ShortcutsHelpModal from './pos/ShortcutsHelpModal';
import B2BDataModal from './pos/B2BDataModal'; import { EMPTY_B2B, type B2BData } from './pos/b2bBuyer';
import CashDrawerDetails from './pos/CashDrawerDetails';
import SettledOrdersSummary from './pos/SettledOrdersSummary';
import { FallbackPaymentReceipt } from './pos/fallbackPaymentReceipt';
import FallbackReceiptModal from './pos/FallbackReceiptModal';
import { DebtOrderSummary } from './pos/debtOrderSummary';
import DebtSettleModal from './pos/DebtSettleModal';
import { loadDebtOrders, payDebtOrder } from './pos/debtSettle';
import PosPaymentSheet from './pos/PosPaymentSheet';
import PosProductList from './pos/PosProductList';
import PosProductGrid from './pos/PosProductGrid';
import PosCartPanel from './pos/PosCartPanel';
import { usePosOffers } from './pos/usePosOffers';
import { usePosCheckout } from './pos/usePosCheckout';
const isUuidLike = (val: string | undefined | null) =>
  val ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val) : false;

export default function POS({ tenantId, shiftId }: { tenantId: string, shiftId?: string }) {
  const router = useRouter();
  const refreshCounter = useRefreshCounter();
  // P3.4 / RELIABILITY-15: bumped when the live updates were cut off and came back.
  const [resyncTick, setResyncTick] = useState(0);
  const bumpResync = useCallback(() => setResyncTick((n) => n + 1), []);
  const { error: toastError, success: toastSuccess, warning: toastWarning, handleError } = useToast();
  const { confirm, alertModal } = useConfirm();
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const measurementUnit = useMeasurementUnit(tenantId);
  // Unsupported browsers render VoiceMicButton as null -- without this
  // gate, IconInput's endIcon array would still include the (now-empty)
  // mic wrapper span, showing a blank bordered icon box next to the scan
  // button where none existed before voice input.
  const voiceSupported = isSpeechRecognitionSupported();
  // prefers-reduced-motion: skip the slide/spring enter animation and jump
  // straight to the resting state for every drawer/sheet below.
  const shouldReduceMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  // What the cashier had in progress before «طلب تفصيل جديد» (its own page now) comes back (seen-order-page-no-scroll-task.md).
  const resumeRef = React.useRef<PosResume<OrderItem, Customer> | null | undefined>(undefined);
  if (resumeRef.current === undefined) resumeRef.current = readPosResume<OrderItem, Customer>(tenantId);
  useEffect(() => { clearPosResume(); }, []);
  const [cart, setCart] = useState<OrderItem[]>(() => resumeRef.current?.cart ?? []);
  // A cart in progress holds off an update until the sale is done (seen-update-delivery-fix-task.md 3.1).
  useUnsavedWork('pos-cart', cart.length > 0);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(() => resumeRef.current?.customer ?? null);
  // seen-open-verticals-task.md, wave 1: a wholesale customer chosen after the
  // lines were added -- the catalog lines take the price the server will charge.
  useEffect(() => {
    setCart((prev) => {
      let changed = false;
      const next = prev.map((line) => {
        if (line.type !== 'ready_made' || !line.itemId) return line;
        const item = inventory.find((i) => i.id === line.itemId);
        if (!item) return line;
        const variant = line.variantId ? (itemVariants[line.itemId] || []).find((v) => v.id === line.variantId) : undefined;
        const price = posLinePrice(item as any, variant, selectedCustomer as any);
        if (price === line.price) return line;
        changed = true;
        return { ...line, price };
      });
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer?.id]);
  const [customerUnpaidBalance, setCustomerUnpaidBalance] = useState<number>(0);
  // seen-pos-debt-settlement: standalone debt breakdown/settlement, separate
  // from the new-sale checkout modal -- reachable even with an empty cart.
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [debtOrders, setDebtOrders] = useState<DebtOrderSummary[]>([]);
  const [debtOrdersLoading, setDebtOrdersLoading] = useState(false);
  const [debtPayAmounts, setDebtPayAmounts] = useState<Record<string, number>>({});
  const [settlingOrderId, setSettlingOrderId] = useState<string | null>(null);
  const [isSettlingAllDebt, setIsSettlingAllDebt] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<{ invoice: TaxInvoice; tenant: Tenant } | null>(null);
  const [settledOrdersSummary, setSettledOrdersSummary] = useState<{ orderNumber: number; orderId: string; amountPaid: number }[] | null>(null);
  const [fallbackReceipt, setFallbackReceipt] = useState<FallbackPaymentReceipt | null>(null);
  const [isIssuingInvoice, setIsIssuingInvoice] = useState(false);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [branchStock, setBranchStock] = useState<Record<string, number>>({});
  // seen-ux-fixes-batch-task.md item 10 -- stock of each variant row (keyed
  // by variantId) for the cashier's current branch, kept separate from
  // branchStock above (which now only ever reflects the base, no-variant
  // row -- see the fetch/realtime filters below).
  const [variantStock, setVariantStock] = useState<Record<string, number>>({});
  const [itemVariants, setItemVariants] = useState<Record<string, ProductVariant[]>>({});
  const [variantPickerItem, setVariantPickerItem] = useState<InventoryItem | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidAmount, setPaidAmount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [isB2B, setIsB2B] = useState(false);
  const [b2bData, setB2bData] = useState<B2BData>(EMPTY_B2B); // seen-b2b-tax-invoice-official-task.md
  const [isB2bModalOpen, setIsB2bModalOpen] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any>(null);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
  const [showCartOnMobile, setShowCartOnMobile] = useState(false);
  const { currentStaff } = useStaff();
  const { user: currentAuthUser } = useAuth();
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const [taxSettings, setTaxSettings] = useState<any>(null);
  const [shopContact, setShopContact] = useState<{ address?: string | null; phone?: string | null }>({});
  // P3.1 / RELIABILITY-11: the shop's tax settings could not be read (offline,
  // nothing kept on this device) -- selling would mean selling with no VAT.
  const [taxSettingsUnavailable, setTaxSettingsUnavailable] = useState(false);

  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>(() => resumeRef.current?.discountType ?? 'fixed');
  const saleBranchName = useSaleBranchName(tenantId, shiftId, currentStaff?.branchId);
  const [discountValue, setDiscountValue] = useState<number>(() => resumeRef.current?.discountValue ?? 0);

  // Customer Combobox State
  const [customerQuery, setCustomerQuery] = useState('');
  
  // Quick Add Customer State
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerVat, setNewCustomerVat] = useState('');
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  
  // Settings
  // الطباعة التلقائية بعد إصدار الفاتورة مفعّلة افتراضياً (ما لم يعطّلها المستخدم صراحةً من الإعدادات).
  const [isAutoPrintEnabled, setIsAutoPrintEnabled] = useState(() => {
    return localStorage.getItem('pos_auto_print') !== 'false';
  });

  // Cash Drawer State
  const [cashDrawerBalance, setCashDrawerBalance] = useState<number>(0);
  const [showCashDrawerDetails, setShowCashDrawerDetails] = useState<boolean>(false);
  const [cashDrawerBreakdown, setCashDrawerBreakdown] = useState({
    opening: 0,
    sales: 0,
    deposits: 0,
    withdrawals: 0,
    returns: 0,
    total: 0
  });

  // Phase 4 of seen-offline-coverage-and-performance-task.md: this used to
  // download the full shifts row, every shift_entries row, and EVERY order
  // for the shift (select('*'), no limit) just to sum a handful of numbers
  // -- and re-ran that full download on every single realtime event on
  // those three tables, so the download grew with every sale made during
  // the shift. get_shift_cash_balance computes the same five numbers
  // (opening/sales/deposits/withdrawals/returns/total) in Postgres --
  // see supabase/migrations/20260916000000_get_shift_cash_balance_rpc.sql
  // for the exact formula, unchanged from what this function used to do.
  const fetchCashDrawerBalance = useCallback(async () => {
    if (!shiftId) return;
    try {
      const { data, error } = await supabase.rpc('get_shift_cash_balance', { p_shift_id: shiftId });
      if (error) throw error;

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) return;

      const breakdown = {
        opening: Number(row.opening || 0),
        sales: Number(row.sales || 0),
        deposits: Number(row.deposits || 0),
        withdrawals: Number(row.withdrawals || 0),
        returns: Number(row.returns || 0),
        total: Number(row.total || 0),
      };
      setCashDrawerBalance(breakdown.total);
      setCashDrawerBreakdown(breakdown);
    } catch (err) {
      console.error('Error calculating cash drawer balance:', err);
      handleError(err, t('pos.cash_drawer_balance_failed', 'تعذّر حساب رصيد الدرج النقدي'));
    }
  }, [shiftId]);

  useEffect(() => {
    fetchCashDrawerBalance();
  }, [shiftId, fetchCashDrawerBalance, refreshCounter]);

  useEffect(() => {
    if (!shiftId) return;

    const ordersChannel = supabase
      .channel('pos-drawer-orders')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'orders',
        filter: `shift_id=eq.${shiftId}`
      }, () => {
        fetchCashDrawerBalance();
      })
      .subscribe();

    const shiftsChannel = supabase
      .channel('pos-drawer-shifts')
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'shifts',
        filter: `id=eq.${shiftId}`
      }, () => {
        fetchCashDrawerBalance();
      })
      .subscribe();

    const shiftEntriesChannel = supabase
      .channel('pos-drawer-entries')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'shift_entries',
        filter: `shift_id=eq.${shiftId}`
      }, () => {
        fetchCashDrawerBalance();
      })
      .subscribe();

    return () => {
      ordersChannel.unsubscribe();
      shiftsChannel.unsubscribe();
      shiftEntriesChannel.unsubscribe();
    };
  }, [shiftId, fetchCashDrawerBalance]);

  const mapCustomer = useCallback((d: any): Customer => ({
    ...d,
    tenantId: d.tenant_id,
    companyName: d.company_name,
    isB2B: d.is_b2b,
    loyaltyPoints: d.loyalty_points,
    createdAt: d.created_at,
    updatedAt: d.updated_at
  }), []);

  const mapInventoryItem = useCallback((d: any): InventoryItem => {
    const meta = decodeInventoryDescription(d.description);
    return {
      ...d,
      tenantId: d.tenant_id,
      nameEn: d.name_en,
      baseUnit: d.base_unit,
      conversionRate: d.conversion_rate,
      minThreshold: d.min_threshold,
      pricePerUnit: d.price_per_unit,
      costPrice: meta.costPrice,
      productDescription: meta.originalDescription,
      taxType: meta.taxType,
      supplierId: d.supplier_id,
      mainImage: (Array.isArray(d.images) && d.images.length > 0) ? (d.images[0]?.url || d.images[0]) : undefined,
      isTest: d.is_test,
      showInPos: d.show_in_pos !== false,
      updatedAt: d.updated_at
    };
  }, []);

  useRealtimeSync('customers', tenantId, (payload) => {
    if (payload.eventType === 'INSERT') {
      const newItem = mapCustomer(payload.new);
      setCustomers(prev => [newItem, ...prev]);
    } else if (payload.eventType === 'UPDATE') {
      const updatedItem = mapCustomer(payload.new);
      setCustomers(prev => {
        const index = prev.findIndex(c => c.id === updatedItem.id);
        if (index >= 0) {
          const arr = [...prev];
          arr[index] = updatedItem;
          return arr;
        }
        return [updatedItem, ...prev];
      });
    } else if (payload.eventType === 'DELETE') {
      setCustomers(prev => prev.filter(c => c.id !== payload.old.id));
    }
  });

  useRealtimeSync('inventory_items', tenantId, (payload) => {
    if (payload.eventType === 'INSERT') {
      const newItem = mapInventoryItem(payload.new);
      setInventory(prev => [newItem, ...prev]);
    } else if (payload.eventType === 'UPDATE') {
      const updatedItem = mapInventoryItem(payload.new);
      setInventory(prev => {
        const index = prev.findIndex(i => i.id === updatedItem.id);
        if (index >= 0) {
          const arr = [...prev];
          arr[index] = updatedItem;
          return arr;
        }
        return [updatedItem, ...prev];
      });
    } else if (payload.eventType === 'DELETE') {
      setInventory(prev => prev.filter(i => i.id !== payload.old.id));
    }
  });

  useRealtimeSync('branch_inventory', tenantId, (payload) => {
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      const item = payload.new;
      if (!currentStaff?.branchId || item.branch_id === currentStaff.branchId) {
        if (item.variant_id) {
          setVariantStock(prev => ({ ...prev, [item.variant_id]: Number(item.quantity || 0) }));
        } else {
          setBranchStock(prev => ({
            ...prev,
            [item.item_id]: Number(item.quantity || 0)
          }));
        }
      }
    } else if (payload.eventType === 'DELETE') {
      const item = payload.old;
      if (item.variant_id) {
        setVariantStock(prev => {
          const copy = { ...prev };
          delete copy[item.variant_id];
          return copy;
        });
      } else {
        setBranchStock(prev => {
          const copy = { ...prev };
          delete copy[item.item_id];
          return copy;
        });
      }
    }
  }, bumpResync); // P3.4 / RELIABILITY-15: re-read stock, products and customers after a drop

  useEffect(() => {
    // Phase 5 of seen-offline-coverage-and-performance-task.md: these four
    // reads are independent (none uses another's result) -- were fetched
    // sequentially before. Each is wrapped so a thrown network error
    // resolves as {data:null, error} instead of rejecting the whole
    // Promise.all, which preserves Phase 1's per-query fallback
    // granularity: one query failing must not block the other three from
    // loading (previously, a customers-fetch failure meant the
    // inventory/branch-stock/tenant queries never even ran).
    const settleQuery = <T,>(p: PromiseLike<{ data: T | null; error: any }>): Promise<{ data: T | null; error: any }> =>
      Promise.resolve(p).then(r => r, (error) => ({ data: null, error }));

    const fetchData = async () => {
      const [custResult, invResult, stockResult, tenantResult, variantResult] = await Promise.all([
        settleQuery(supabase.from('customers').select('*').eq('tenant_id', tenantId)),
        settleQuery(supabase.from('inventory_items').select('*').eq('tenant_id', tenantId)),
        settleQuery(supabase.from('branch_inventory').select('*').eq('tenant_id', tenantId)),
        settleQuery(supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle()),
        settleQuery(supabase.from('inventory_variants').select('*').eq('tenant_id', tenantId)),
      ]);

      let customersLoaded = false;
      let inventoryLoaded = false;
      let branchStockLoaded = false;

      if (!custResult.error) {
        setCustomers((custResult.data || []).map(mapCustomer));
        customersLoaded = true;
      } else {
        console.error('Error fetching POS customers:', custResult.error);
      }

      if (!invResult.error) {
        setInventory((invResult.data || []).map(mapInventoryItem));
        inventoryLoaded = true;
      } else {
        console.error('Error fetching POS inventory:', invResult.error);
      }

      if (!stockResult.error) {
        const stockMap: Record<string, number> = {};
        const variantStockMap: Record<string, number> = {};
        (stockResult.data || []).forEach((item: any) => {
          if (!currentStaff?.branchId || item.branch_id === currentStaff.branchId) {
            if (item.variant_id) {
              variantStockMap[item.variant_id] = Number(item.quantity || 0);
            } else {
              stockMap[item.item_id] = Number(item.quantity || 0);
            }
          }
        });
        setBranchStock(stockMap);
        setVariantStock(variantStockMap);
        branchStockLoaded = true;
      } else {
        console.error('Error fetching POS branch stock:', stockResult.error);
      }

      if (!variantResult.error) {
        const byItem: Record<string, ProductVariant[]> = {};
        (variantResult.data || []).forEach((row: any) => {
          const variant: ProductVariant = {
            id: row.id,
            itemId: row.item_id,
            name: row.name,
            options: row.options || {},
            sku: row.sku,
            barcode: row.barcode || undefined,
            priceAdjustment: Number(row.price_adjustment) || 0,
            priceOverride: row.price_override == null ? null : Number(row.price_override),
            imageUrl: row.image_url || undefined,
            updatedAt: row.updated_at,
          };
          (byItem[row.item_id] ||= []).push(variant);
        });
        setItemVariants(byItem);
        // P3.4 / RELIABILITY-12: sizes and colours are there offline too.
        saveLastKnown(tenantId, 'pos_variants', byItem);
      } else {
        console.error('Error fetching POS product variants:', variantResult.error);
        if (isNetworkFailure(variantResult.error)) {
          const cachedVariants = getLastKnown<Record<string, ProductVariant[]>>(tenantId, 'pos_variants')?.data;
          if (cachedVariants) setItemVariants(cachedVariants);
        }
      }

      if (customersLoaded && inventoryLoaded && branchStockLoaded) {
        // Warm the offline read cache in the background (Phase 2 of
        // seen-offline-sync-architecture-task.md) -- non-blocking, POS
        // stays fully usable if this fails or is still running.
        refreshCustomersCache(tenantId, mapCustomer).catch(() => {});
        refreshInventoryCache(tenantId, mapInventoryItem).catch(() => {});
        refreshBranchStockCache(tenantId).catch(() => {});
      }

      if (!tenantResult.error && tenantResult.data) {
        // tsconfig `strict` (seen-cto-sprint4-design-quality-task.md item 2):
        // the Supabase client here is created with createClient<any>
        // (services/supabase/client.ts), so settleQuery<T>'s generic
        // inference against it collapses to `never` rather than a usable
        // row type. Narrow typing of just the fields this block actually
        // reads, rather than fixing the client's typing project-wide.
        const tenantData = tenantResult.data as {
          vat_number: string | null;
          name: string | null;
          address?: string | null;
          phone?: string | null;
          tax_settings: {
            enabled?: boolean;
            trn?: string;
            legalName?: string;
            vatRate?: number;
            tailoringTaxType?: string;
          } | null;
        };
        // One reading of the shop's tax settings (utils/taxSettings.ts).
        const resolvedTax = resolveTaxSettings(tenantData);
        setTaxSettings(resolvedTax);
        setShopContact({ address: tenantData.address, phone: tenantData.phone });
        setTaxSettingsUnavailable(false);
        rememberTaxSettings(tenantId, resolvedTax);
        // P3.2: keep a few invoice numbers reserved for a sale made offline.
        void topUpOfflineNumbers(tenantId);
      } else {
        // P3.1 / RELIABILITY-11: no network -- the settings last read online.
        const cached = cachedTaxSettings(tenantId);
        if (cached) {
          setTaxSettings(cached);
          setTaxSettingsUnavailable(false);
        } else {
          setTaxSettingsUnavailable(true);
        }
      }

      // Offline (or otherwise unreachable) fallback: reuse whatever
      // getCachedInventory/getCachedCustomers/getCachedBranchStock last
      // stored via refreshInventoryCache/refreshCustomersCache/
      // refreshBranchStockCache above, so a page reload mid-outage doesn't
      // strand the cashier on empty product/customer lists even though the
      // cache actually holds real data from the last time this tenant was
      // online. Only takes over for whichever of the three queries didn't
      // finish -- a partial failure keeps whatever already loaded
      // successfully.
      if (!customersLoaded && isNetworkFailure(custResult.error)) {
        const cached = await getCachedCustomers(tenantId).catch(() => []);
        if (cached.length) setCustomers(cached);
      }
      if (!inventoryLoaded && isNetworkFailure(invResult.error)) {
        const cached = await getCachedInventory(tenantId).catch(() => []);
        if (cached.length) setInventory(cached);
      }
      // P3.4 / RELIABILITY-12: an employee with no branch of their own sells
      // from the branch of the shift this device last saw open.
      const offlineBranch = currentStaff?.branchId
        || (currentStaff?.id ? cachedOpenShift(tenantId, currentStaff.id)?.branchId : null);
      if (!branchStockLoaded && isNetworkFailure(stockResult.error) && offlineBranch) {
        const cached = await getCachedBranchStock(tenantId, offlineBranch).catch(() => ({}));
        if (Object.keys(cached).length) setBranchStock(cached);
        const cachedVariantStock = await getCachedVariantStock(tenantId, offlineBranch).catch(() => ({}));
        if (Object.keys(cachedVariantStock).length) setVariantStock(cachedVariantStock);
      }
    };
    fetchData();
  }, [tenantId, mapCustomer, mapInventoryItem, refreshCounter, currentStaff?.branchId, resyncTick]);

  useEffect(() => {
    if (!selectedCustomer) {
      setCustomerUnpaidBalance(0);
      return;
    }

    const fetchCustomerUnpaidBalance = async () => {
      try {
        const { data, error } = await supabase
          .from('orders')
          .select('remaining_amount')
          .eq('customer_id', selectedCustomer.id)
          .neq('status', 'cancelled');
        
        if (error) throw error;
        
        const total = (data || []).reduce((sum, order) => sum + (Number(order.remaining_amount) || 0), 0);
        setCustomerUnpaidBalance(total);
      } catch (err) {
        console.error('Error fetching customer unpaid balance:', err);
      }
    };

    fetchCustomerUnpaidBalance();
  }, [selectedCustomer, isPaymentModalOpen, refreshCounter]);

  // Order-level breakdown for the debt-settlement modal -- only fetched
  // when the modal is actually open, separate from the lump-sum total
  // above which is needed just to show/hide the "تسديد المديونية" button.
  useEffect(() => {
    if (!isDebtModalOpen || !selectedCustomer) return;
    let cancelled = false;
    (async () => {
      setDebtOrdersLoading(true);
      try {
        const orders = await loadDebtOrders(selectedCustomer.id);
        if (cancelled) return;
        setDebtOrders(orders);
        setDebtPayAmounts(Object.fromEntries(orders.map(o => [o.id, o.remainingAmount])));
      } catch (err) {
        if (!cancelled) toastError(t('common.error'), getFriendlyErrorMessage(err));
      } finally {
        if (!cancelled) setDebtOrdersLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isDebtModalOpen, selectedCustomer, refreshCounter]);

  // Shows the order's own real original tax invoice (same component/data
  // the tax-invoice registry and Orders use). Orders created directly in
  // "الطلبات" (not sold through POS's own checkout) never got a
  // tax_invoices row at all -- for those, `fallback` (when given) renders
  // a plain, clearly-not-a-tax-invoice payment confirmation instead of a
  // dead-end "not found" error.
  const handleViewOrderInvoice = async (orderId: string, fallback?: { orderNumber: number; amountPaid: number }) => {
    const result = await fetchTaxInvoiceForOrder(tenantId, orderId);
    if (result) {
      setViewingInvoice(result);
      setSettledOrdersSummary(null);
    } else if (fallback) {
      setFallbackReceipt({
        orderId,
        orderNumber: fallback.orderNumber,
        amountPaid: fallback.amountPaid,
        customerName: selectedCustomer?.name || '',
        issuedAt: new Date().toISOString(),
      });
      setSettledOrdersSummary(null);
    } else {
      toastError(t('common.error'), t('pos.invoice_not_found'));
    }
  };

  // seen-status-fix-regressions-task.md item 7: same explicit, role-gated
  // "إصدار فاتورة ضريبية" action as Orders.tsx -- the order behind a
  // fallback receipt here was just paid off in full (debt settlement), so
  // it is always eligible; still owner/admin/manager/accountant only.
  const canIssueInvoice = !!currentStaff?.role && ['owner', 'admin', 'manager', 'accountant'].includes(currentStaff.role);
  const handleIssueInvoiceFromFallback = async () => {
    if (!fallbackReceipt) return;
    setIsIssuingInvoice(true);
    try {
      const result = await issueTaxInvoiceForOrder(fallbackReceipt.orderId);
      if (!result.ok) {
        toastError(t('tax_invoices.issue_failed'), ownMessageOr(result.error, t('errors.user.unknown.action')));
        return;
      }
      const invoice = await fetchTaxInvoiceForOrder(tenantId, fallbackReceipt.orderId);
      if (invoice) {
        setFallbackReceipt(null);
        setViewingInvoice(invoice);
      }
    } finally {
      setIsIssuingInvoice(false);
    }
  };

  const handleSettleDebtOrder = async (order: DebtOrderSummary) => {
    const amount = Math.min(Math.max(0, debtPayAmounts[order.id] ?? order.remainingAmount), order.remainingAmount);
    if (amount <= 0) return;
    setSettlingOrderId(order.id);
    try {
      // seen-cto-sprint4-permissions-task.md item 2: this used to write
      // orders.paid_amount directly, bypassing record_order_payment
      // entirely -- no payments row, no order_history entry, and (unlike
      // Orders.tsx's own debt-settling path) no shift_id, so this cash
      // never entered till reconciliation even though a shift is
      // available here. Same RPC Orders.tsx already uses for the
      // equivalent action.
      const { paidAmount: newPaidAmount, remainingAmount: newRemaining } = await payDebtOrder(order.id, amount, (shiftId && isUuidLike(shiftId)) ? shiftId : null);
      // The tax invoice follows the order's paid amount in the database (P4, OPERATIONS-08).
      setDebtOrders(prev => newRemaining <= 0
        ? prev.filter(o => o.id !== order.id)
        : prev.map(o => o.id === order.id ? { ...o, paidAmount: newPaidAmount, remainingAmount: newRemaining } : o));
      setCustomerUnpaidBalance(prev => Math.max(0, prev - amount));
      toastSuccess(t('pos.debt_order_settled', { order_number: order.orderNumber }));
      await handleViewOrderInvoice(order.id, { orderNumber: order.orderNumber, amountPaid: amount });
    } catch (err) {
      toastError(t('common.error'), getFriendlyErrorMessage(err));
    } finally {
      setSettlingOrderId(null);
    }
  };

  const handleSettleAllDebt = async () => {
    if (debtOrders.length === 0) return;
    const ok = await confirm({ description: t('pos.confirm_settle_all_debt', { amount: customerUnpaidBalance }) });
    if (!ok) return;
    setIsSettlingAllDebt(true);
    try {
      const ordersToSettle = debtOrders;
      const resolvedShiftId = (shiftId && isUuidLike(shiftId)) ? shiftId : null;
      const results = await Promise.allSettled(
        ordersToSettle.map(async (order) => {
          // Same fix as handleSettleDebtOrder above -- route through
          // record_order_payment instead of writing orders.paid_amount
          // directly, so this is a real, shift-attributed payment.
          await payDebtOrder(order.id, order.remainingAmount, resolvedShiftId);
        })
      );
      const failed = results.filter(r => r.status === 'rejected').length;
      const settled = ordersToSettle.filter((_, i) => results[i].status === 'fulfilled');
      setDebtOrders(prev => prev.filter((_, i) => results[i].status === 'rejected'));
      setCustomerUnpaidBalance(
        ordersToSettle.reduce((sum, o, i) => results[i].status === 'rejected' ? sum + o.remainingAmount : sum, 0)
      );
      if (failed > 0) {
        toastError(t('common.error'), t('pos.debt_settle_partial_failure', { count: failed }));
      }
      if (settled.length > 0) {
        toastSuccess(t('pos.debt_settled_all'));
        setIsDebtModalOpen(false);
        if (settled.length === 1) {
          await handleViewOrderInvoice(settled[0].id, { orderNumber: settled[0].orderNumber, amountPaid: settled[0].remainingAmount });
        } else {
          setSettledOrdersSummary(settled.map(o => ({ orderNumber: o.orderNumber, orderId: o.id, amountPaid: o.remainingAmount })));
        }
      }
    } finally {
      setIsSettlingAllDebt(false);
    }
  };

  // Sync state values to refs to avoid stale closure issues in global shortcut event listeners
  const cartRef = React.useRef(cart);
  const isPaymentModalOpenRef = React.useRef(isPaymentModalOpen);
  const completedOrderRef = React.useRef(completedOrder);
  const totalAmountRef = React.useRef<number>(0);
  const loadingRef = React.useRef(loading);
  const handleCheckoutRef = React.useRef<any>(null);
  // seen-launch-readiness-report.md blocker #3: loadingRef above is only
  // updated as a side effect of render (`loadingRef.current = loading`
  // below runs once per render, AFTER setLoading already triggered one) --
  // it still leaves the same gap `if (loading) return` always had. This ref
  // is instead flipped synchronously as the very first statement inside
  // handleCheckout, before any state read or async work, so a second
  // click/Enter event queued before React re-renders sees it true
  // immediately -- not after the next render, which was the actual gap a
  // fresh operationId per click made real (each click's own idempotency key
  // can't catch a sibling click's genuinely separate one).
  const isSubmittingRef = React.useRef(false);

  cartRef.current = cart;
  isPaymentModalOpenRef.current = isPaymentModalOpen;
  completedOrderRef.current = completedOrder;
  loadingRef.current = loading;

  // Read by the keyboard shortcuts (registered once) -- the current value, not the first render's.
  const ordersModuleOnRef = React.useRef(true);
  React.useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      // 1. Show Keyboard Shortcuts with F1 or Ctrl+/
      if (e.key === 'F1' || (e.ctrlKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsModalOpen(prev => !prev);
        return;
      }

      // 2. Focus search input with F3 or Ctrl+F
      if (e.key === 'F3' || (e.ctrlKey && e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
        return;
      }

      // 3. Open Payment Modal with F8 or Ctrl+Enter
      if ((e.key === 'F8' || (e.ctrlKey && e.key === 'Enter')) && !isPaymentModalOpenRef.current && !completedOrderRef.current && cartRef.current.length > 0) {
        e.preventDefault();
        setIsPaymentModalOpen(true);
        setPaidAmount(totalAmountRef.current);
        return;
      }

      // 4. Complete Payment with F9 when payment modal is open
      if (e.key === 'F9' && isPaymentModalOpenRef.current && !completedOrderRef.current && !loadingRef.current) {
        e.preventDefault();
        if (handleCheckoutRef.current) {
          handleCheckoutRef.current();
        }
        return;
      }

      // 5. Change payment method inside payment modal: Ctrl+1 (Cash), Ctrl+2 (Card)
      if (e.ctrlKey && isPaymentModalOpenRef.current && !completedOrderRef.current) {
        if (e.key === '1') {
          e.preventDefault();
          setPaymentMethod('cash');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setPaymentMethod('network');
          return;
        }
      }

      // 6. Print receipt with Ctrl+P (if completedOrder is set)
      // نمر عبر محرك الطباعة الموحّد بدل window.print() حتى يخرج الاختصار
      // بنفس شكل وهوامش زر الطباعة تماماً.
      if (e.ctrlKey && e.key.toLowerCase() === 'p') {
        if (completedOrderRef.current) {
          e.preventDefault();
          void (async () => {
            try {
              const { printElementDetailed, getConfiguredPaperSize } = await import(
                '../utils/printManager'
              );
              const res = await printElementDetailed('pos-invoice-print-area', {
                paperSize:
                  (completedOrderRef.current as any)?.invoiceType === 'standard_b2b'
                    ? 'A4'
                    : getConfiguredPaperSize('80mm'),
                title: t('pos.receipt_print_title'),
              });
              if (!res.ok) {
                // لا نكتفي بالـ console: مع الطباعة الصامتة قد لا تُفتح نافذة
                // طباعة إطلاقاً، فيبقى الكاشير بلا ورق وبلا أي إشعار.
                console.error('[POS] فشل الطباعة السريعة:', res.message);
                toastError(res);
              }
            } catch (err) {
              console.error('[POS] خطأ الطباعة السريعة:', err);
              window.print();
            }
          })();
          return;
        }
      }

      // 7. Clear cart with F4
      if (e.key === 'F4' && !isPaymentModalOpenRef.current && !completedOrderRef.current) {
        e.preventDefault();
        if (cartRef.current.length > 0) {
          if (await confirm(t('pos.confirm_clear_cart'))) {
            setCart([]);
          }
        }
        return;
      }

      // 8. Add custom tailor item with F7 or Ctrl+Shift+A
      if (ordersModuleOnRef.current && (e.key === 'F7' || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a'))) {
        e.preventDefault();
        openNewOrderRef.current();
        return;
      }

      // 9. Close completed screen and start new order with F2 or Esc (when completedOrder is active)
      if ((e.key === 'F2' || e.key === 'Escape') && completedOrderRef.current) {
        e.preventDefault();
        setCompletedOrder(null);
        setIsPaymentModalOpen(false);
        return;
      }

      // 10. Esc also closes the payment drawer itself before checkout, as
      // long as nothing is mid-submit -- previously Esc only worked on the
      // post-checkout success screen, leaving no keyboard way out while
      // filling in the payment form.
      if (e.key === 'Escape' && isPaymentModalOpenRef.current && !completedOrderRef.current && !loadingRef.current) {
        e.preventDefault();
        setIsPaymentModalOpen(false);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const [selectedCategory, setSelectedCategory] = useState('all');

  // seen-ux-fixes-batch-task.md #9 follow-up: فئات المخزون المخصصة لكل
  // مستأجر (tenant_categories) بدل القيمة الثابتة category -- تبويبات
  // النقطة تقرأ الآن category_key (الحر) مع رجوع آمن لـcategory (enum
  // القديم) للعناصر التي لا تحمل category_key بعد.
  const { inventoryCategories, isLegacyVertical, capabilities, modules: verticalModules } = useVerticalConfig();
  // A shop that takes no orders (a fabric store) has no «تفصيل جديد» (Phase 6).
  const ordersModuleOn = isOrdersModuleOn(verticalModules);
  const tv = useVerticalTerms();
  ordersModuleOnRef.current = ordersModuleOn;
  // A new tailoring order: the order page, saved and its receipt there; back here, the cart as it was.
  const navigate = useNavigate();
  const openNewOrder = () => {
    savePosResume({ tenantId, cart, customer: selectedCustomer, discountType, discountValue });
    navigate(newOrderPath('pos', selectedCustomer?.id));
  };
  const openNewOrderRef = React.useRef(openNewOrder); openNewOrderRef.current = openNewOrder;
  // Measurements print only for an activity that takes them (Phase 4).
  const hasBodyMeasurements = measurementSetFor(capabilities.body_measurements).length > 0;
  // The shop's ± step for lengths (seen-open-verticals-task.md, wave 1); a quarter metre by default.
  const [lengthStep] = usePosLengthStep(tenantId);
  // A service (an alteration, labour) has no stock to run out of (seen-open-verticals-task.md, wave 1).
  const isServiceItem = (itemId?: string) => !!(inventory as any[]).find((x) => x.id === itemId)?.is_service;
  const posCategorySeed = useMemo(
    () =>
      isLegacyVertical
        ? LEGACY_INVENTORY_CATEGORY_SEED
        : inventoryCategories.map((c) => ({ category_key: c.category_key, label_ar: c.label_ar, measure_kind: c.measure_kind })),
    [isLegacyVertical, inventoryCategories]
  );
  const categoryPicker = useTenantCategoryPicker(tenantId, 'inventory', posCategorySeed);

  const uniqueCategories = React.useMemo(() => {
    // فئات المستأجر الظاهرة (مرتّبة، غير المخفاة) تبقى ظاهرة دوماً كتبويبات
    // ثابتة حتى لو لم يوجد بعد عنصر فيها -- استمرار لنفس سلوك تبويبي
    // "أقمشة/جاهز" الثابتين سابقاً، معمّماً الآن لكل فئات المستأجر.
    const tenantKeys = new Set(categoryPicker.options.map((o) => o.value));
    // فئات على عناصر موجودة فعلياً لكنها غائبة عن tenant_categories (بيانات
    // أقدم من هذا النظام، أو فئة أُخفيت لاحقاً وما زال عنصر قديم يحملها).
    const extraKeys = new Set<string>();
    inventory.forEach((item) => {
      if (item.showInPos === false) return;
      const key = item.category_key || item.category;
      if (key && !tenantKeys.has(key)) extraKeys.add(key);
    });
    return ['all', ...categoryPicker.options.map((o) => o.value), ...Array.from(extraKeys)];
  }, [inventory, categoryPicker.options]);

  const getCategoryLabel = (cat: string) => {
    if (cat === 'all') return t('pos.categories.all');
    const custom = categoryPicker.options.find((o) => o.value === cat);
    if (custom) return custom.label;
    switch (cat) {
      case 'fabric': return t('pos.categories.fabric');
      case 'ready_made': return t('pos.categories.ready_made');
      case 'clothing': return t('pos.categories.clothing');
      case 'accessory': return t('pos.categories.accessory');
      default: return cat.charAt(0).toUpperCase() + cat.slice(1);
    }
  };

  const filteredInventory = useMemo(() => {
    const matchesNonSearch = (item: InventoryItem) =>
      item.showInPos !== false &&
      (selectedCategory === 'all' || (item.category_key || item.category) === selectedCategory);

    const exact = inventory.filter(item =>
      matchesNonSearch(item) &&
      (item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
       item.barcode?.includes(searchQuery) ||
       item.sku?.includes(searchQuery))
    );
    if (exact.length > 0 || !searchQuery.trim()) return exact;

    // Exact match found nothing -- voice search may have mis-transcribed a
    // letter in the item name. Barcode/SKU aren't fuzzy-matched: they're
    // scanned or typed exactly, never spoken.
    return inventory.filter(item => matchesNonSearch(item) && fuzzyIncludes(item.name, searchQuery));
  }, [inventory, selectedCategory, searchQuery]);

  const handleScan = (decodedText: string) => {
    const item = inventory.find(i => i.barcode === decodedText || i.sku === decodedText);
    if (item) {
      if ((itemVariants[item.id] || []).length > 0) {
        // Scanning the parent item's own barcode when it has variants can't
        // tell us which one -- fall back to the picker instead of guessing.
        setVariantPickerItem(item);
        return;
      }
      addToCart(item);
      toastSuccess(t('pos.item_added_from_scan'));
      return;
    }
    // Not a base item's own barcode/SKU -- check if it matches one specific variant instead.
    for (const parentId of Object.keys(itemVariants)) {
      const variant = itemVariants[parentId].find(v => v.barcode === decodedText || v.sku === decodedText);
      if (variant) {
        const parent = inventory.find(i => i.id === parentId);
        if (parent) {
          addToCart(parent, variant);
          toastSuccess(t('pos.item_added_from_scan'));
          return;
        }
      }
    }
    // A roll's own barcode (roll tracking, seen-open-verticals-task.md, wave 1):
    // its cloth and colour, and the sale takes the metres off that roll.
    void (async () => {
      const { data: roll } = await supabase.from('stock_rolls').select('id, item_id, variant_id')
        .eq('tenant_id', tenantId).eq('barcode', decodedText).maybeSingle();
      const parent = roll ? inventory.find(i => i.id === roll.item_id) : undefined;
      if (roll && parent) {
        const variant = roll.variant_id ? (itemVariants[parent.id] || []).find(v => v.id === roll.variant_id) : undefined;
        addToCart(parent, variant, roll.id);
        toastSuccess(t('pos.item_added_from_scan'));
        return;
      }
      toastError(t('pos.item_not_found'));
    })();
  };

  const addToCart = (item: InventoryItem, variant?: ProductVariant, rollId?: string) => {
    // Check stock -- a variant's own row, not the base item's (which is 0
    // once an item's stock has fully moved to its variants).
    const availableStock = isServiceItem(item.id) ? Infinity : variant ? (variantStock[variant.id] || 0) : (branchStock[item.id] || 0);

    // Find current quantity in cart -- keyed by (itemId, variantId) so two
    // variants of the same item stay separate lines.
    const existingInCart = cart.find(i => i.type === 'ready_made' && i.itemId === item.id && (i.variantId || undefined) === variant?.id);
    const currentQtyInCart = existingInCart ? existingInCart.quantity : 0;

    const displayName = variant ? `${item.name} — ${variant.name}` : item.name;
    // Sold by length (fabric store, any length category -- Phase 5 of
    // seen-verticals-readiness-task.md): the quantity is metres, a quarter
    // metre at a time; stock is kept in metres too.
    const isLength = isLengthItem(item as any);
    const addStep = isLength ? lengthStep : 1;

    if (availableStock <= 0) {
      toastError(t('pos.out_of_stock'), `${displayName} (${t('inventory.available')}: 0)`);
      return;
    }

    if (currentQtyInCart + (isLength && currentQtyInCart === 0 ? firstLengthQuantity(availableStock) : addStep) > availableStock) {
      toastError(t('pos.insufficient_stock'), `${displayName} (${t('inventory.available')}: ${availableStock})`);
      return;
    }

    setCart(prev => {
      const existing = prev.find(i => i.type === 'ready_made' && i.itemId === item.id && (i.variantId || undefined) === variant?.id);
      if (existing) {
        return prev.map(i => i === existing ? { ...i, quantity: isLength ? roundMeters(i.quantity + addStep) : i.quantity + 1, ...(rollId ? { rollId } : {}) } : i);
      }
      return [...prev, {
        id: Math.random().toString(36).substr(2, 9),
        type: 'ready_made',
        itemId: item.id,
        variantId: variant?.id,
        // The scanned roll, when the cloth tracks rolls.
        ...(rollId ? { rollId } : {}),
        name: displayName,
        nameEn: item.nameEn,
        // As create_pos_sale prices it: a wholesale customer's price, a variant's own, or the product's.
        price: posLinePrice(item as any, variant, selectedCustomer as any),
        taxType: item.taxType || 'exclusive',
        image: variant?.imageUrl || item.mainImage || item.images?.[0] || '',
        quantity: isLength ? firstLengthQuantity(availableStock) : 1,
        ...(isLength ? { isLength: true, conversionRate: Number(item.conversionRate) || 0, lengthUnit: 'meter' as LengthUnit } : {}),
      } as OrderItem];
    });
    // On mobile, maybe show the cart after adding?
    // setShowCartOnMobile(true);
  };

  /** Click handler for a POS product tile -- opens the variant picker instead of adding directly when the item has variants. */
  const handleProductTileClick = (item: InventoryItem) => {
    const variants = itemVariants[item.id] || [];
    if (variants.length > 0) {
      setVariantPickerItem(item);
      return;
    }
    addToCart(item);
  };

  /** Stock badge for a product tile: the base item's own stock, or the sum across its variants once it has any. */
  const getItemDisplayStock = (item: InventoryItem) => {
    const variants = itemVariants[item.id] || [];
    if (variants.length === 0) return branchStock[item.id] || 0;
    return variants.reduce((sum, v) => sum + (variantStock[v.id] || 0), 0);
  };

  const handleItemImageUpload = (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setCart(prev => prev.map(item => 
          item.id === itemId ? { ...item, image: base64 } : item
        ));
      };
      reader.readAsDataURL(file);
    }
  };

  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(i => i.id !== id));
  };

  const handleSaveCustomer = async () => {
    if (!newCustomerName || !newCustomerPhone) {
      toastError(t('common.error'), t('pos.enter_customer_name_and_phone'));
      return;
    }
    
    setIsSavingCustomer(true);
    try {
      const { data: newCustData, error } = await supabase
        .from('customers')
        .insert({
          tenant_id: tenantId,
          name: newCustomerName,
          phone: formatSaudiPhone(newCustomerPhone),
          vat_number: newCustomerVat || null,
          company_name: newCustomerVat ? newCustomerName : null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();
      
      if (error) throw error;
      
      const newCustomer = newCustData as Customer;
      
      setCustomers(prev => [...prev, newCustomer]);
      setSelectedCustomer(newCustomer);
      setIsB2B(!!newCustomerVat);
      setB2bData({
        companyName: newCustomerVat ? newCustomerName : '',
        trn: newCustomerVat
      });
      
      setIsAddCustomerModalOpen(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewCustomerVat('');
      router.refresh();
      toastSuccess(t('pos.customer_added'));
    } catch (error) {
      console.error('Error adding customer:', error);
      toastError(t('common.error'), t('pos.add_customer_failed'));
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const updateQuantity = (id: string, delta: number) => {
    let stockExceeded = false;
    setCart(prev => prev.map(i => {
      if (i.id === id) {
        const newQuantity = (i as any).isLength
          ? stepMeters(i.quantity, delta > 0 ? 1 : -1, lengthStep)
          : Math.max(1, i.quantity + delta);
        if (i.type === 'ready_made' && i.itemId) {
          const availableStock = isServiceItem(i.itemId) ? Infinity : i.variantId ? (variantStock[i.variantId] || 0) : (branchStock[i.itemId] || 0);
          if (newQuantity > availableStock) {
            stockExceeded = true;
            return i;
          }
        }
        return { ...i, quantity: newQuantity };
      }
      return i;
    }));
    if (stockExceeded) {
      toastError(t('pos.insufficient_stock'));
    }
  };

  /** A length line's quantity typed in metres / yards / rolls (Phase 5): stored in metres, checked against the stock in metres. */
  const setLengthQuantity = (id: string, value: number, unit: LengthUnit) => {
    let stockExceeded = false;
    let invalid = false;
    setCart(prev => prev.map(i => {
      if (i.id !== id) return i;
      const meters = toMeters(value, unit, Number((i as any).conversionRate) || 0);
      if (meters === null) { invalid = true; return i; }
      if (i.itemId) {
        const availableStock = isServiceItem(i.itemId) ? Infinity : i.variantId ? (variantStock[i.variantId] || 0) : (branchStock[i.itemId] || 0);
        if (meters > availableStock) { stockExceeded = true; return i; }
      }
      return { ...i, quantity: meters, lengthUnit: unit } as OrderItem;
    }));
    if (stockExceeded) toastError(t('pos.insufficient_stock'));
    else if (invalid) toastError(t('pos.length_quantity_invalid', 'أدخل كمية أكبر من صفر'));
  };

  // مراجعة-الفريق-التقني-الكامل-2026-10-19.md (QA، حرجة): مستخرَج الآن إلى
  // src/utils/cartTotals.ts (computeCartTotals) -- نفس الصيغ بالضبط، بلا أي
  // تغيير سلوكي -- ليصبح قابلاً للاختبار بمعزل عن POS.tsx كاملاً (cartTotals.test.ts).
  const posOffers = usePosOffers(tenantId, currentStaff?.branchId, cart, inventory as any, selectedCustomer as any);
  const {
    isTaxEnabled, vatRate,
    subTotalAmount,
    calculatedDiscountAmount,
    discountedSubtotal,
    taxAmount, totalAmount,
  } = computeCartTotals(posOffers.pricedCart, taxSettings, discountType, discountValue);
  totalAmountRef.current = totalAmount;

  const handleCheckout = usePosCheckout({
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
    isB2B, setIsB2B, b2bData, setB2bData, setIsB2bModalOpen,
    taxSettingsUnavailable,
    isTaxEnabled,
    taxSettings,
    selectedCustomer,
    setSelectedCustomer,
    customerUnpaidBalance,
    paymentMethod,
    paidAmount,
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
    // Read when the print runs: invoiceData is worked out further down this render.
    getInvoiceData: () => invoiceData,
  });
  handleCheckoutRef.current = handleCheckout;

  const renderCartPanel = (isMobilePanel: boolean = false) => {
    return (
      <PosCartPanel
        isMobilePanel={isMobilePanel}
        t={t}
        cart={cart}
        setShowCartOnMobile={setShowCartOnMobile}
        selectedCustomer={selectedCustomer}
        setSelectedCustomer={setSelectedCustomer}
        setIsB2B={setIsB2B}
        setB2bData={setB2bData}
        setCustomerQuery={setCustomerQuery}
        customers={customers}
        customerQuery={customerQuery}
        setIsAddCustomerModalOpen={setIsAddCustomerModalOpen}
        customerUnpaidBalance={customerUnpaidBalance}
        setIsDebtModalOpen={setIsDebtModalOpen}
        focusedItemId={focusedItemId}
        setFocusedItemId={setFocusedItemId}
        handleItemImageUpload={handleItemImageUpload}
        tv={tv}
        i18n={i18n}
        updateQuantity={updateQuantity}
        setLengthQuantity={setLengthQuantity}
        removeFromCart={removeFromCart}
        subTotalAmount={subTotalAmount}
        calculatedDiscountAmount={calculatedDiscountAmount} offers={posOffers.offers} onToggleOffer={posOffers.toggle}
        isTaxEnabled={isTaxEnabled}
        vatRate={vatRate}
        taxAmount={taxAmount}
        totalAmount={totalAmount}
        setIsPaymentModalOpen={setIsPaymentModalOpen}
        setPaidAmount={setPaidAmount}
      />
    );
  };

// seen-merchant-trial-test-2026-11-26.md: the shop's own name, branch and employee (pos/posInvoiceData.ts).
const invoiceData: InvoiceData | null = buildPosInvoiceData(completedOrder, {
  shop: { legalName: taxSettings?.legalName, trn: taxSettings?.trn, address: shopContact.address, phone: shopContact.phone },
  branchName: saleBranchName,
  staffName: currentStaff?.name,
});

  // The user's own customizable template (WhatsAppSettings), not a fixed
  // string -- the invoice share message must match what they configured.
  // invoiceUrl was missing entirely here (seen-whatsapp-instant-send-
  // task.md) -- the default template's {invoice_url} tag resolved to an
  // empty string on every message sent from this, the single most-used
  // WhatsApp send point in the whole system (it appears right after every
  // POS sale). Uses /track/:token (the real, working, no-auth public
  // tracking page) -- NOT /order/:id, which doesn't exist as a route at
  // all (confirmed in App.tsx: any unmatched path just redirects to "/"),
  // despite that being the pattern Orders.tsx's own buildOrderWhatsAppMessage
  // used. trackingToken is only known once the sale actually reached the
  // server (create_pos_sale's return value) -- absent for a queued-offline
  // sale, in which case the link is simply omitted rather than built from
  // a dead route.
  const buildInvoiceMessage = (phone?: string) => whatsappMessage('invoice', {
    customerName: completedOrder?.customerName,
    invoiceNumber: completedOrder?.invoiceNumber,
    total: completedOrder?.total,
    customerPhone: phone,
    trackingToken: completedOrder?.trackingToken,
  });

  const proceedToWhatsApp = (phone: string) => {
    // The shop's switch and the number's international form apply here too.
    openWhatsApp({ phone, message: buildInvoiceMessage(phone), kind: 'customer' });
    setWhatsappModalOpen(false);
  };

  // seen-whatsapp-instant-send-task.md: used to await
  // shareOrDownloadInvoicePDF (a full html-to-image render) BEFORE opening
  // WhatsApp -- by the time it resolved, the click's "user activation"
  // window had often already expired, so Chrome/Edge silently blocked the
  // window.open as an unwanted popup with no visible error. Now opens
  // WhatsApp immediately, synchronously, in the same click handler.
  // Attaching the invoice as an actual PDF file is a separate, explicit,
  // optional action now (handleAttachInvoicePdf below).
  const handleShareWhatsApp = () => {
    if (!completedOrder) return;
    const knownPhone = completedOrder.customerPhone ? formatSaudiPhone(completedOrder.customerPhone).replace('+', '') : '';
    if (knownPhone) {
      proceedToWhatsApp(knownPhone);
      return;
    }
    setWhatsappModalOpen(true);
  };

  // The optional "attach as PDF too" step split out of handleShareWhatsApp
  // above -- tries the OS share sheet (text + file together) and falls
  // back to downloading the PDF so it's ready to attach manually. Never
  // blocks or precedes opening WhatsApp itself.
  const handleAttachInvoicePdf = async () => {
    if (!completedOrder) return;
    const filename = `Invoice-${completedOrder.invoiceNumber}.pdf`;
    const knownPhone = completedOrder.customerPhone ? formatSaudiPhone(completedOrder.customerPhone).replace('+', '') : '';
    const text = buildInvoiceMessage(knownPhone || undefined);
    await shareOrDownloadInvoicePDF('pos-invoice-print-area', filename, text);
  };

  return (
    <div className="h-full flex flex-col main-720:flex-row font-sans bg-surface text-content overflow-hidden w-full" dir={isRtl ? 'rtl' : 'ltr'}>
      <ScannerModal isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)} onScan={handleScan} />
      {variantPickerItem && (
        <VariantPickerModal
          isOpen={!!variantPickerItem}
          onClose={() => setVariantPickerItem(null)}
          item={variantPickerItem}
          variants={itemVariants[variantPickerItem.id] || []}
          variantStock={variantStock}
          onConfirm={(variant) => {
            addToCart(variantPickerItem, variant);
            setVariantPickerItem(null);
          }}
        />
      )}
      {whatsappModalOpen && completedOrder && (
        <WhatsAppPhoneModal
          onClose={() => setWhatsappModalOpen(false)}
          onConfirm={proceedToWhatsApp}
          title={t('printing.whatsapp_modal_title', 'إرسال الفاتورة عبر واتساب')}
          description={t('printing.whatsapp_modal_desc', 'أدخل رقم جوال العميل لفتح واتساب مع تفاصيل الفاتورة جاهزة للإرسال.')}
        />
      )}
      {/* Main Pane (70% width on Desktop) */}
      <div className="w-full min-w-0 main-720:w-[70%] flex flex-col gap-4 main-900:gap-5 overflow-x-hidden transition-all duration-300 p-4 main-640:p-6 pb-24 main-640:pb-24 overflow-y-auto h-auto main-720:h-full flex-1">
        <div className="flex flex-col main-900:flex-row items-stretch main-900:items-center gap-3">
          <IconInput
            ref={searchInputRef}
            type="text"
            startIcon={Search}
            endIcon={[
              ...(voiceSupported ? [
                <span key="mic" className="me-2 inline-flex">
                  <VoiceMicButton onResult={setSearchQuery} />
                </span>,
              ] : []),
              <button
                key="scan"
                type="button"
                onClick={() => setIsScannerOpen(true)}
                aria-label={t('pos.scan_barcode')}
                // A 44px tap box around the 18px icon, the layout unchanged (audit finding 16).
                className="p-[13px] -m-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-full cursor-pointer"
              >
                <Barcode size={18} />
              </button>,
            ]}
            placeholder={t('pos.search_placeholder')} aria-label={t('pos.search_placeholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            containerClassName="flex-1"
            className="font-bold"
          />

          <button
            onClick={() => setIsShortcutsModalOpen(true)}
            aria-label={t('pos.shortcuts_button')}
            className="hidden main-640:flex items-center justify-center gap-2 px-4 h-11 bg-surface border border-border text-content hover:bg-surface-muted rounded-xl transition-all font-black shadow-sm active:scale-95 cursor-pointer text-sm shrink-0 pointer-coarse:hidden!"
            title={t('pos.shortcuts_tooltip')}
          >
            <Keyboard size={16} />
            <span className="whitespace-nowrap">{t('pos.shortcuts_button')}</span>
          </button>

        </div>

        {/* Category Filters scroll row & View Toggle */}
        <div className="flex flex-col main-900:flex-row main-900:items-center main-900:justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none w-full main-900:w-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
            {uniqueCategories.map(cat => {
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-sm font-black transition-all duration-200 cursor-pointer border shrink-0 active:scale-95",
                    isActive
                      ? "bg-brand text-white border-brand shadow-sm"
                      : "bg-surface text-content-muted border-border hover:bg-surface-muted/80"
                  )}
                >
                  {getCategoryLabel(cat)}
                </button>
              );
            })}
          </div>

          <div className="flex items-center self-end main-640:self-center bg-surface border border-border rounded-xl p-1 shadow-sm shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                "p-2 rounded-lg transition-all duration-200 cursor-pointer flex items-center justify-center",
                viewMode === 'grid'
                  ? "bg-brand text-white shadow-sm"
                  : "text-content-muted hover:bg-surface-muted"
              )}
              title={t('pos.grid_view')}
            >
              <LayoutGrid size={16} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                "p-2 rounded-lg transition-all duration-200 cursor-pointer flex items-center justify-center",
                viewMode === 'list'
                  ? "bg-brand text-white shadow-sm"
                  : "text-content-muted hover:bg-surface-muted"
              )}
              title={t('pos.list_view')}
            >
              <List size={16} />
            </button>
          </div>
        </div>

        {/* Products Grid / List View */}
        {/* سين v5.1 §5/§10 (صقل نقطة البيع): "الارتفاع بالخط الرفيع، مو
            بالظل" -- اللوحة والبطاقات هنا بطاقات عادية ثابتة في مكانها، لا
            عناصر طايرة (قوائم منسدلة/توست/نوافذ)، فلا تأخذ shadow-sm ولا
            أي رفع hover (-translate-y) حسب القاعدة الصريحة "لا تحط ظل على
            بطاقة عادية". التمايز عند hover يبقى حدّياً (تغيّر لون الحد)
            فقط، وrounded-2xl (16px) تحوّلت rounded-xl (12px) لتطابق فئة
            "البطاقات" الوحيدة المسموحة في §4 بدل قيمة وسيطة غير موجودة
            في اللوحة. */}
        <div className="flex-1 bg-surface border border-border rounded-xl p-4 main-640:p-5 overflow-auto">
          {/* "تفصيل جديد" opens a custom tailoring order unrelated to
              inventory stock, so it must stay reachable even when
              filteredInventory is empty (no products yet, or a search with
              no matches) -- it used to live only inside the non-empty
              branch below and vanished along with the product grid. */}
          {viewMode === 'grid' ? (
              // Tiles of at least 128px, as many as the PRODUCT panel holds: it
              // shares the content with the cart, so the content's width said
              // five columns where the panel had room for three, and names
              // went one word a line (seen-responsive-layout-task.md Phase 3).
              // 88px and a smaller gap: three cards to a phone row (the panel is
              // ~300px there), not two of ~300px tall (seen-merchant-trial-test-2026-11-26.md, phase 4).
              <PosProductGrid
                ordersModuleOn={ordersModuleOn}
                onNewOrder={openNewOrder}
                tv={tv}
                filteredInventory={filteredInventory}
                handleProductTileClick={handleProductTileClick}
                i18n={i18n}
                itemVariants={itemVariants}
                t={t}
                getItemDisplayStock={getItemDisplayStock}
              />
            ) : (
              <PosProductList
                ordersModuleOn={ordersModuleOn}
                onNewOrder={openNewOrder}
                tv={tv}
                filteredInventory={filteredInventory}
                handleProductTileClick={handleProductTileClick}
                i18n={i18n}
                getCategoryLabel={getCategoryLabel}
                t={t}
                getItemDisplayStock={getItemDisplayStock}
                itemVariants={itemVariants}
              />
            )}
          {filteredInventory.length === 0 && (
            <div className="flex flex-col items-center justify-center text-content-muted space-y-2 py-12">
              <Package size={44} className="opacity-20" />
              <p className="text-sm font-bold">{t('pos.no_products_found')} <Link to="/inventory" className="text-brand underline">{t('pos.add_products_link')}</Link></p>
            </div>
          )}
        </div>
      </div>

      {/* Desktop sidebar cart layout (30% width) - Hidden on mobile */}
      <div className="hidden main-720:flex main-720:w-[30%] main-720:min-w-[360px] main-720:max-w-[450px] ltr:border-l rtl:border-r border-border flex-col h-full overflow-hidden shrink-0">
        {renderCartPanel(false)}
      </div>

      {/* Mobile Drawer/Bottom Sheet Cart - Triggered via FAB */}
      <AnimatePresence>
        {showCartOnMobile && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCartOnMobile(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[50] main-720:hidden"
            />
            <motion.div
              initial={shouldReduceMotion ? false : { y: '100%' }}
              animate={{ y: 0 }}
              exit={shouldReduceMotion ? undefined : { y: '100%' }}
              transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', damping: 28, stiffness: 220 }}
              className="fixed inset-x-0 bottom-0 h-[85vh] rounded-t-[2.5rem] bg-surface flex flex-col shadow-2xl z-[60] main-720:hidden overflow-hidden pb-10"
              dir={isRtl ? 'rtl' : 'ltr'}
            >
              {renderCartPanel(true)}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Floating Action Button (FAB) */}
      {!showCartOnMobile && cart.length > 0 && (
        <motion.button
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setShowCartOnMobile(true)}
          className="main-720:hidden fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-6 z-[40] bg-brand text-white p-5 rounded-2xl shadow-2xl flex items-center gap-3 transition-all"
        >
          <div className="relative">
            <ShoppingCart size={28} />
            <span className="absolute -top-3 -right-3 bg-danger text-white text-sm font-black w-7 h-7 rounded-full flex items-center justify-center ring-4 ring-white shadow-lg">
              {cart.length}
            </span>
          </div>
          <div className="flex flex-col items-start ps-1">
             <span className="text-sm font-bold uppercase opacity-80 leading-none mb-1">{t('common.total')}</span>
             <PriceDisplay amount={totalAmount} className="text-sm font-black leading-none" />
          </div>
        </motion.button>
      )}

      {/* Payment Side Drawer Refactored to Bottom Sheet for mobile */}
      <AnimatePresence>
        {(isPaymentModalOpen || !!viewingInvoice) && (
          <PosPaymentSheet
            completedOrder={completedOrder}
            viewingInvoice={viewingInvoice}
            setViewingInvoice={setViewingInvoice}
            setIsPaymentModalOpen={setIsPaymentModalOpen}
            shouldReduceMotion={shouldReduceMotion}
            isRtl={isRtl}
            t={t}
            invoiceData={invoiceData}
            toastError={toastError}
            handleShareWhatsApp={handleShareWhatsApp}
            handleAttachInvoicePdf={handleAttachInvoicePdf}
            setCompletedOrder={setCompletedOrder}
            selectedCustomer={selectedCustomer}
            customerUnpaidBalance={customerUnpaidBalance}
            isB2B={isB2B}
            setIsB2B={setIsB2B}
            setB2bData={setB2bData}
            setIsB2bModalOpen={setIsB2bModalOpen}
            b2bData={b2bData}
            discountType={discountType}
            setDiscountType={setDiscountType}
            discountValue={discountValue}
            setDiscountValue={setDiscountValue}
            setPaymentMethod={setPaymentMethod}
            setPaidAmount={setPaidAmount}
            totalAmount={totalAmount}
            paymentMethod={paymentMethod}
            paidAmount={paidAmount}
            calculatedDiscountAmount={calculatedDiscountAmount} offers={posOffers.offers}
            isAutoPrintEnabled={isAutoPrintEnabled}
            setIsAutoPrintEnabled={setIsAutoPrintEnabled}
            handleCheckout={handleCheckout}
            loading={loading}
          />
      )}
    </AnimatePresence>

      {/* Debt Settlement Modal -- reachable as soon as a customer with an
          outstanding balance is selected, independent of the cart/checkout
          flow above. */}
      <AnimatePresence>
        {isDebtModalOpen && selectedCustomer && (
          <DebtSettleModal
            shouldReduceMotion={shouldReduceMotion}
            isRtl={isRtl}
            t={t}
            selectedCustomer={selectedCustomer}
            setIsDebtModalOpen={setIsDebtModalOpen}
            debtOrdersLoading={debtOrdersLoading}
            debtOrders={debtOrders}
            customerUnpaidBalance={customerUnpaidBalance}
            handleSettleAllDebt={handleSettleAllDebt}
            isSettlingAllDebt={isSettlingAllDebt}
            debtPayAmounts={debtPayAmounts}
            setDebtPayAmounts={setDebtPayAmounts}
            handleSettleDebtOrder={handleSettleDebtOrder}
            settlingOrderId={settlingOrderId}
          />
        )}
      </AnimatePresence>

      {/* Fallback for an order with no tax_invoices row at all -- created
          directly in "الطلبات", never sold through POS's checkout, so
          there is no real invoice to fetch. Deliberately NOT styled like
          a tax invoice (no QR, no invoice number) to avoid implying one
          exists. */}
      <AnimatePresence>
        {fallbackReceipt && (
          <FallbackReceiptModal
            shouldReduceMotion={shouldReduceMotion}
            isRtl={isRtl}
            t={t}
            setFallbackReceipt={setFallbackReceipt}
            fallbackReceipt={fallbackReceipt}
            canIssueInvoice={canIssueInvoice}
            isIssuingInvoice={isIssuingInvoice}
            handleIssueInvoiceFromFallback={handleIssueInvoiceFromFallback}
            toastError={toastError}
          />
        )}
      </AnimatePresence>

      {/* "سدد الإجمالي" can settle several distinct orders at once, each
          with its own separate original invoice -- no single document
          covers more than one, so this just lets the cashier pick which
          paid order's real invoice to view/print next. */}
      <AnimatePresence>
        {settledOrdersSummary && (
          <SettledOrdersSummary
            shouldReduceMotion={shouldReduceMotion}
            isRtl={isRtl}
            t={t}
            setSettledOrdersSummary={setSettledOrdersSummary}
            settledOrdersSummary={settledOrdersSummary}
            handleViewOrderInvoice={handleViewOrderInvoice}
          />
        )}
      </AnimatePresence>

      {/* Cash Drawer Details Modal */}
      <AnimatePresence>
        {showCashDrawerDetails && (
          <CashDrawerDetails
            shouldReduceMotion={shouldReduceMotion}
            isRtl={isRtl}
            t={t}
            setShowCashDrawerDetails={setShowCashDrawerDetails}
            currentStaff={currentStaff}
            shiftId={shiftId}
            cashDrawerBalance={cashDrawerBalance}
            cashDrawerBreakdown={cashDrawerBreakdown}
            fetchCashDrawerBalance={fetchCashDrawerBalance}
            toastSuccess={toastSuccess}
          />
        )}
      </AnimatePresence>

      {/* Add Customer Modal Refactored to Bottom Sheet */}
      <Transition appear show={isAddCustomerModalOpen} as={React.Fragment}>
        <Dialog as="div" className="relative z-[200] flex items-end main-640:items-center justify-center" onClose={() => setIsAddCustomerModalOpen(false)}>
          <Transition.Child
            as={React.Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto pt-20 main-720:pt-0">
            <div className="flex min-h-full items-end main-640:items-center justify-center main-640:p-4 text-center">
              <Transition.Child
                as={React.Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 translate-y-full main-640:translate-y-0 main-640:scale-95"
                enterTo="opacity-100 translate-y-0 main-640:scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 translate-y-0 main-640:scale-100"
                leaveTo="opacity-0 translate-y-full main-640:translate-y-0 main-640:scale-95"
              >
                <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-t-3xl main-640:rounded-3xl bg-surface p-6 text-start align-middle shadow-2xl transition-all border border-border">
                  <Dialog.Title
                    as="h3"
                    className="text-lg font-bold leading-6 text-content mb-4 flex items-center justify-between"
                  >
                    {t('pos.add_new_customer')}
                    <button aria-label={t('common.close')} onClick={() => setIsAddCustomerModalOpen(false)} className="text-content-muted hover:text-content transition-colors">
                      <X size={20} />
                    </button>
                  </Dialog.Title>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-content mb-1">{t('pos.customer_name')} <span className="text-danger">*</span></label>
                      <IconInput
                        type="text"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        placeholder={t('pos.customer_name_placeholder')}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-content mb-1">{t('login.phone')} <span className="text-danger">*</span></label>
                      <IconInput
                        type="tel"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        onBlur={(e) => setNewCustomerPhone(formatSaudiPhone(e.target.value))}
                        placeholder="05XXXXXXXX"
                        dir="ltr"
                        className="text-start"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-content mb-1">{t('pos.trn_label_clean')} <span className="text-content-muted text-sm font-normal">{t('pos.for_b2b_only')}</span></label>
                      <IconInput
                        type="text"
                        value={newCustomerVat}
                        onChange={(e) => setNewCustomerVat(e.target.value)}
                        placeholder={t('pos.optional_b2b_desc')}
                      />
                    </div>
                  </div>

                  <div className="mt-6 flex justify-end gap-3">
                    <button
                      type="button"
                      className="px-4 py-2 font-medium text-content bg-surface-muted hover:bg-border/40 rounded-xl transition-colors"
                      onClick={() => setIsAddCustomerModalOpen(false)}
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={isSavingCustomer || !newCustomerName || !newCustomerPhone}
                      className="px-4 py-2 font-medium text-white bg-brand hover:bg-brand/90 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm"
                      onClick={handleSaveCustomer}
                    >
                      {isSavingCustomer ? t('common.saving') : t('pos.save_customer')}
                    </button>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>

      {/*
        Hidden Invoice to Print
        ------------------------------------------------------------------
        ⚠️ عرض هذا العنصر يجب أن يطابق مقاس الورق المستهدف.
        كان ثابتاً على `w-[80mm]` دائماً، فالفاتورة الضريبية A4 كانت
        تُخطَّط داخل صندوق بعرض 80mm — وهذا سبب خروج مقاسها وهوامشها
        "مضروبة" عند الطباعة من صفحة البيع، وكذلك عند تنزيلها PDF لأن
        مُولِّد الـ PDF يصوّر العنصر بعرضه الفعلي على الشاشة.
      */}
      {completedOrder && invoiceData && (
        <div
          id="pos-invoice-print-area"
          data-paper={invoiceData.invoiceType === 'standard_b2b' ? 'A4' : '80mm'}
          className={`fixed top-0 left-0 opacity-0 pointer-events-none ${
            invoiceData.invoiceType === 'standard_b2b' ? 'w-[210mm]' : 'w-[80mm]'
          } print:opacity-100 print:pointer-events-auto print:static print:w-full print:block print:max-w-none print:m-0 print:p-0 bg-surface z-[99999]`}
          dir="rtl"
        >
          {invoiceData.invoiceType === "standard_b2b" ? (
             <StandardInvoice data={invoiceData} size="A4" />
          ) : (
             <ThermalInvoice data={invoiceData} size="80mm" />
          )}
        </div>
      )}

      {/* B2B Data Modal */}
      <B2BDataModal
        isB2bModalOpen={isB2bModalOpen}
        setIsB2bModalOpen={setIsB2bModalOpen}
        isRtl={isRtl}
        t={t}
        b2bData={b2bData} setB2bData={setB2bData} setIsB2B={setIsB2B}
        customerId={selectedCustomer?.id ?? null} tenantId={tenantId} sellerTrn={taxSettings?.trn}
      />

      {/* Keyboard Shortcuts Help Modal */}
      <ShortcutsHelpModal
        isShortcutsModalOpen={isShortcutsModalOpen}
        setIsShortcutsModalOpen={setIsShortcutsModalOpen}
        isRtl={isRtl}
        t={t}
      />

    </div>
  );
}
