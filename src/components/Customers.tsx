import { canSeeMeasurements } from '../utils/measurementPrivacy'; import { newOrderPath } from './orders/NewOrderPage';
import React, { useState, useEffect, useMemo } from 'react';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useMeasurementUnit } from '../hooks/useMeasurementUnit';
import { formatMeasurement, unitLabelKey } from '../utils/measurementUnits';
import { MEASUREMENT_KEYS, measurementLabelKey, measurementRows, measurementSetFor, WOMENS_MEASUREMENT_FIELDS } from '../constants/measurementFields';
import { useVerticalConfig } from '../hooks/useVerticalConfig';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { fuzzyIncludes } from '../utils/fuzzySearch';
import { UserPlus, Users, ChevronLeft, ExternalLink, ArrowUpDown, ArrowLeftRight, FileSpreadsheet, SlidersHorizontal, Upload, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import * as XLSX from 'xlsx';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../lib/appErrors';
import { getCachedCustomers } from '../lib/offline/cacheSync';
import { isNetworkFailure } from '../lib/offline/outbox';
import { Customer, Styles, Order, ThobeMeasurements } from '../types';
import { AnimatePresence } from 'motion/react';
import PageSkeleton from "./PageSkeleton";
import Header from './Header';
import { isSpeechRecognitionSupported } from '../hooks/useSpeechRecognition';
import { useStaff } from '../contexts/StaffContext';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../contexts/ToastContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useSafeMutation } from '../hooks/useSafeMutation';
import { PermissionKey } from '../types';
import { cn } from '../lib/utils';

import { isRtlLang, localeOf } from '../lib/direction';
import CustomerDetailsModal from './customers/CustomerDetailsModal';
import CustomerStatementModal from './customers/CustomerStatementModal';
import CustomerImportModal from './customers/CustomerImportModal';
import { customerFormPath, customerFromRow } from './customers/customerFormData';
import { useMeasurementsLink } from './customers/useMeasurementsLink';
import CustomersBulkDeleteModal from './customers/CustomersBulkDeleteModal';
import CustomersBulkActionBar from './customers/CustomersBulkActionBar';
import CustomersList from './customers/CustomersList';
import CustomersFilters from './customers/CustomersFilters';

interface CustomersProps {
  tenantId: string;
}

