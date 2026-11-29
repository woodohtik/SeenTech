import { CustomerOrgFields } from './customers/CustomerOrgFields';
import { CustomerPriceLevelFields } from './customers/CustomerPriceLevelFields';
import { canSeeMeasurements } from '../utils/measurementPrivacy';
import { MeasurementSelector } from './measurements/MeasurementSelector';
import { DialogDiv } from './ui/DialogFrame';
import React, { useState, useEffect, useMemo } from 'react';
import { useUnsavedWork } from '../lib/unsavedWork';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useMeasurementUnit } from '../hooks/useMeasurementUnit';
import { useFabricEstimateSettings } from '../hooks/useFabricEstimateSettings';
import { formatMeasurement, unitLabelKey } from '../utils/measurementUnits';
import { MEASUREMENT_KEYS, measurementLabelKey, measurementRows, measurementSetFor, WOMENS_MEASUREMENT_FIELDS } from '../constants/measurementFields';
import { useVerticalConfig } from '../hooks/useVerticalConfig';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatSaudiPhone } from '../utils/phoneUtils';
import { fuzzyIncludes } from '../utils/fuzzySearch';
import { Plus, Search, MoreVertical, UserPlus, Users, Phone, Ruler, Trash2, Edit2, History, ShoppingBag, ChevronLeft, X, Info, ExternalLink, Zap, ArrowUpDown, Filter, ArrowLeftRight, User, FileText, AlertCircle, FileSpreadsheet, CheckSquare, Square, SlidersHorizontal, Building2, DollarSign, Upload, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import * as XLSX from 'xlsx';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../lib/appErrors';
import { getCachedCustomers } from '../lib/offline/cacheSync';
import { isNetworkFailure } from '../lib/offline/outbox';
import { Customer, Measurements, Styles, Order, ThobeMeasurements } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { customerSchema } from '../lib/validations';
import { PriceDisplay } from './PriceDisplay';
import PageSkeleton from "./PageSkeleton";
import Header from './Header';
import { IconInput } from './ui/IconInput';
import { VoiceMicButton } from './ui/VoiceMicButton';
import { isSpeechRecognitionSupported } from '../hooks/useSpeechRecognition';
import VisualMeasurements from './VisualMeasurements';
import { useStaff } from '../contexts/StaffContext';
import { openWhatsApp, whatsappMessage } from '../utils/whatsapp';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../contexts/ToastContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useSafeMutation } from '../hooks/useSafeMutation';
import { logEmployeeAction } from '../services/employeeAuditService';
import { PermissionKey } from '../types';
import { SmartSelect } from './ui/SmartSelect';
import { Pagination } from './ui/Pagination';
import { cn } from '../lib/utils';

import { isRtlLang, localeOf } from '../lib/direction';
import CustomerDetailsModal from './customers/CustomerDetailsModal';
import CustomerStatementModal from './customers/CustomerStatementModal';
import CustomerImportModal from './customers/CustomerImportModal';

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
  const fabricEstimateSettings = useFabricEstimateSettings(tenantId);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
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

  const [isModalOpen, setIsModalOpen] = useState(false);
  // The customer window (with its measurements) holds off an update while open (update-delivery task 3.1).
  useUnsavedWork('customer-form', isModalOpen);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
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

  // Centralized Mutations for Secure, Strict Persistence
  const saveCustomerMutation = useSafeMutation(
    async ({ customerData, id }: { customerData: any; id?: string }) => {
      if (id) {
        const { error } = await supabase.from('customers').update(customerData).eq('id', id);
        if (error) throw error;
        
        if (currentStaff) {
          await logEmployeeAction(
            tenantId,
            currentStaff.id,
            currentStaff.name,
            'edit_measurements',
            t('customers.audit_edit_measurements', { name: customerData.name })
          );
        }
      } else {
        const { error } = await supabase.from('customers').insert(customerData);
        if (error) throw error;
      }
    },
    {
      onSuccess: () => {
        setIsModalOpen(false);
        setEditingCustomer(null);
        reset();
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
      }
    }
  );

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

  const { register, handleSubmit, reset, setValue, getValues, watch, control, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      companyName: '',
      trn: '',
      notes: '',
      isTest: false,
      isB2B: false,
      priceLevel: 'retail',
      creditLimit: '',
      contactName: '',
      contactPhone: '',
      deliveryAddresses: [],
      paymentDepositPercent: '',
      paymentDueDays: '',
      address: '',
      city: '',
      measurements: {
        length: 0,
        shoulder: 0,
        chest: 0,
        waist: 0,
        hips: 0,
        sleeve: 0,
        neck: 0,
        collarType: 'classic',
        cuffType: 'square',
        pocketType: 'hidden',
        chestStyle: 'plain',
        shoulderStyle: 'plain'
      },
      styles: {
        neckShape: 'round',
        sleeveStyle: 'normal',
        pocketType: 'none'
      }
    }
  });

  const watchMeasurements = watch('measurements');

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

      return (data || []).map(c => ({
        ...c,
        isTest: c.is_test,
        isB2B: !!c.company_name,
        priceLevel: c.price_level === 'wholesale' ? 'wholesale' : 'retail',
        creditLimit: c.credit_limit == null ? '' : Number(c.credit_limit),
        contactName: c.contact_name || '',
        contactPhone: c.contact_phone || '',
        deliveryAddresses: c.delivery_addresses || [],
        paymentDepositPercent: c.payment_deposit_percent ? Number(c.payment_deposit_percent) : '',
        paymentDueDays: c.payment_due_days ? Number(c.payment_due_days) : '',
        companyName: c.company_name,
        trn: c.vat_number,
        createdAt: c.created_at,
        tenantId: c.tenant_id,
        measurementsToken: c.measurements_token
      }) as unknown as Customer);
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

  const onSubmit = async (data: any) => {
    if (!tenantId) return;

    const permission = editingCustomer ? 'customers.edit' : 'customers.create';
    const allowed = await checkPermission(permission, t('customers.manage_customers'));
    if (!allowed) return;
    
    // Explicitly destructure out the fields that are NOT in the customers table.
    const { 
      address, 
      city, 
      latitude, 
      longitude, 
      companyName, 
      trn, 
      isB2B, 
      isTest, 
      priceLevel,
      creditLimit,
      contactName,
      contactPhone,
      deliveryAddresses,
      paymentDepositPercent,
      paymentDueDays,
      ...restData 
    } = data as any;

    // Nest the geographical data inside styles so we don't need a DB migration
    const updatedStyles = {
        ...(data.styles || {}),
        address,
        city,
        latitude,
        longitude
    };

    const customerData: any = {
      name: data.name,
      phone: formatSaudiPhone(data.phone),
      email: data.email || null,
      notes: data.notes || null,
      measurements: data.measurements || {},
      styles: updatedStyles,
      company_name: companyName ? companyName : null,
      vat_number: trn ? trn : null,
      tenant_id: tenantId,
      updated_at: new Date().toISOString(),
      is_test: !!isTest,
      // A fabric store's price level and credit limit (seen-open-verticals-task.md, wave 1).
      price_level: priceLevel === 'wholesale' ? 'wholesale' : 'retail',
      credit_limit: Number(creditLimit) > 0 ? Number(creditLimit) : null,
      contact_name: (contactName || '').trim() || null,
      contact_phone: (contactPhone || '').trim() || null,
      delivery_addresses: ((deliveryAddresses || []) as string[]).map((a) => a.trim()).filter(Boolean).slice(0, 5),
      payment_deposit_percent: Number(paymentDepositPercent) > 0 ? Number(paymentDepositPercent) : 0,
      payment_due_days: Number(paymentDueDays) > 0 ? Math.floor(Number(paymentDueDays)) : 0,
    };

    if (!editingCustomer) {
      customerData.created_at = new Date().toISOString();
    }

    try {
      await saveCustomerMutation.mutateAsync({ customerData, id: editingCustomer?.id });
      // Centralized success handler inside useSafeMutation handles success toast, resetting, closing, and refreshing!
    } catch (error) {
      // Error is caught and displayed securely by the hook
    }
  };

  const onInvalidSubmit = (formErrors: any) => {
    const missingFields: string[] = [];
    if (formErrors.name) missingFields.push(t('login.full_name'));
    if (formErrors.phone) missingFields.push(t('onboarding.fields.phone'));
    if (formErrors.companyName) missingFields.push(t('customers.company_name'));
    if (formErrors.trn) missingFields.push(t('customers.trn'));

    const msg = missingFields.length > 0
      ? t('customers.missing_fields_prompt', { fields: missingFields.join(t('common.list_separator')) })
      : t('customers.fill_required_fields');
    toastError(msg);

    setTimeout(() => {
      const errorTarget = document.querySelector('.ring-danger, [aria-invalid="true"]');
      if (errorTarget) {
        errorTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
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

  const openEditModal = (customer: Customer) => {
    setEditingCustomer(customer);
    
    // Map the stored nested geographical data back to the top-level form fields
    const formData = {
      ...customer,
      address: customer.styles?.address || '',
      city: customer.styles?.city || '',
      latitude: customer.styles?.latitude ? Number(customer.styles.latitude) : undefined,
      longitude: customer.styles?.longitude ? Number(customer.styles.longitude) : undefined,
      companyName: customer.companyName || '',
      trn: customer.trn || '',
      isTest: customer.isTest || false,
      priceLevel: ((customer as any).priceLevel === 'wholesale' ? 'wholesale' : 'retail') as 'retail' | 'wholesale',
      creditLimit: (customer as any).creditLimit ?? '',
      contactName: (customer as any).contactName ?? '',
      contactPhone: (customer as any).contactPhone ?? '',
      deliveryAddresses: (customer as any).deliveryAddresses ?? [],
      paymentDepositPercent: (customer as any).paymentDepositPercent ?? '',
      paymentDueDays: (customer as any).paymentDueDays ?? '',
    };
    
    reset(formData);
    setIsModalOpen(true);
  };


  // Sends the public /measurements/:token link (server-issued, unguessable --
  // see docs/superpowers/specs/2026-11-08-customer-measurements-public-form-design.md)
  // over WhatsApp, reusing the exact same direct-send pattern as Orders.tsx's
  // sendTrackingLink.
  // P4 (OPERATIONS-16 / SECURITY-10): every send is a fresh 7-day link (the
  // previous one stops working).
  const sendMeasurementsLink = async (customer: Customer) => {
    if (!customer.phone) return;
    const { data: link, error: linkError } = await supabase.rpc('issue_measurements_link', { p_customer_id: customer.id });
    if (linkError || !link?.token) {
      handleError(linkError as any, t('customers.measurements_link_failed'));
      return;
    }
    // The shop's "measurements link" template (seen-whatsapp-templates-task.md).
    const message = whatsappMessage('measurements_link', { customerName: customer.name, measurementsToken: link.token });
    openWhatsApp({ phone: customer.phone, message, kind: 'customer' });
  };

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

  const VISUAL_LABELS: Record<string, string> = {
    'classic': t('customers.visual_classic'),
    'mandarin': t('customers.visual_mandarin'),
    'square': t('customers.visual_square'),
    'round': t('customers.visual_round'),
    'hidden': t('inventory.status_hidden'),
    'visible': t('inventory.status_visible'),
    'plain': t('inventory.chest_plain'),
    'pleated': t('customers.visual_pleated'),
    'padded': t('customers.visual_padded'),
    'double': t('customers.visual_double')
  };

  const VISUAL_ICONS: Record<string, React.ReactNode> = {
    'classic': <div className="w-10 h-5 border-2 border-current rounded-t-xl" />,
    'mandarin': <div className="w-10 h-3 border-2 border-current rounded-t-md" />,
    'square': <div className="w-8 h-8 border-2 border-current" />,
    'round': <div className="w-8 h-8 border-2 border-current rounded-full" />,
    'hidden': <div className="w-8 h-8 border-2 border-dashed border-current opacity-50" />,
    'visible': <div className="w-8 h-8 border-2 border-current rounded-b-xl" />,
    'plain': <div className="w-10 h-10 border-2 border-current" />,
    'pleated': <div className="w-10 h-10 border-2 border-current flex gap-1.5 px-1.5"><div className="w-0.5 h-full bg-current"/><div className="w-0.5 h-full bg-current"/><div className="w-0.5 h-full bg-current"/></div>,
    'padded': <div className="w-10 h-10 border-2 border-current flex items-center justify-center"><div className="w-8 h-3 bg-current opacity-20"/></div>,
    'double': <div className="w-10 h-10 border-2 border-current flex flex-col gap-1.5 p-1.5"><div className="h-0.5 w-full bg-current"/><div className="h-0.5 w-full bg-current"/></div>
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
            .map((row) => `${t(row.labelKey)}: ${row.note}`).join('؛ ') || '-',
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
            className="bg-surface text-content border border-border px-4 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-surface-muted transition-all text-sm cursor-pointer shadow-sm hover:border-brand/30"
            title={t('customers.export_excel_title')}
          >
            <FileSpreadsheet size={18} className="text-success" />
            <span className="hidden main-640:inline">{t('customers.export_excel')}</span>
          </button>
          )}

          {canCreate && (
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="bg-surface text-content border border-border px-4 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-surface-muted transition-all text-sm cursor-pointer shadow-sm hover:border-brand/30"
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
              onClick={() => { setEditingCustomer(null); reset({}); setIsModalOpen(true); }}
              className="bg-brand text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-brand/90 transition-all shadow-lg shadow-brand/10 text-sm main-640:text-base cursor-pointer"
            >
              <UserPlus size={20} />
              <span>{t('pos.add_new_customer')}</span>
            </button>
          )}
        </div>
      </Header>

      <div className="space-y-4">
        <div className="flex flex-col main-900:flex-row gap-3">
          {/* Search Box */}
          <div id="tour-customers-search" data-tour="customers-search" className="flex-1">
            <IconInput
              type="text"
              startIcon={Search}
              endIcon={(() => {
                const icons = [
                  voiceSupported ? (
                    <span key="mic" className="me-2 inline-flex">
                      <VoiceMicButton onResult={setSearch} />
                    </span>
                  ) : null,
                  search ? (
                    <button
                      key="clear"
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-content-muted hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  ) : null,
                ].filter(Boolean);
                return icons.length > 0 ? icons : undefined;
              })()}
              placeholder={t('customers.search_placeholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Action & Filter Controls */}
          <div className="flex flex-nowrap items-center gap-2 shrink-0">
            {/* Advanced Filters Drawer Toggle Button */}
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={cn(
                "px-3 main-640:px-4 py-3 rounded-2xl border font-bold flex items-center gap-2 transition-all cursor-pointer text-sm shadow-sm relative shrink-0",
                showAdvancedFilters || balanceFilter !== 'all' || filter === 'b2b' || filter === 'b2c'
                  ? "bg-brand/10 text-brand border-brand/30"
                  : "bg-surface text-content border-border hover:bg-surface-muted"
              )}
            >
              <SlidersHorizontal size={18} />
              <span>{t('customers.filters')}</span>
              {(balanceFilter !== 'all' || filter === 'b2b' || filter === 'b2c') && (
                <span className="w-2.5 h-2.5 rounded-full bg-brand animate-pulse" />
              )}
            </button>

            {/* Sort Select Dropdown */}
            <SmartSelect
              value={sortBy}
              onChange={(v) => setSortBy(v as any)}
              className="w-auto min-w-[130px] main-640:min-w-[180px] rounded-2xl px-3 main-640:px-4 py-3 text-sm"
              options={[
                { value: 'date', label: t('customers.sort_recent') },
                { value: 'date_asc', label: t('customers.sort_oldest') },
                { value: 'name', label: t('customers.sort_name') },
                { value: 'balance_desc', label: t('customers.sort_highest_debt') },
              ]}
            />
          </div>
        </div>

        {/* Advanced Filters Panel Expansion */}
        <AnimatePresence>
          {showAdvancedFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden bg-surface p-4 main-640:p-6 rounded-3xl border border-border shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h4 className="text-sm font-black text-content flex items-center gap-2">
                  <Filter size={16} className="text-brand" />
                  <span>{t('customers.advanced_filters')}</span>
                </h4>
                <button
                  onClick={() => {
                    setFilter('all');
                    setBalanceFilter('all');
                    setSearch('');
                  }}
                  className="text-sm font-bold text-brand hover:underline cursor-pointer"
                >
                  {t('customers.reset_all_filters')}
                </button>
              </div>

              <div className="grid grid-cols-1 main-720:grid-cols-2 main-900:grid-cols-3 gap-4">
                {/* Filter by Type */}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-content-muted">{t('customers.filter_type_label')}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: t('common.all') },
                      { id: 'b2c', label: t('customers.filter_b2c') },
                      { id: 'b2b', label: t('customers.filter_b2b') },
                      { id: 'test', label: t('orders.test_data_badge') },
                    ].map(typeItem => (
                      <button
                        key={typeItem.id}
                        onClick={() => setFilter(typeItem.id as any)}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-sm font-bold border transition-all cursor-pointer",
                          filter === typeItem.id
                            ? "bg-brand text-white border-brand shadow-sm"
                            : "bg-surface-muted text-content-muted border-border hover:text-content"
                        )}
                      >
                        {typeItem.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter by Balance */}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-content-muted">{t('customers.filter_balance_label')}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: t('common.all') },
                      { id: 'debtor', label: t('customers.balance_status_debtor') },
                      { id: 'creditor', label: t('customers.balance_status_creditor') },
                      { id: 'balanced', label: t('customers.filter_balanced_zero') },
                    ].map(balItem => (
                      <button
                        key={balItem.id}
                        onClick={() => setBalanceFilter(balItem.id as any)}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-sm font-bold border transition-all cursor-pointer",
                          balanceFilter === balItem.id
                            ? "bg-brand text-white border-brand shadow-sm"
                            : "bg-surface-muted text-content-muted border-border hover:text-content"
                        )}
                      >
                        {balItem.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter by Measurements */}
                <div className="space-y-2">
                  <label className="text-sm font-bold text-content-muted">{t('customers.filter_measurements_label')}</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'all', label: t('common.all') },
                      { id: 'measurements', label: t('customers.filter_has_measurements') },
                      { id: 'recent', label: t('customers.filter_registered_7_days') },
                    ].map(mItem => (
                      <button
                        key={mItem.id}
                        onClick={() => setFilter(mItem.id as any)}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-sm font-bold border transition-all cursor-pointer",
                          filter === mItem.id
                            ? "bg-brand text-white border-brand shadow-sm"
                            : "bg-surface-muted text-content-muted border-border hover:text-content"
                        )}
                      >
                        {mItem.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Filter Chips Bar */}
        {/* The filters wrap from a tablet up instead of running off the edge ("بيانا…"). */}
        <div className="flex overflow-x-auto main-640:overflow-visible main-640:flex-wrap pb-1.5 gap-2 scrollbar-hide select-none w-full items-center">
          {[
            { id: 'all', label: t('common.all'), icon: Users },
            { id: 'measurements', label: t('customers.filter_measurements'), icon: Ruler },
            { id: 'b2c', label: t('customers.chip_b2c'), icon: User },
            { id: 'b2b', label: t('customers.chip_b2b'), icon: Building2 },
            { id: 'recent', label: t('customers.filter_recent'), icon: History },
            { id: 'test', label: t('common.test_data'), icon: Zap },
          ].map((chip) => (
            <button
              key={chip.id}
              onClick={() => setFilter(chip.id as any)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-black transition-all border shrink-0 whitespace-nowrap cursor-pointer",
                filter === chip.id 
                  ? "bg-brand border-brand text-white shadow-md shadow-brand/20 scale-102" 
                  : "bg-surface border-border text-content-muted hover:border-brand/30 hover:text-brand"
              )}
            >
              <chip.icon size={15} />
              <span>{chip.label}</span>
              {filter === chip.id && (
                <span className="bg-white/20 px-2 py-0.5 rounded-full text-sm">
                  {filteredCustomers.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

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
      <div className="space-y-3">
        {/* Row Header - Desktop only */}
        {filteredCustomers.length > 0 && (
          <div className="hidden main-900:grid grid-cols-12 gap-4 px-6 py-4 bg-surface rounded-2xl text-sm font-black text-content-muted border border-border/80 shadow-sm items-center">
            <div className="col-span-1 flex items-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSelectAll();
                }}
                className={cn(
                  "p-1.5 rounded-lg transition-all cursor-pointer flex items-center justify-center shrink-0 border",
                  selectedCustomerIds.length > 0 && selectedCustomerIds.length === filteredCustomers.length
                    ? "bg-brand border-brand text-white shadow-sm"
                    : "bg-surface-muted/80 text-content-muted border-border hover:text-brand hover:border-brand/40 hover:bg-brand/5"
                )}
                title={selectedCustomerIds.length > 0 && selectedCustomerIds.length === filteredCustomers.length ? t('customers.deselect_all') : t('inventory.select_all')}
              >
                {selectedCustomerIds.length > 0 && selectedCustomerIds.length === filteredCustomers.length ? (
                  <CheckSquare size={13} />
                ) : (
                  <Square size={13} />
                )}
              </button>
            </div>
            <div className="col-span-3">{t('common.customer')}</div>
            <div className="col-span-2">{t('onboarding.fields.phone')}</div>
            <div className="col-span-1">{t('dashboard.orders_count')}</div>
            <div className="col-span-2">{t('customers.total_purchases')}</div>
            <div className="col-span-2">{t('customers.balance')}</div>
            <div className="col-span-1 text-end"></div>
          </div>
        )}

        {pagedCustomers.length > 0 ? (
          pagedCustomers.map((customer, index) => {
            const isSelected = selectedCustomerIds.includes(customer.id);
            const balance = customerBalances[customer.id] || 0;
            return (
              <motion.div
                layout
                key={customer.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => openDetails(customer)}
                className={cn(
                  "bg-surface rounded-2xl border transition-all group relative p-3 main-640:p-4 main-900:p-6 cursor-pointer select-none",
                  activeMenuId === customer.id ? "z-40" : "z-10",
                  isSelected
                    ? "border-brand ring-2 ring-brand/30 bg-brand/5 shadow-md"
                    : "border-border shadow-sm hover:shadow-lg hover:border-brand/40 hover:-translate-y-0.5 active:scale-[0.99]"
                )}
              >
                {/* Desktop 12-col grid row vs Mobile/Tablet Card Layout */}
                <div className="flex flex-col gap-3 main-900:grid main-900:grid-cols-12 main-900:gap-4 main-900:items-center">
                  
                  {/* MOBILE & TABLET HEADER (< lg) */}
                  <div className="flex main-900:hidden items-center justify-between gap-3 border-b border-border/50 pb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectCustomer(customer.id);
                        }}
                        className={cn(
                          "p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0",
                          isSelected
                            ? "bg-brand text-white shadow-md shadow-brand/20 scale-105"
                            : "bg-surface-muted/90 text-content-muted hover:text-brand hover:bg-brand/10 border border-border"
                        )}
                        title={isSelected ? t('customers.deselect_customer') : t('customers.select_customer')}
                      >
                        {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                      </button>

                      <div className="w-9 h-9 bg-brand/10 text-brand rounded-xl flex items-center justify-center text-sm font-black shadow-inner shrink-0">
                        {getInitials(customer.name)}
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-sm font-black text-content flex items-center gap-1.5 hover:text-brand transition-colors">
                          <span className="truncate">{customer.name}</span>
                          {customer.isB2B && (
                            <span className="bg-brand/10 text-brand px-1.5 py-0.5 rounded-md text-sm font-black shrink-0">B2B</span>
                          )}
                        </h3>
                        <span className="text-sm font-bold text-content-muted/80">
                          #{String(index + 1).padStart(2, '0')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {customer.isTest && (
                        <span className="bg-[var(--seen-warning-bg)] text-warning px-2 py-0.5 rounded-md text-sm font-black flex items-center gap-0.5">
                          <Zap size={8} />
                          {t('common.test_data')}
                        </span>
                      )}

                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenuId(activeMenuId === customer.id ? null : customer.id);
                          }}
                          className={cn(
                            "p-2 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 border border-border/60 bg-surface-muted/30 hover:scale-105",
                            activeMenuId === customer.id ? "bg-brand/10 text-brand border-brand/30" : ""
                          )}
                          title={t('common.actions')}
                        >
                          <MoreVertical size={16} />
                        </button>

                        <AnimatePresence>
                          {activeMenuId === customer.id && (
                            <>
                              <div role="dialog" aria-modal="true" 
                                className="fixed inset-0 z-30 cursor-default" 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveMenuId(null);
                                }}
                              />
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                                className={cn(
                                  "absolute z-50 bg-surface/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl p-2 min-w-[180px] main-640:min-w-[200px] flex flex-col gap-0.5 mt-1.5 top-full",
                                  isRtl ? "left-0 origin-top-left" : "right-0 origin-top-right"
                                )}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="px-2.5 py-1 text-sm font-black text-content-muted/80 uppercase text-start border-b border-border/40 mb-1">
                                  {t('customers.customer_options')}
                                </div>

                                <button 
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    openDetails(customer);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('customers.view_full_profile')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                    <Info size={12} />
                                  </div>
                                </button>

                                <button 
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    openStatement(customer);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('customers.account_statement')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                    <FileText size={12} />
                                  </div>
                                </button>

                                <button 
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    navigate(`/orders?customerId=${customer.id}`);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('orders.create_new_order')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                    <Plus size={12} />
                                  </div>
                                </button>

                                {/* Only for an activity that takes measurements (Phase 4). */}
                                {hasBodyMeasurements && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    sendMeasurementsLink(customer);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('customers.send_measurements_link')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                    <Ruler size={12} />
                                  </div>
                                </button>
                                )}

                                {canEdit && (
                                  <>
                                    <div className="h-px bg-border/60 my-1" />
                                    <button 
                                      type="button"
                                      onClick={() => {
                                        setActiveMenuId(null);
                                        openEditModal(customer);
                                      }}
                                      className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                    >
                                      <span className="truncate">{t('common.edit')}</span>
                                      <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand/80 transition-all">
                                        <Edit2 size={12} />
                                      </div>
                                    </button>
                                  </>
                                )}

                                {canDelete && (
                                  <button 
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuId(null);
                                      handleDelete(customer.id);
                                    }}
                                    className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-danger hover:text-danger/90 hover:bg-danger/5 transition-all cursor-pointer group"
                                  >
                                    <span className="truncate">{t('common.delete')}</span>
                                    <div className="w-6 h-6 rounded-lg bg-[var(--seen-danger-bg)] flex items-center justify-center shrink-0 group-hover:bg-danger/15 text-danger transition-all">
                                      <Trash2 size={12} />
                                    </div>
                                  </button>
                                )}
                              </motion.div>
                            </>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>

                  {/* MOBILE & TABLET INFO GRID (< lg) */}
                  <div className="grid main-900:hidden grid-cols-2 main-640:grid-cols-4 gap-2 text-sm">
                    {/* Phone */}
                    <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                      <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                        <Phone size={10} className="text-brand shrink-0" />
                        {t('onboarding.fields.phone')}
                      </span>
                      <a 
                        href={`tel:${customer.phone}`} 
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex min-h-11 items-center font-bold text-content hover:text-brand transition-colors dir-ltr text-right truncate text-sm"
                      >
                        {customer.phone}
                      </a>
                    </div>

                    {/* Orders count */}
                    <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                      <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                        <ShoppingBag size={10} className="text-brand shrink-0" />
                        {t('dashboard.orders_count')}
                      </span>
                      <span className="font-black text-brand text-sm">
                        {customerOrderCounts[customer.id] || 0}
                      </span>
                    </div>

                    {/* Total purchases */}
                    <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                      <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                        <DollarSign size={10} className="text-brand shrink-0" />
                        {t('customers.total_purchases_short')}
                      </span>
                      <span className="font-black text-content text-sm">
                        <PriceDisplay amount={customerTotalPurchases[customer.id] || 0} />
                      </span>
                    </div>

                    {/* Balance */}
                    <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                      <span className="text-sm font-bold text-content-muted">
                        {t('customers.balance')}
                      </span>
                      <div className="flex items-center">
                        {(() => {
                          if (balance > 0) {
                            return (
                              <span className="bg-[var(--seen-danger-bg)] text-danger border border-danger/20 px-2 py-0.5 rounded-md text-sm font-black flex items-center gap-1 truncate">
                                <span className="w-1.5 h-1.5 bg-danger rounded-full animate-pulse shrink-0" />
                                <span>{t('customers.debtor')}:</span>
                                <PriceDisplay amount={balance} />
                              </span>
                            );
                          } else if (balance < 0) {
                            return (
                              <span className="bg-[var(--seen-success-bg)] text-success border border-success/20 px-2 py-0.5 rounded-md text-sm font-black flex items-center gap-1 truncate">
                                <span className="w-1.5 h-1.5 bg-success rounded-full shrink-0" />
                                <span>{t('customers.creditor')}:</span>
                                <PriceDisplay amount={Math.abs(balance)} />
                              </span>
                            );
                          } else {
                            return (
                              <span className="text-content-muted font-bold text-sm bg-surface-muted border border-border/50 px-2 py-0.5 rounded-md">
                                0
                              </span>
                            );
                          }
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* DESKTOP COLUMNS (main-900:grid main-900:grid-cols-12) */}
                  
                  {/* Col 1: Checkbox + Number (main-900:col-span-1) */}
                  <div className="hidden main-900:flex col-span-1 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectCustomer(customer.id);
                      }}
                      className={cn(
                        "p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0",
                        isSelected
                          ? "bg-brand text-white shadow-md shadow-brand/20 scale-105"
                          : "bg-surface-muted/90 text-content-muted hover:text-brand hover:bg-brand/10 border border-border"
                      )}
                      title={isSelected ? t('customers.deselect_customer') : t('customers.select_customer')}
                    >
                      {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                    </button>
                    <span className="inline-flex items-center justify-center bg-surface-muted border border-border/60 text-sm font-black text-content-muted w-6.5 h-6.5 rounded-full shrink-0 shadow-inner">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  {/* Col 2: Name & Type & Initials (main-900:col-span-3) */}
                  <div className="hidden main-900:flex col-span-3 items-center gap-3">
                    <div className="w-10 h-10 bg-brand/10 text-brand rounded-xl flex items-center justify-center text-sm font-black shadow-inner shrink-0">
                      {getInitials(customer.name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-black text-content flex items-center gap-1.5 hover:text-brand transition-colors">
                        <span className="truncate">{customer.name}</span>
                        {customer.isB2B && (
                          <span className="bg-brand/10 text-brand px-1.5 py-0.5 rounded-md text-sm font-black shrink-0">B2B</span>
                        )}
                      </h3>
                      {customer.isTest && (
                        <span className="inline-flex bg-[var(--seen-warning-bg)] text-warning px-1.5 py-0.5 rounded-md text-sm font-black mt-0.5 items-center gap-0.5">
                          <Zap size={8} />
                          {t('common.test_data')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Col 3: Phone Number (main-900:col-span-2) */}
                  <div className="hidden main-900:flex col-span-2 items-center justify-start gap-2 text-sm text-content-muted">
                    <a 
                      href={`tel:${customer.phone}`} 
                      onClick={(e) => e.stopPropagation()}
                      className="text-sm text-content-muted font-bold flex min-h-11 items-center gap-1 hover:text-brand transition-colors"
                    >
                      <Phone size={12} className="text-brand shrink-0" />
                      <span>{customer.phone}</span>
                    </a>
                  </div>

                  {/* Col 4: Number of Orders (main-900:col-span-1) */}
                  <div className="hidden main-900:flex col-span-1 items-center justify-start gap-2 text-sm text-content">
                    <span className="bg-brand/10 text-brand px-2.5 py-0.5 rounded-lg text-sm font-black">
                      {customerOrderCounts[customer.id] || 0}
                    </span>
                  </div>

                  {/* Col 5: Total Purchase Amount (main-900:col-span-2) */}
                  <div className="hidden main-900:flex col-span-2 items-center justify-start gap-2 text-sm text-content">
                    <span className="font-bold text-content">
                      <PriceDisplay amount={customerTotalPurchases[customer.id] || 0} />
                    </span>
                  </div>

                  {/* Col 6: Financial Balance (main-900:col-span-2) */}
                  <div className="hidden main-900:flex col-span-2 items-center justify-start gap-2">
                    {(() => {
                      if (balance > 0) {
                        return (
                          <span className="bg-[var(--seen-danger-bg)] text-danger border border-danger/20 px-2.5 py-1 rounded-full text-sm font-black whitespace-nowrap flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 bg-danger rounded-full animate-pulse shrink-0" />
                            <span>{t('customers.debtor')}:</span>
                            <PriceDisplay amount={balance} />
                          </span>
                        );
                      } else if (balance < 0) {
                        return (
                          <span className="bg-[var(--seen-success-bg)] text-success border border-success/20 px-2.5 py-1 rounded-full text-sm font-black whitespace-nowrap flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 bg-success rounded-full shrink-0" />
                            <span>{t('customers.creditor')}:</span>
                            <PriceDisplay amount={Math.abs(balance)} />
                          </span>
                        );
                      } else {
                        return (
                          <span className="text-content-muted font-bold text-sm bg-surface-muted/60 border border-border/50 px-2.5 py-1 rounded-full">
                            0
                          </span>
                        );
                      }
                    })()}
                  </div>

                  {/* Col 7: Actions (Desktop only) */}
                  <div className="hidden main-900:flex col-span-1 items-center justify-end">
                    <div className="relative flex items-center justify-end">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuId(activeMenuId === customer.id ? null : customer.id);
                        }}
                        className={cn(
                          "p-2 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 border border-border/60 bg-surface-muted/30 hover:scale-105",
                          activeMenuId === customer.id ? "bg-brand/10 text-brand border-brand/30" : ""
                        )}
                        title={t('common.actions')}
                      >
                        <MoreVertical size={16} />
                      </button>

                      <AnimatePresence>
                        {activeMenuId === customer.id && (
                          <>
                            {/* Overlay specifically to catch close clicks */}
                            <div role="dialog" aria-modal="true" 
                              className="fixed inset-0 z-30 cursor-default" 
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(null);
                              }}
                            />
                            
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95, y: -10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: -10 }}
                              className={cn(
                                "absolute z-50 bg-surface/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl p-2 min-w-[180px] main-640:min-w-[200px] flex flex-col gap-0.5 mt-1.5 top-full",
                                isRtl ? "left-0 origin-top-left" : "right-0 origin-top-right"
                              )}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="px-2.5 py-1 text-sm font-black text-content-muted/80 uppercase text-start border-b border-border/40 mb-1">
                                {t('customers.customer_options')}
                              </div>

                              {/* View Profile */}
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  openDetails(customer);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('customers.view_full_profile')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <Info size={12} />
                                </div>
                              </button>

                              {/* Account Statement */}
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  openStatement(customer);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('customers.account_statement')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <FileText size={12} />
                                </div>
                              </button>

                              {/* Create New Order */}
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  navigate(`/orders?customerId=${customer.id}`);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('orders.create_new_order')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <Plus size={12} />
                                </div>
                              </button>

                              {/* Send Measurements Link */}
                              {/* Only for an activity that takes measurements (Phase 4). */}
                              {hasBodyMeasurements && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  sendMeasurementsLink(customer);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('customers.send_measurements_link')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <Ruler size={12} />
                                </div>
                              </button>
                              )}

                              {canEdit && (
                                <>
                                  <div className="h-px bg-border/60 my-1" />
                                  <button 
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuId(null);
                                      openEditModal(customer);
                                    }}
                                    className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                  >
                                    <span className="truncate">{t('common.edit')}</span>
                                    <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand/80 transition-all">
                                      <Edit2 size={12} />
                                    </div>
                                  </button>
                                </>
                              )}

                              {canDelete && (
                                <button 
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    handleDelete(customer.id);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-danger hover:text-danger/90 hover:bg-danger/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('common.delete')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-[var(--seen-danger-bg)] flex items-center justify-center shrink-0 group-hover:bg-danger/15 text-danger transition-all">
                                    <Trash2 size={12} />
                                  </div>
                                </button>
                              )}
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                </div>
              </motion.div>
            );
          })
        ) : customers.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center bg-surface rounded-2xl border-2 border-dashed border-border text-content-muted">
            <div className="p-6 bg-brand/10 text-brand rounded-full mb-4">
              <UserPlus size={48} />
            </div>
            <h3 className="text-xl font-black text-content mb-2">{t('customers.no_customers_yet')}</h3>
            <p className="text-sm font-bold">{t('customers.add_first_customer_desc')}</p>
            {canCreate && (
              <button 
                onClick={() => { setEditingCustomer(null); reset({}); setIsModalOpen(true); }}
                className="mt-6 bg-brand text-white px-6 py-3 rounded-2xl font-black hover:bg-brand/90 transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-brand/10"
              >
                <UserPlus size={18} />
                <span>{t('customers.add_first_btn')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="py-20 flex flex-col items-center justify-center bg-surface rounded-2xl border-2 border-dashed border-border text-content-muted">
            <div className="p-6 bg-surface-muted rounded-full mb-4">
              <Search size={48} className="opacity-20" />
            </div>
            <h3 className="text-xl font-black text-content mb-2">{t('customers.no_results')}</h3>
            <p className="text-sm font-bold">{t('customers.no_results_desc')}</p>
            <button 
              onClick={() => { setSearch(''); setFilter('all'); setBalanceFilter('all'); }}
              className="mt-6 text-brand font-black hover:underline cursor-pointer"
            >
              {t('customers.reset_search')}
            </button>
          </div>
        )}
        <Pagination page={customersPage} pageSize={CUSTOMERS_PAGE_SIZE} total={filteredCustomers.length} onPageChange={setCustomersPage} />
      </div>

      {/* Floating Sticky Bulk Actions Bar */}
      <AnimatePresence>
        {selectedCustomerIds.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-slate-900/95 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-white/10 flex items-center gap-4 max-w-2xl w-[92vw] main-640:w-auto justify-between"
          >
            <div className="flex items-center gap-3 shrink-0">
              <span className="bg-brand text-white font-black px-2.5 py-1 rounded-xl text-sm animate-pulse">
                {selectedCustomerIds.length}
              </span>
              <span className="text-sm font-black text-slate-200 truncate">
                {t('customers.selected_for_actions')}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {canExport && (
              <button
                onClick={() => handleExportExcel()}
                className="bg-success hover:bg-success/90 text-white px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-all hover:scale-102 cursor-pointer border border-success/10 shadow-lg shadow-success/10"
                title={t('customers.export_selected_excel')}
              >
                <FileSpreadsheet size={14} />
                <span className="hidden main-640:inline">{t('customers.export_excel_short')}</span>
              </button>
              )}

              {canDelete && (
                <button
                  onClick={() => setIsBulkDeleteModalOpen(true)}
                  className="bg-danger hover:bg-danger/90 text-white px-3.5 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition-all hover:scale-102 cursor-pointer border border-danger/10 shadow-lg shadow-danger/10"
                  title={t('customers.delete_selected_customers')}
                >
                  <Trash2 size={14} />
                  <span className="hidden main-640:inline">{t('customers.delete_selected_short')}</span>
                </button>
              )}

              <button
                onClick={() => setSelectedCustomerIds([])}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-500 hover:text-white transition-colors cursor-pointer"
                title={t('credit_notes.cancel_selection')}
              >
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Delete Modal */}
      <AnimatePresence>
        {isBulkDeleteModalOpen && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface p-6 main-640:p-8 rounded-3xl border border-border shadow-2xl max-w-md w-full text-start space-y-6"
              dir={isRtl ? "rtl" : "ltr"}
            >
              <div className="flex items-center gap-4 text-danger">
                <div className="p-3 bg-danger/10 rounded-2xl">
                  <AlertCircle size={32} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-content">{t('customers.bulk_delete_title')}</h3>
                  <p className="text-sm text-content-muted mt-1 font-medium">{t('customers.irreversible_action')}</p>
                </div>
              </div>

              <p className="text-sm font-bold text-content leading-relaxed">
                {t('customers.bulk_delete_confirm', { count: selectedCustomerIds.length })}
              </p>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={handleBulkDelete}
                  className="flex-1 bg-danger hover:bg-danger/90 text-white py-3 rounded-xl font-bold text-sm transition-all shadow-lg shadow-danger/20 cursor-pointer"
                >
                  {t('customers.confirm_bulk_delete')}
                </button>
                <button
                  onClick={() => setIsBulkDeleteModalOpen(false)}
                  className="px-6 py-3 bg-surface-muted text-content font-bold text-sm hover:bg-surface border border-border rounded-xl transition-all cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {isModalOpen && (
          <DialogDiv onClose={() => setIsModalOpen(false)} aria-labelledby="customer-form-title" className="fixed inset-0 z-[150] flex items-end main-640:items-center justify-center p-0 main-640:p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-[clamp(320px,94vw,1100px)] max-h-[92vh] main-640:max-h-[90vh] rounded-t-3xl main-640:rounded-3xl bg-[var(--surface)] shadow-2xl flex flex-col my-auto border border-border z-10 overflow-hidden"
              dir={isRtl ? "rtl" : "ltr"}
            >
              <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} className="flex flex-col flex-1 max-h-[90vh] overflow-hidden">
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
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDetailsOpen && selectedCustomer && (
          <CustomerDetailsModal
            customer={selectedCustomer}
            onClose={() => setIsDetailsOpen(false)}
            onEdit={() => { setIsDetailsOpen(false); openEditModal(selectedCustomer); }}
            orders={customerOrders}
            onNewOrder={() => navigate(`/orders?customerId=${selectedCustomer.id}`)}
            visualLabels={VISUAL_LABELS}
            visualIcons={VISUAL_ICONS}
            measurementUnit={measurementUnit}
            showMeasurements={hasBodyMeasurements}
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