export default function Customers({ tenantId }: CustomersProps) {
  const { capabilities: verticalCapabilities, vertical } = useVerticalConfig();
  const { t, i18n } = useTranslation();
  // Unsupported browsers render VoiceMicButton as null -- without this
  // gate, IconInput's endIcon (array or single element) would still count
  // as present and show a blank bordered icon box where none existed
  // before voice input.
  const voiceSupported = isSpeechRecognitionSupported();
  const isRtl = isRtlLang(i18n.language);
  const { error: toastError, success: toastSuccess, warning: toastWarning, handleError } = useToast();
  const { confirm } = useConfirm();
  const measurementUnit = useMeasurementUnit(tenantId);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('q') ?? ''); // «الوصول السريع»'s search by mobile
  // مراجعة-الفريق-التقني-الكامل-2026-10-19.md (أداء): نفس إصلاح Orders.tsx/
  // Suppliers.tsx -- الحقل يبقى فورياً، الفلترة تتأخر 250ms فقط.
  const debouncedSearch = useDebouncedValue(search, 250);
  const [sortBy, setSortBy] = useState<'date' | 'date_asc' | 'name' | 'balance_desc'>('date');
  const [filter, setFilter] = useState<'all' | 'measurements' | 'recent' | 'test' | 'b2b' | 'b2c'>('all');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'debtor' | 'creditor' | 'balanced'>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  
  // Selection & Bulk Actions State
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [customerBalances, setCustomerBalances] = useState<Record<string, number>>({});
  const [customerOrderCounts, setCustomerOrderCounts] = useState<Record<string, number>>({});
  const [customerTotalPurchases, setCustomerTotalPurchases] = useState<Record<string, number>>({});
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [statementCustomer, setStatementCustomer] = useState<Customer | null>(null);
  const [statementOrders, setStatementOrders] = useState<Order[]>([]);
  const { currentStaff } = useStaff();
  const { hasPermission, checkPermission } = usePermissions(currentStaff);
  // A women's shop: the measurements only with «عرض مقاسات العملاء» (seen-open-verticals-task.md, question 6).
  const hasBodyMeasurements = measurementSetFor(verticalCapabilities.body_measurements).length > 0
    && canSeeMeasurements(verticalCapabilities.body_measurements, hasPermission);
  const navigate = useNavigate();

  const deleteCustomerMutation = useSafeMutation(
    async (id: string) => {
      const { error } = await supabase.from('customers').delete().eq('id', id);
      if (error) throw error;
    },
    {
      successMessage: t('customers.delete_success'),
      errorMessage: t('customers.delete_fail'),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
      }
    }
  );

  const canCreate = hasPermission('customers.create');
  const canEdit = hasPermission('customers.edit');
  const canDelete = hasPermission('customers.delete');
  // seen-permissions-fix-task.md Phase 5: exporting the customer list needs reports.export.
  const canExport = hasPermission('reports.export');


  // Phase 3 of seen-offline-coverage-and-performance-task.md: the customer
  // list itself is owned by react-query now (instant display on revisit +
  // it keeps the last successful list showing through a failed refetch on
  // its own). getCachedCustomers is Dexie/IndexedDB, which is async and so
  // can't seed a synchronous `initialData` the way Suppliers.tsx's
  // localStorage-backed lastKnownCache does -- the effect below seeds it
  // via setQueryData as soon as that resolves instead, before the network
  // fetch (usually) has a chance to.
  const customersQuery = useQuery({
    queryKey: ['customers', tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false });
      if (error) throw error;

      return (data || []).map(customerFromRow);
    },
    enabled: !!tenantId,
    staleTime: 30_000,
  });
  const customers = customersQuery.data ?? [];
  const isLoading = customersQuery.isLoading;

  useEffect(() => {
    if (!tenantId || queryClient.getQueryData(['customers', tenantId])) return;
    getCachedCustomers(tenantId).then(cached => {
      if (cached.length && !queryClient.getQueryData(['customers', tenantId])) {
        queryClient.setQueryData(['customers', tenantId], cached);
      }
    }).catch(() => {});
  }, [tenantId, queryClient]);

  useEffect(() => {
    if (!customersQuery.error) return;
    if (isNetworkFailure(customersQuery.error)) {
      if (customers.length) {
        toastWarning(t('offline.showing_cached_customers', 'يتم عرض العملاء المخزَّنين من آخر اتصال، قد لا يكونون محدَّثين.'));
      }
    } else {
      handleFirestoreError(customersQuery.error, OperationType.LIST, 'customers');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customersQuery.error]);

  // Balances/counts/purchases are a derived side-fetch, not part of the
  // customers query itself -- reruns every time a fresh customer list
  // actually lands (dataUpdatedAt), same as it did inside the old
  // fetchCustomers on every one of its own successful calls.
  useEffect(() => {
    if (!tenantId || !customersQuery.isSuccess) return;
    (async () => {
      try {
        const { data: ordersData, error: ordersError } = await supabase
          .from('orders')
          .select('customer_id, remaining_amount, total_amount')
          .eq('tenant_id', tenantId)
          .neq('status', 'cancelled');

        if (!ordersError && ordersData) {
          const balances: Record<string, number> = {};
          const counts: Record<string, number> = {};
          const purchases: Record<string, number> = {};

          ordersData.forEach(o => {
            if (o.customer_id) {
              balances[o.customer_id] = (balances[o.customer_id] || 0) + (Number(o.remaining_amount) || 0);
              counts[o.customer_id] = (counts[o.customer_id] || 0) + 1;
              purchases[o.customer_id] = (purchases[o.customer_id] || 0) + (Number(o.total_amount) || 0);
            }
          });
          setCustomerBalances(balances);
          setCustomerOrderCounts(counts);
          setCustomerTotalPurchases(purchases);
        }
      } catch (err) {
        console.error('Error fetching customer balances and order counts:', err);
      }
    })();
  }, [tenantId, customersQuery.isSuccess, customersQuery.dataUpdatedAt]);

  useEffect(() => {
    if (!tenantId) return;

    // Customers themselves are owned by the useQuery above -- these
    // channels just invalidate its cache instead of re-fetching by hand.
    const channel = supabase
      .channel('customers-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers', filter: `tenant_id=eq.${tenantId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
      })
      .subscribe();

    // Subscribe to order changes to keep balances in sync in real time --
    // the balances effect above reruns whenever the customers query
    // refetches, so this also invalidates that same query rather than
    // fetching orders directly itself.
    const ordersChannel = supabase
      .channel('customers-orders-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `tenant_id=eq.${tenantId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(ordersChannel);
    };
  }, [tenantId, queryClient]);

  const fetchCustomerOrders = async (customerId: string) => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('customer_id', customerId)
        .order('order_date', { ascending: false });
      
      if (error) throw error;
      setCustomerOrders((data || []).map(o => ({
        ...o,
        customerId: o.customer_id,
        customerName: o.customer_name,
        tenantId: o.tenant_id,
        totalAmount: o.total_amount,
        paidAmount: o.paid_amount,
        remainingAmount: o.remaining_amount,
        taxAmount: o.tax_amount,
        orderDate: o.order_date,
        deliveryDate: o.delivery_date,
        createdBy: o.created_by,
        orderNumber: o.order_number
      }) as unknown as Order));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'orders');
    }
  };

  const handleDelete = async (id: string) => {
    const allowed = await checkPermission('customers.delete', t('customers.manage_customers'));
    if (!allowed) return;

    if (await confirm({ description: t('customers.delete_confirm'), danger: true })) {
      try {
        await deleteCustomerMutation.mutateAsync(id);
      } catch (error) {
        // Error is handled inside deleteCustomerMutation hook
      }
    }
  };

  // seen-customer-page-style-prefs-home-tab-task.md: adding and editing a customer is a page.
  const openEditModal = (customer: Customer) => navigate(customerFormPath(customer.id));
  const openAddPage = () => navigate(customerFormPath());
  const { send: sendMeasurementsLink } = useMeasurementsLink();

  const openDetails = (customer: Customer) => {
    setSelectedCustomer(customer);
    fetchCustomerOrders(customer.id);
    setIsDetailsOpen(true);
  };

  const openStatement = async (customer: Customer) => {
    setStatementCustomer(customer);
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('customer_id', customer.id)
        .order('order_date', { ascending: false });
      
      if (error) throw error;
      const mappedOrders = (data || []).map(o => ({
        ...o,
        customerId: o.customer_id,
        customerName: o.customer_name,
        tenantId: o.tenant_id,
        totalAmount: o.total_amount,
        paidAmount: o.paid_amount,
        remainingAmount: o.remaining_amount,
        taxAmount: o.tax_amount,
        orderDate: o.order_date,
        deliveryDate: o.delivery_date,
        createdBy: o.created_by,
        orderNumber: o.order_number,
        items: o.items || []
      }) as unknown as Order);
      setStatementOrders(mappedOrders);
      setIsStatementOpen(true);
    } catch (err) {
      console.error('Error fetching statement orders:', err);
    }
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  // Selection Helper Handlers
  const toggleSelectCustomer = (id: string) => {
    setSelectedCustomerIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedCustomerIds.length === filteredCustomers.length && filteredCustomers.length > 0) {
      setSelectedCustomerIds([]);
    } else {
      setSelectedCustomerIds(filteredCustomers.map(c => c.id));
    }
  };

  // Excel Export Handler
  const handleExportExcel = (targetCustomers?: Customer[]) => {
    const listToExport = targetCustomers || (selectedCustomerIds.length > 0 
      ? customers.filter(c => selectedCustomerIds.includes(c.id))
      : filteredCustomers);

    if (listToExport.length === 0) {
      toastError(t('customers.no_data_to_export'));
      return;
    }

    try {
      // The shop's own measurement list and names (a women's shop: its sixteen).
      const exportSet = verticalCapabilities.body_measurements === 'womens' ? 'womens' as const : 'thobe' as const;
      const exportMeasurementKeys: readonly string[] = exportSet === 'womens' ? WOMENS_MEASUREMENT_FIELDS.map((f) => f.key) : MEASUREMENT_KEYS;
      const formatMeasurementCell = (value: unknown): string =>
        typeof value === 'number' && value > 0 ? `${formatMeasurement(value, measurementUnit)} ${t(unitLabelKey(measurementUnit))}` : '-';

      const exportData = listToExport.map((c, index) => {
        const balance = customerBalances[c.id] || 0;
        let balanceStatus = t('customers.balanced');
        if (balance > 0) balanceStatus = t('customers.balance_status_debtor');
        else if (balance < 0) balanceStatus = t('customers.balance_status_creditor');

        return {
          '#': index + 1,
          [t('dashboard.cashier.col_customer_name')]: c.name || '',
          [t('onboarding.fields.phone')]: c.phone || '',
          [t('customers.customer_type')]: c.isB2B ? t('customers.type_b2b_company') : t('customers.type_b2c_individual'),
          [t('customers.company_name')]: c.companyName || '-',
          [t('customers.trn')]: c.trn || '-',
          [t('customers.balance_sar')]: balance,
          [t('customers.balance_status')]: balanceStatus,
          [t('onboarding.fields.city')]: c.styles?.city || c.city || '-',
          [t('procurement.address')]: c.styles?.address || c.address || '-',
          // One column per approved measurement, in list order.
          ...Object.fromEntries(exportMeasurementKeys.map((key) => [
            t('customers.export_col_measurement', { label: t(measurementLabelKey(key, exportSet)) }),
            formatMeasurementCell((c.measurements as Record<string, unknown> | undefined)?.[key]),
          ])),
          // The tailor's notes on the measurements, in one column.
          [t('measurements.notes_title')]: measurementRows(c.measurements, false, exportSet).filter((row) => row.note)
            .map((row) => `${row.label ?? t(row.labelKey)}: ${row.note}`).join('؛ ') || '-',
          [t('common.notes')]: c.notes || '-',
          [t('saas.tenants.registration_date')]: c.createdAt ? new Date(c.createdAt).toLocaleDateString(localeOf(i18n.language)) : '-'
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      
      // Right-to-Left alignment for Arabic excel sheet
      worksheet['!dir'] = 'rtl';
      
      worksheet['!cols'] = [
        { wch: 6 },  // #
        { wch: 25 }, // Name
        { wch: 18 }, // Phone
        { wch: 12 }, // Type
        { wch: 20 }, // Company
        { wch: 18 }, // TRN
        { wch: 18 }, // Balance
        { wch: 20 }, // Balance status
        { wch: 15 }, // City
        { wch: 25 }, // Address
        ...exportMeasurementKeys.map(() => ({ wch: 16 })), // Measurements
        { wch: 25 }, // Notes
        { wch: 15 }, // Date
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, t('common.customers'));

      const dateStr = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `${t('common.customers')}_${dateStr}.xlsx`);

      toastSuccess(t('customers.export_success', { count: listToExport.length }));
    } catch (err) {
      console.error('Failed to export excel:', err);
      toastError(t('customers.export_error'));
    }
  };

  // Bulk Delete Handler
  const handleBulkDelete = async () => {
    const allowed = await checkPermission('customers.delete', t('customers.manage_customers'));
    if (!allowed) return;

    if (selectedCustomerIds.length === 0) return;

    try {
      const { error } = await supabase
        .from('customers')
        .delete()
        .in('id', selectedCustomerIds);

      if (error) throw error;

      toastSuccess(t('customers.bulk_delete_success', { count: selectedCustomerIds.length }));
      setSelectedCustomerIds([]);
      setIsBulkDeleteModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
    } catch (error) {
      handleError(error as any, t('customers.bulk_delete_fail'));
    }
  };

  const filteredCustomers = useMemo(() => {
    const matchesOtherFilters = (c: Customer) => {
      // Category filter
      if (filter === 'measurements') {
        const hasMeasurements = c.measurements && Object.values(c.measurements).some(v => v !== undefined && v !== null && v !== '' && v !== 0);
        if (!hasMeasurements) return false;
      }
      if (filter === 'recent') {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        if (new Date(c.createdAt) < sevenDaysAgo) return false;
      }
      if (filter === 'test') {
        if (!c.isTest) return false;
      }
      if (filter === 'b2b') {
        if (!c.isB2B) return false;
      }
      if (filter === 'b2c') {
        if (c.isB2B) return false;
      }

      // Balance Filter
      const balance = customerBalances[c.id] || 0;
      if (balanceFilter === 'debtor' && balance <= 0) return false;
      if (balanceFilter === 'creditor' && balance >= 0) return false;
      if (balanceFilter === 'balanced' && balance !== 0) return false;

      return true;
    };

    const searchLower = debouncedSearch.toLowerCase().trim();
    const matchesSearchExact = (c: Customer) =>
      !searchLower || searchLower.split(/\s+/).every(term =>
        c.name.toLowerCase().includes(term) ||
        c.phone.includes(term) ||
        (c.companyName && c.companyName.toLowerCase().includes(term)) ||
        (c.trn && c.trn.includes(term)) ||
        (c.styles?.city && c.styles.city.toLowerCase().includes(term))
      );

    const sortCustomers = (list: Customer[]) => [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'ar');
      if (sortBy === 'date_asc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'balance_desc') {
        const balA = customerBalances[a.id] || 0;
        const balB = customerBalances[b.id] || 0;
        return balB - balA;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const exact = customers.filter(c => matchesOtherFilters(c) && matchesSearchExact(c));
    if (exact.length > 0 || !searchLower) return sortCustomers(exact);

    // Exact match found nothing -- voice search may have mis-transcribed a
    // letter in the name/company/city. Phone and TRN aren't fuzzy-matched:
    // they're digits, never spoken as words.
    const fuzzy = customers.filter(c =>
      matchesOtherFilters(c) &&
      fuzzyIncludes([c.name, c.companyName, c.styles?.city].filter(Boolean).join(' '), debouncedSearch)
    );
    return sortCustomers(fuzzy);
  }, [customers, debouncedSearch, filter, balanceFilter, customerBalances, sortBy]);

  // Sprint 2 pagination project (seen-cto-sprint2-pagination-task.md,
  // second batch): renders a page of filteredCustomers at a time instead
  // of every row matching the filter at once. Deliberately NOT a server
  // round-trip -- filteredCustomers (balance/fuzzy-search/sort, all
  // client-side) is unchanged, so "select all" and "export" (both read
  // filteredCustomers directly) still act on every matching customer, not
  // just the visible page. A real get_tenant_customers_page RPC exists
  // (same migration, verified) for a future pass that also moves the
  // underlying orders fetch server-side; this pass only reduces what's
  // rendered at once.
  const CUSTOMERS_PAGE_SIZE = 20;
  const [customersPage, setCustomersPage] = useState(0);
  useEffect(() => { setCustomersPage(0); }, [debouncedSearch, filter, balanceFilter, sortBy]);
  const pagedCustomers = useMemo(
    () => filteredCustomers.slice(customersPage * CUSTOMERS_PAGE_SIZE, (customersPage + 1) * CUSTOMERS_PAGE_SIZE),
    [filteredCustomers, customersPage]
  );



  if (isLoading) {
    return <PageSkeleton />;
  }

  return (
    <div className={cn("space-y-6 pb-20", isRtl ? "text-right" : "text-left")} dir={isRtl ? "rtl" : "ltr"}>
      <Header 
        tenantId={tenantId} 
        title={t('common.customers')} 
        subtitle={t('customers.subtitle')}
      >
        <div className="flex items-center gap-2">
          {canExport && (
          <button
            onClick={() => handleExportExcel()}
            className="bg-surface text-content border border-border h-11 px-4 rounded-2xl font-bold flex items-center gap-2 hover:bg-surface-muted transition-all text-sm cursor-pointer shadow-sm hover:border-brand/30"
            title={t('customers.export_excel_title')}
          >
            <FileSpreadsheet size={18} className="text-success" />
            <span className="hidden main-640:inline">{t('customers.export_excel')}</span>
          </button>
          )}

          {canCreate && (
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="bg-surface text-content border border-border h-11 px-4 rounded-2xl font-bold flex items-center gap-2 hover:bg-surface-muted transition-all text-sm cursor-pointer shadow-sm hover:border-brand/30"
              title={t('customers.import_excel_title')}
            >
              <Upload size={18} className="text-brand" />
              <span className="hidden main-640:inline">{t('customers.import_excel')}</span>
            </button>
          )}

          {canCreate && (
            <button
              id="tour-customers-add-btn"
              data-tour="customers-add-btn"
              onClick={openAddPage}
              className="bg-brand text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-brand/90 transition-all shadow-lg shadow-brand/10 text-sm main-640:text-base cursor-pointer"
            >
              <UserPlus size={20} />
              <span>{t('pos.add_new_customer')}</span>
            </button>
          )}
        </div>
      </Header>

      <CustomersFilters
        voiceSupported={voiceSupported}
        setSearch={setSearch}
        search={search}
        t={t}
        setShowAdvancedFilters={setShowAdvancedFilters}
        showAdvancedFilters={showAdvancedFilters}
        balanceFilter={balanceFilter}
        filter={filter}
        sortBy={sortBy}
        setSortBy={setSortBy}
        setFilter={setFilter}
        setBalanceFilter={setBalanceFilter}
        filteredCustomers={filteredCustomers}
      />

      {/* Customer Stats Summary Block. Four in a row only when each card has room
          for its title on one line: on a tablet "إجمالي / العملاء" broke
          (seen-merchant-trial-test-2026-11-26.md, phase 4). */}
      {customers.length > 0 && (
        <div className="grid grid-cols-2 main-1024:grid-cols-4 gap-3">
          <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-brand/20">
            <div className="w-9 h-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <Users size={16} />
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('dashboard.total_customers')}</span>
              <span className="text-sm main-640:text-base font-black text-content mt-1 block">{customers.length}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-brand/20">
            <div className="w-9 h-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
              <SlidersHorizontal size={16} />
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('customers.filter_results')}</span>
              <span className="text-sm main-640:text-base font-black text-brand mt-1 block">{filteredCustomers.length}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-danger/20">
            <div className="w-9 h-9 rounded-xl bg-[var(--seen-danger-bg)] text-danger flex items-center justify-center shrink-0">
              <ArrowDownLeft size={16} />
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('customers.stat_debtors')}</span>
              <span className="text-sm main-640:text-base font-black text-danger mt-1 block">
                {customers.filter(c => (customerBalances[c.id] || 0) > 0).length}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 p-4 bg-surface rounded-2xl border border-border/80 shadow-sm transition-all hover:border-success/20">
            <div className="w-9 h-9 rounded-xl bg-[var(--seen-success-bg)] text-success flex items-center justify-center shrink-0">
              <ArrowUpRight size={16} />
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-black text-content-muted leading-tight line-clamp-2">{t('customers.stat_creditors')}</span>
              <span className="text-sm main-640:text-base font-black text-success mt-1 block">
                {customers.filter(c => (customerBalances[c.id] || 0) < 0).length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Customer Rows List */}
      <CustomersList
        filteredCustomers={filteredCustomers}
        toggleSelectAll={toggleSelectAll}
        selectedCustomerIds={selectedCustomerIds}
        t={t}
        pagedCustomers={pagedCustomers}
        customerBalances={customerBalances}
        openDetails={openDetails}
        activeMenuId={activeMenuId}
        toggleSelectCustomer={toggleSelectCustomer}
        getInitials={getInitials}
        setActiveMenuId={setActiveMenuId}
        isRtl={isRtl}
        openStatement={openStatement}
        navigate={navigate}
        hasBodyMeasurements={hasBodyMeasurements}
        sendMeasurementsLink={sendMeasurementsLink}
        canEdit={canEdit}
        openEditModal={openEditModal}
        canDelete={canDelete}
        handleDelete={handleDelete}
        customerOrderCounts={customerOrderCounts}
        customerTotalPurchases={customerTotalPurchases}
        customers={customers}
        canCreate={canCreate}
        openAddPage={openAddPage}
        setSearch={setSearch}
        setFilter={setFilter}
        setBalanceFilter={setBalanceFilter}
        customersPage={customersPage}
        CUSTOMERS_PAGE_SIZE={CUSTOMERS_PAGE_SIZE}
        setCustomersPage={setCustomersPage}
      />

      {/* Floating Sticky Bulk Actions Bar */}
      <AnimatePresence>
        {selectedCustomerIds.length > 0 && (
          <CustomersBulkActionBar
            selectedCustomerIds={selectedCustomerIds}
            t={t}
            canExport={canExport}
            handleExportExcel={handleExportExcel}
            canDelete={canDelete}
            setIsBulkDeleteModalOpen={setIsBulkDeleteModalOpen}
            setSelectedCustomerIds={setSelectedCustomerIds}
          />
        )}
      </AnimatePresence>

      {/* Bulk Delete Modal */}
      <AnimatePresence>
        {isBulkDeleteModalOpen && (
          <CustomersBulkDeleteModal
            isRtl={isRtl}
            t={t}
            selectedCustomerIds={selectedCustomerIds}
            handleBulkDelete={handleBulkDelete}
            setIsBulkDeleteModalOpen={setIsBulkDeleteModalOpen}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDetailsOpen && selectedCustomer && (
          <CustomerDetailsModal
            customer={selectedCustomer}
            onClose={() => setIsDetailsOpen(false)}
            onEdit={() => { setIsDetailsOpen(false); openEditModal(selectedCustomer); }}
            orders={customerOrders}
            onNewOrder={() => navigate(newOrderPath('customers', selectedCustomer.id))}
            measurementUnit={measurementUnit} showMeasurements={hasBodyMeasurements}
            tenantId={tenantId} onDebtSettled={() => { void fetchCustomerOrders(selectedCustomer.id); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isStatementOpen && statementCustomer && (
          <CustomerStatementModal 
            customer={statementCustomer}
            orders={statementOrders}
            onClose={() => setIsStatementOpen(false)}
            onRefresh={() => openStatement(statementCustomer)}
            tenantId={tenantId}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isImportModalOpen && (
          <CustomerImportModal
            tenantId={tenantId}
            existingCustomers={customers}
            onClose={() => setIsImportModalOpen(false)}
            onImported={() => {
              queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
