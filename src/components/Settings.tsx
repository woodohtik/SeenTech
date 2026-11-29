import { StarterKitSetting } from './settings/StarterKitSetting';
import { SizeSettingsSetting } from './settings/SizeSettingsSetting';
import { CurtainHemsSetting } from './settings/CurtainHemsSetting';
import { GarmentFabricDefaultsSetting } from './settings/GarmentFabricDefaultsSetting';
import { PosLengthStepSetting } from './settings/PosLengthStepSetting';
import { SmartSelect } from './ui/SmartSelect';
import React, { useState, useEffect, useRef } from 'react';
import BuildStamp from './BuildStamp';
import { FormGrid } from './ui/FormGrid';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatSaudiPhone } from '../utils/phoneUtils';
import { Store, MapPin, Phone, Globe, Bell, Shield, CreditCard, MessageSquare, CheckCircle2, AlertCircle, AlertTriangle, ChevronRight, ExternalLink, Zap, Upload, X as CloseIcon, Database, Trash2, ShieldCheck, Palette, FileText, HelpCircle, Layout, Mail, Printer, Hash, Search } from 'lucide-react';
import { supabase } from '../lib/supabase/client';
import { resolveTaxSettings } from '../utils/taxSettings';
import { handleError, OperationType } from '../lib/appErrors';
import { saveLastKnown, getLastKnown } from '../lib/offline/lastKnownCache';
import { isNetworkFailure } from '../lib/offline/outbox';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { PriceDisplay } from './PriceDisplay';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { settingsSchema } from '../lib/validations';
import Header from './Header';
import { useStaff } from '../contexts/StaffContext';
import { usePermissions } from '../hooks/usePermissions';
import ThemeSwitcher from './ThemeSwitcher';
import { IconInput } from './ui/IconInput';
import LocationPickerModal from './ui/LocationPickerModal';

import WarehouseManagement from './Inventory/WarehouseManagement';
import Staff from './Staff';
import RolePermissionsSettings from './RolePermissionsSettings';
import InvoiceLayoutSettings from './InvoiceLayoutSettings';
import PrinterSettings from './PrinterSettings';
import WhatsAppSettings from './WhatsAppSettings';
import BillingSettings from './BillingSettings';
import ZatcaOnboardingSettings from './ZatcaOnboardingSettings';
import ZatcaSubmissionsList from './ZatcaSubmissionsList';
import CategoriesSettings from './CategoriesSettings';

import Branding from './Branding';

import { deleteTestDataForTenant } from '../services/trialService';

import { isRtlLang, localeOf } from '../lib/direction';
import { useToast } from '../contexts/ToastContext';
import { isValidMeasurementUnit, type MeasurementUnit } from '../utils/measurementUnits';
import { DEFAULT_FABRIC_ESTIMATE_SETTINGS, normalizeFabricEstimateSettings } from '../utils/fabricEstimate';
import { useVerticalConfig } from '../hooks/useVerticalConfig';
import { measurementSetFor } from '../constants/measurementFields';
import { explainOr } from '../lib/userFacingError';
// P6 (SECURITY-11): the owner sees every support session in the shop.
const TenantSupportHistory = React.lazy(() => import('./TenantSupportHistory'));

interface SettingsProps {
  tenantId: string;
}

type TabType = 'profile' | 'appearance' | 'invoice' | 'printer' | 'tax' | 'zatca' | 'categories' | 'branches' | 'staff' | 'whatsapp' | 'billing' | 'notifications' | 'data';

interface SettingsData {
  name: string;
  phone: string;
  address: string;
  commercialRegister: string;
  city: string;
  postalCode: string;
  logoUrl: string;
  measurementUnit: MeasurementUnit;
  fabricEstimate?: { wasteCm: number; defaultWidthCm: number; narrowWidthCm: number };
  taxSettings: unknown;
  notificationSettings: unknown;
  ownerEmail?: string;
}

export default function Settings({ tenantId }: SettingsProps) {
  const { t, i18n } = useTranslation();
  const { capabilities: verticalCapabilities, vertical: verticalKey } = useVerticalConfig();
  const hasBodyMeasurements = measurementSetFor(verticalCapabilities.body_measurements).length > 0;
  const estimatesFabric = verticalCapabilities.body_measurements === 'thobe';
  const { error: toastError, warning: toastWarning } = useToast();
  const isRtl = isRtlLang(i18n.language);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = (searchParams.get('tab') as TabType) || 'profile';
  const setActiveTab = (tab: TabType) => {
    setSearchParams({ tab });
  };
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [isDeletingTestData, setIsDeletingTestData] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetResult, setResetResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [userEmail, setUserEmail] = useState<string>('');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const { currentStaff } = useStaff();

  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [highlightActiveTab, setHighlightActiveTab] = useState(false);
  // The active tab in view inside its own row (opened from a link such as
  // ?tab=staff it sat off-screen; seen-merchant-trial-test-2026-11-26.md, phase 4).
  useEffect(() => {
    const row = tabsContainerRef.current;
    const tab = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !tab) return;
    const rowBox = row.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    if (tabBox.left < rowBox.left || tabBox.right > rowBox.right) {
      row.scrollBy({ left: tabBox.left - rowBox.left - (rowBox.width - tabBox.width) / 2, behavior: 'smooth' });
    }
  }, [activeTab]);

  useEffect(() => {
    const handleSidebarSettingsClicked = () => {
      setHighlightActiveTab(true);
      
      setTimeout(() => {
        tabsContainerRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 100);

      const timer = setTimeout(() => {
        setHighlightActiveTab(false);
      }, 2000);

      return () => clearTimeout(timer);
    };

    window.addEventListener('sidebar_settings_clicked', handleSidebarSettingsClicked);
    
    // Smoothly scroll to the tabs when Settings component mounts
    handleSidebarSettingsClicked();

    return () => {
      window.removeEventListener('sidebar_settings_clicked', handleSidebarSettingsClicked);
    };
  }, []);

  useEffect(() => {
    const fetchUserEmail = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.email) {
          setUserEmail(user.email);
        } else if (currentStaff?.email) {
          setUserEmail(currentStaff.email);
        }
      } catch (err) {
        console.error('Failed to fetch user email:', err);
        if (currentStaff?.email) {
          setUserEmail(currentStaff.email);
        }
      }
    };
    fetchUserEmail();
  }, [currentStaff]);
  const { hasPermission } = usePermissions(currentStaff);

  const canEdit = hasPermission('settings.edit');
  const canViewWhatsApp = hasPermission('settings.whatsapp');
  const canViewBilling = hasPermission('settings.billing');
  const canViewNotifications = hasPermission('settings.notifications');
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(settingsSchema),
    shouldUnregister: false,
    defaultValues: {
      name: '',
      phone: '',
      address: '',
      commercialRegister: '',
      city: '',
      postalCode: '',
      currencySymbol: 'SR',
      measurementUnit: 'inch' as const,
      fabricEstimate: {
        wasteCm: DEFAULT_FABRIC_ESTIMATE_SETTINGS.wasteCm,
        defaultWidthCm: DEFAULT_FABRIC_ESTIMATE_SETTINGS.defaultWidthCm,
        narrowWidthCm: DEFAULT_FABRIC_ESTIMATE_SETTINGS.narrowWidthCm,
      },
      inventoryStrategy: 'decentralized' as const,
      logoUrl: '',
      taxSettings: {
        enabled: false,
        trn: '',
        legalName: '',
        vatRate: 15,
        tailoringTaxType: 'exclusive'
      },
      notificationSettings: {
        lowStock: true,
        newOrder: true,
        dailyClose: true,
        tomorrowDelivery: true
      }
    }
  });

  const currentStrategy = watch('inventoryStrategy');
  const taxEnabled = watch('taxSettings.enabled');
  const tailoringTaxType = watch('taxSettings.tailoringTaxType') || 'exclusive';

  // Phase 3 of seen-offline-coverage-and-performance-task.md: the fetch
  // itself is now a useQuery, with initialData seeded synchronously from
  // the same lastKnownCache (localStorage) snapshot Phase 2 already wrote
  // here -- same pattern as Suppliers.tsx/Reports.tsx. staleTime is
  // Infinity (not the usual 30s) specifically because this is a FORM: a
  // background revalidation calling reset() mid-edit would silently wipe
  // whatever the owner is typing. The query only ever (re)fetches on mount
  // or after an explicit invalidate (the settings-save handler below does
  // that itself once it knows the new values, rather than relying on a
  // stale-triggered refetch).
  const settingsQuery = useQuery<SettingsData | null>({
    queryKey: ['tenant_settings', tenantId],
    queryFn: async (): Promise<SettingsData | null> => {
      // Try to load via backend API endpoint (bypasses direct database restrictions securely)
      const { data: { session } } = await supabase.auth.getSession();
      const idToken = session?.access_token;
      const headers: HeadersInit = {};
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }

      let loadedData: any = null;
      try {
        const apiRes = await fetch('/api/tenant/settings', { headers });
        if (apiRes.ok) {
          loadedData = await apiRes.json();
        }
      } catch (apiErr) {
        console.warn('[Settings] Failed to fetch settings via API, falling back to direct Supabase:', apiErr);
      }

      if (loadedData) {
        const result: SettingsData = {
          name: loadedData.name || '',
          phone: loadedData.phone || '',
          address: loadedData.address || '',
          commercialRegister: loadedData.commercialRegister || '',
          city: loadedData.city || '',
          postalCode: loadedData.postalCode || '',
          logoUrl: loadedData.logoUrl || '',
          measurementUnit: isValidMeasurementUnit(loadedData.measurementUnit) ? loadedData.measurementUnit : 'inch',
          fabricEstimate: normalizeFabricEstimateSettings(loadedData.fabricEstimate),
          taxSettings: loadedData.taxSettings,
          notificationSettings: loadedData.notificationSettings,
        };
        saveLastKnown(tenantId, 'settings', result);
        return result;
      }

      const { data, error } = await supabase
        .from('tenants')
        .select('*')
        .eq('id', tenantId)
        .single();
      if (error) throw error;
      if (!data) return null;

      let rawTax = data.tax_settings as any;
      if (!rawTax) {
        try {
          const fallback = localStorage.getItem(`tenant_tax_settings_${tenantId}`);
          if (fallback) {
            rawTax = JSON.parse(fallback);
          }
        } catch (e) {
          console.error('Failed to load tax_settings from localStorage:', e);
        }
      }
      // One reading of the shop's tax settings (utils/taxSettings.ts); the
      // localStorage copy is only a fallback from the old direct-save path.
      const loadedTaxSettings = resolveTaxSettings(data, rawTax);

      const loadedNotificationSettings = rawTax?.notificationSettings || {
        lowStock: true,
        newOrder: true,
        dailyClose: true,
        tomorrowDelivery: true
      };

      const result: SettingsData = {
        name: data.name || '',
        phone: data.phone || '',
        address: data.address || '',
        commercialRegister: data.commercial_register || '',
        city: data.city || '',
        postalCode: data.postal_code || '',
        logoUrl: data.logo_url || '',
        measurementUnit: isValidMeasurementUnit(data.measurement_unit) ? data.measurement_unit : 'inch',
        fabricEstimate: normalizeFabricEstimateSettings(data.fabric_estimate_settings),
        taxSettings: loadedTaxSettings,
        notificationSettings: loadedNotificationSettings,
        ownerEmail: data.owner_email || undefined,
      };
      saveLastKnown(tenantId, 'settings', result);
      return result;
    },
    enabled: !!tenantId && tenantId !== 'saas_management',
    staleTime: Infinity,
    initialData: () => tenantId ? getLastKnown<SettingsData>(tenantId, 'settings')?.data : undefined,
  });
  const loading = settingsQuery.isLoading;

  useEffect(() => {
    const d = settingsQuery.data;
    if (!d) return;
    reset({
      name: d.name,
      phone: d.phone,
      address: d.address,
      commercialRegister: d.commercialRegister,
      city: d.city,
      postalCode: d.postalCode,
      inventoryStrategy: 'decentralized',
      logoUrl: d.logoUrl,
      // d may come straight from the localStorage lastKnownCache snapshot
      // (initialData above, staleTime: Infinity) rather than a fresh fetch,
      // so a cache written before this field existed has measurementUnit
      // undefined -- normalize it the same way the fetch itself does
      // (lines 215/273) instead of letting reset() pass undefined through,
      // which the native <select> silently reads as its first option
      // ('cm') and the next save would then persist.
      measurementUnit: isValidMeasurementUnit(d.measurementUnit) ? d.measurementUnit : 'inch',
      // Same reasoning: an older cached snapshot has no fabricEstimate at all.
      fabricEstimate: normalizeFabricEstimateSettings(d.fabricEstimate),
      taxSettings: d.taxSettings as any,
      notificationSettings: d.notificationSettings as any
    });
    setLogoPreview(d.logoUrl || null);
    if (d.ownerEmail) {
      setUserEmail(prev => prev || d.ownerEmail || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  useEffect(() => {
    if (!settingsQuery.error) return;
    // This tab doesn't need real offline writes (settings changes still
    // require a live save) -- just showing the last known values on load
    // instead of a blank form when the fetch itself fails. The reset()
    // above already ran off initialData/a previous successful fetch if
    // one exists; this just decides which message to show.
    if (isNetworkFailure(settingsQuery.error)) {
      if (settingsQuery.data) {
        toastWarning(t('offline.showing_cached_settings', 'يتم عرض الإعدادات المخزَّنة من آخر اتصال، قد لا تكون محدَّثة. أي حفظ الآن يتطلب اتصالاً فعلياً.'));
      } else {
        handleError(settingsQuery.error, OperationType.GET, 'tenants');
      }
    } else {
      handleError(settingsQuery.error, OperationType.GET, 'tenants');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.error]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 1024 * 1024) { // 1MB limit for base64
        toastError(t('settings_page.invoice.logo_too_large_error'));
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setLogoPreview(base64);
        setValue('logoUrl', base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const onSave = async (data: any) => {
    if (!tenantId || tenantId === 'saas_management') return;
    try {
      // Try posting to backend API endpoint first
      let apiSuccess = false;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const idToken = session?.access_token;
        const headers: HeadersInit = {
          'Content-Type': 'application/json'
        };
        if (idToken) {
          headers['Authorization'] = `Bearer ${idToken}`;
        }
        
        const apiRes = await fetch('/api/tenant/settings', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: data.name,
            phone: data.phone,
            address: data.address,
            commercialRegister: data.commercialRegister,
            city: data.city,
            postalCode: data.postalCode,
            logoUrl: data.logoUrl,
            measurementUnit: data.measurementUnit,
            fabricEstimate: data.fabricEstimate,
            taxSettings: data.taxSettings,
            notificationSettings: data.notificationSettings
          })
        });
        
        if (apiRes.ok) {
          apiSuccess = true;
        }
      } catch (apiErr) {
        console.warn('[Settings] Failed to save settings via API, falling back to direct Supabase update:', apiErr);
      }

      if (!apiSuccess) {
        const updatePayload: any = {
          name: data.name,
          phone: data.phone ? formatSaudiPhone(data.phone) : '',
          address: data.address,
          commercial_register: data.commercialRegister,
          city: data.city,
          postal_code: data.postalCode,
          inventory_strategy: 'decentralized',
          logo_url: data.logoUrl,
          measurement_unit: data.measurementUnit,
          vat_number: data.taxSettings?.trn || '',
          is_tax_enabled: Boolean(data.taxSettings?.enabled),
          default_tax_rate: data.taxSettings?.vatRate || 15,
          tax_settings: {
            ...data.taxSettings,
            notificationSettings: data.notificationSettings
          }
        };

        let { error } = await supabase
          .from('tenants')
          .update(updatePayload)
          .eq('id', tenantId);

        if (error && (error.code === 'PGRST204' || error.message?.includes('tax_settings'))) {
          console.warn('[Settings] tax_settings column not found in schema. Storing locally and retrying update without it...');
          try {
            localStorage.setItem(`tenant_tax_settings_${tenantId}`, JSON.stringify(updatePayload.tax_settings));
          } catch (e) {
            console.error('Failed to save fallback tax settings to localStorage:', e);
          }
          
          const { tax_settings, ...retryPayload } = updatePayload;
          const retryResult = await supabase
            .from('tenants')
            .update(retryPayload)
            .eq('id', tenantId);
          error = retryResult.error;
        }

        if (error) throw error;
      }

      // Keep the query cache and lastKnownCache in step with what was just
      // saved -- staleTime is Infinity above specifically so nothing
      // auto-refetches and clobbers in-progress edits, so this is the only
      // thing that updates them after the initial load.
      const savedSettings: SettingsData = {
        name: data.name,
        phone: data.phone || '',
        address: data.address || '',
        commercialRegister: data.commercialRegister || '',
        city: data.city || '',
        postalCode: data.postalCode || '',
        logoUrl: data.logoUrl || '',
        measurementUnit: isValidMeasurementUnit(data.measurementUnit) ? data.measurementUnit : 'inch',
        fabricEstimate: normalizeFabricEstimateSettings(data.fabricEstimate),
        taxSettings: data.taxSettings,
        notificationSettings: data.notificationSettings,
      };
      queryClient.setQueryData(['tenant_settings', tenantId], (prev?: SettingsData | null) =>
        prev ? { ...prev, ...savedSettings } : savedSettings
      );
      saveLastKnown(tenantId, 'settings', savedSettings);

      setSaveSuccess(true);
      window.dispatchEvent(new CustomEvent('tenant_settings_updated'));
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (error) {
      handleError(error, OperationType.UPDATE, 'tenants');
    }
  };

  const handleDeleteTestData = async () => {
    if (!tenantId) return;
    setShowResetConfirm(false);

    setIsDeletingTestData(true);
    try {
      const result = await deleteTestDataForTenant(tenantId);
      if (result.success) {
        setResetResult({ type: 'success', message: t('settings_page.data.delete_test_success', { records: result.deletedCount }) });
        window.dispatchEvent(new CustomEvent('data_cleared'));
      } else {
        setResetResult({ type: 'error', message: explainOr(result.error, t('settings_page.data.delete_test_error')) });
      }
    } catch (error) {
      handleError(error, OperationType.DELETE, 'test_data');
      setResetResult({ type: 'error', message: t('settings_page.data.delete_test_failed') });
    } finally {
      setIsDeletingTestData(false);
    }
  };

  const fetchAuditLogs = async () => {
    if (!tenantId) return;
    setLoadingLogs(true);
    try {
      const { data, error } = await supabase
        .from('employee_activity_logs')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('occurred_at', { ascending: false })
        .limit(100);
      
      if (!error && data) {
        setAuditLogs(data);
      }
    } catch (err) {
      console.error('Error fetching logs:', err);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (showAuditModal) {
      fetchAuditLogs();
    }
  }, [showAuditModal]);

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand"></div>
      </div>
    );
  }

  const TABS: { id: TabType; label: string; icon: any; visible: boolean; group: string }[] = [
    { id: 'profile', label: t('settings_page.tabs.profile', 'الملف الشخصي'), icon: Store, visible: true, group: 'business' },
    { id: 'tax', label: t('settings_page.tabs.tax', 'الإعدادات الضريبية'), icon: FileText, visible: hasPermission('settings.tax'), group: 'business' },
    { id: 'zatca', label: t('settings_page.tabs.zatca', 'ربط زاتكا'), icon: ShieldCheck, visible: hasPermission('settings.tax'), group: 'business' },
    { id: 'categories', label: t('settings_page.tabs.categories', 'فئات المخزون والموردين'), icon: Hash, visible: canEdit, group: 'business' },
    { id: 'branches', label: t('settings_page.tabs.branches', 'الفروع والمواقع'), icon: MapPin, visible: hasPermission('branches.manage'), group: 'business' },
    
    { id: 'appearance', label: t('settings_page.tabs.appearance', 'المظهر والسمات'), icon: Palette, visible: true, group: 'system' },
    { id: 'invoice', label: t('settings_page.tabs.invoice', 'تخطيط الفاتورة'), icon: FileText, visible: true, group: 'system' },
    { id: 'printer', label: t('settings_page.tabs.printer', 'إعدادات الطابعة'), icon: Printer, visible: true, group: 'system' },
    { id: 'notifications', label: t('settings_page.tabs.notifications', 'التنبيهات'), icon: Bell, visible: canViewNotifications, group: 'system' },
    { id: 'whatsapp', label: t('settings_page.tabs.whatsapp', 'تكامل واتساب'), icon: MessageSquare, visible: canViewWhatsApp, group: 'system' },
    
    { id: 'staff', label: t('settings_page.tabs.staff', 'طاقم الموظفين'), icon: Shield, visible: hasPermission('staff.manage'), group: 'admin' },
    { id: 'billing', label: t('settings_page.tabs.billing', 'الاشتراك والمدفوعات'), icon: CreditCard, visible: canViewBilling, group: 'admin' },
    { id: 'data', label: t('settings_page.tabs.data', 'إدارة البيانات'), icon: Database, visible: currentStaff?.role === 'owner' || currentStaff?.role === 'super_admin', group: 'admin' },
  ];

  const groupedTabs = {
    business: { label: t('common.business_activity', 'النشاط التجاري'), tabs: TABS.filter(t => t.group === 'business' && t.visible) },
    system: { label: t('common.system_preferences', 'النظام والتفضيلات'), tabs: TABS.filter(t => t.group === 'system' && t.visible) },
    admin: { label: t('common.admin_subscription', 'الإدارة والاشتراك'), tabs: TABS.filter(t => t.group === 'admin' && t.visible) },
  };

  /*
   * No `overflow-hidden` on the shell below: it silently clipped any panel that
   * was wider than the viewport (instead of letting the panel's own scroller
   * handle it), and it also disabled `position: sticky` on the desktop settings
   * sidebar. `min-w-0` is what actually keeps the flex children in check.
   *
   * pb-20 is repeated per breakpoint because `main-640:p-5` / `main-900:p-8` reset
   * padding-bottom, which would otherwise drop the bottom breathing room.
   */
  return (
    <div id="tour-settings-panel" className={cn(
      "p-3 main-640:p-5 main-900:p-8 pb-20 main-640:pb-20 main-900:pb-20 max-w-7xl mx-auto space-y-6 main-900:space-y-8 w-full min-w-0",
      isRtl ? "text-right" : "text-left"
    )} dir={isRtl ? "rtl" : "ltr"}>
      <Header 
        tenantId={tenantId} 
        title={t('settings_page.title', 'الإعدادات')} 
        subtitle={t('settings_page.subtitle', 'تخصيص تجربة متجرك وإدارة اشتراكك')}
      />

      {/* Under 900px of the page: one menu «القسم: …» instead of 11 chips that ran
          off the edge (seen-ui-responsive-alignment-audit-task.md, finding 12). */}
      <div className="main-900:hidden">
        <SmartSelect
          id="settings-section"
          value={activeTab}
          onChange={(v) => setActiveTab(v as typeof activeTab)}
          options={TABS.filter(tab => tab.visible).map(tab => ({ value: tab.id, label: `${t('settings_page.section_label')}: ${tab.label}` }))}
        />
      </div>

      {/* Horizontal Scrollable Tabs Selector */}
      <div className="relative hidden main-900:block">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface to-transparent z-10" />
        <div ref={tabsContainerRef} className="flex gap-2 overflow-x-auto pb-3 pt-1 scrollbar-none">
        {TABS.filter(tab => tab.visible).map(tab => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-black whitespace-nowrap transition-all duration-300 border shrink-0 cursor-pointer",
                isActive
                  ? cn(
                      "bg-brand text-white border-brand shadow-md shadow-brand/15",
                      highlightActiveTab && "ring-4 ring-brand/40 scale-105 shadow-xl bg-brand/90"
                    )
                  : "bg-surface text-content-muted border-border hover:bg-surface-muted hover:text-content"
              )}
            >
              <TabIcon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
        </div>
      </div>

      <div className="w-full">
        {/* Main Content Area */}
        <main className="w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="w-full"
            >
              {activeTab === 'profile' && (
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
                  {verticalCapabilities.sells_by_length && (
                    <div className="pt-5 border-t border-border">
                      <PosLengthStepSetting tenantId={tenantId} />
                    </div>
                  )}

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
                          <input
                            id={`fabric-estimate-${field}`}
                            type="number"
                            step="any"
                            min="0"
                            inputMode="decimal"
                            dir="ltr"
                            aria-invalid={!!(errors as any).fabricEstimate?.[field]}
                            {...register(`fabricEstimate.${field}` as const)}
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
              )}

              {activeTab === 'branches' && hasPermission('branches.manage') && (
                <div className="bg-surface rounded-2xl border border-border shadow-sm overflow-hidden">
                  <WarehouseManagement tenantId={tenantId} />
                </div>
              )}

              {activeTab === 'staff' && hasPermission('staff.manage') && (
                <div className="space-y-5 main-640:space-y-6">
                  {/* The staff screen carries its own title; a second card above it
                      repeated "إدارة الطاقم الموظفين" (seen-merchant-trial-test-2026-11-26.md, phase 4). */}
                  {/* No overflow-hidden: the staff view has its own horizontal
                      scrollers, and clipping here cut its tab bar off instead. */}
                  <div className="bg-surface rounded-2xl border border-border shadow-xl shadow-brand/5">
                    <Staff tenantId={tenantId} />
                  </div>
                </div>
              )}

              {activeTab === 'appearance' && (
                <div className="bg-surface p-4 main-640:p-6 main-900:p-8 rounded-2xl main-900:rounded-3xl border border-border shadow-xl shadow-brand/5 space-y-6 main-640:space-y-8">
                  <div className="flex items-center gap-4 border-b border-border pb-6">
                    <div className="p-3 bg-brand/10 text-brand rounded-2xl shadow-inner shrink-0">
                      <Palette size={28} />
                    </div>
                    <div>
                      <h3 className="text-xl main-640:text-2xl font-black text-content">{t('settings_page.appearance.title', 'هوية النظام البصرية')}</h3>
                      <p className="text-sm text-content-muted font-medium mt-0.5">{t('settings_page.appearance.subtitle', 'خصص ألوان الواجهة والخطوط لتناسب العلامة التجارية لمتجرك')}</p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 main-720:grid-cols-2 gap-4 main-640:gap-6">
                    <div className="bg-surface-muted/30 p-4 main-640:p-6 rounded-2xl border border-border space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-brand text-white rounded-lg">
                          <Palette size={18} />
                        </div>
                        <h4 className="font-black text-content uppercase text-sm">{t('settings_page.appearance.theme_title', 'ثيم الواجهة (Themes)')}</h4>
                      </div>
                      <p className="text-sm text-content-muted font-medium px-1">{t('settings_page.appearance.theme_desc', 'اختر الثيم الذي يرتاح له موظفوك أثناء العمل الطويل على النظام.')}</p>
                      <ThemeSwitcher />
                    </div>

                    <div className="bg-surface-muted/30 p-4 main-640:p-6 rounded-2xl border border-border space-y-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-brand text-white rounded-lg">
                          <HelpCircle size={18} />
                        </div>
                        <h4 className="font-black text-content uppercase text-sm">{t('settings_page.appearance.tour_title', 'الجولة الإرشادية التفاعلية')}</h4>
                      </div>
                      <p className="text-sm text-content-muted font-medium">{t('settings_page.appearance.tour_desc', 'إذا كنت بحاجة لإعادة استكشاف وظائف النظام وتدريب الموظفين الجدد، يمكنك إعادة تشغيل الجولة الإرشادية في أي وقت.')}</p>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('start_onboarding_tour'))}
                        className="w-full bg-brand text-white font-black py-3 px-5 rounded-xl shadow-lg shadow-brand/20 hover:bg-brand/90 active:scale-95 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
                      >
                        <HelpCircle size={18} />
                        <span>{t('settings_page.appearance.restart_tour', 'إعادة تشغيل الجولة الإرشادية')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'invoice' && (
                <InvoiceLayoutSettings tenantId={tenantId} canEdit={hasPermission('settings.edit')} />
              )}

              {activeTab === 'tax' && hasPermission('settings.tax') && (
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
                          {t('settings_page.tax.enabled', 'وضع الفوترة الإلكترونية المتقدمة')}
                          {taxEnabled && (
                            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="bg-success text-white p-1 rounded-full">
                              <ShieldCheck size={14} />
                            </motion.span>
                          )}
                        </h4>
                        <p className="text-sm text-content-muted mt-1.5 font-medium leading-relaxed">{t('settings_page.tax.enabled_desc', 'تفعيل الضريبة يضمن توافق متجرك مع متطلبات المرحلة الثانية من الفوترة الإلكترونية، بما في ذلك التوقيع الرقمي ورمز الاستجابة السريع المحمي.')}</p>
                      </div>
                      <div className="relative flex justify-end main-640:justify-start shrink-0">
                        <input type="checkbox" {...register('taxSettings.enabled')} className="sr-only" />
                        <div className={cn(
                          "w-14 h-7.5 rounded-full transition-all relative overflow-hidden",
                          taxEnabled ? "bg-brand" : "bg-surface-muted"
                        )}>
                          <div className={cn(
                            "absolute top-1 w-5.5 h-5.5 rounded-full bg-white transition-all shadow-md",
                            taxEnabled ? "left-1" : "right-1 text-content-muted flex items-center justify-center text-sm"
                          )} />
                        </div>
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
                          <IconInput
                            type="text"
                            maxLength={15}
                            placeholder={t('common.trn_placeholder')}
                            required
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
                          <IconInput
                            type="text"
                            required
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
                            <IconInput id="settings-tax-vat-rate"
                              type="number"
                              {...register('taxSettings.vatRate')}
                              endIcon={<span className="font-black text-content-muted">%</span>}
                              error={errors.taxSettings?.vatRate?.message}
                              min="0.01" max="100" step="any"
                            />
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
              )}

              {activeTab === 'zatca' && hasPermission('settings.tax') && (
                <div className="space-y-6">
                  <ZatcaOnboardingSettings tenantId={tenantId} />
                  <ZatcaSubmissionsList tenantId={tenantId} />
                </div>
              )}

              {activeTab === 'categories' && canEdit && (
                <CategoriesSettings tenantId={tenantId} />
              )}

              {activeTab === 'printer' && (
                <PrinterSettings />
              )}

              {activeTab === 'whatsapp' && canViewWhatsApp && (
                <WhatsAppSettings />
              )}

              {activeTab === 'billing' && canViewBilling && (
                <BillingSettings tenantId={tenantId} />
              )}

              {activeTab === 'notifications' && canViewNotifications && (
                <form onSubmit={handleSubmit(onSave)} className="bg-surface p-5 main-640:p-8 main-720:p-10 rounded-2xl border border-border shadow-xl shadow-brand/5 space-y-6 main-720:space-y-10 w-full">
                   <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 border-b border-border pb-6 main-640:pb-8 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
                      <div className="p-4 bg-[var(--seen-warning-bg)] text-warning rounded-2xl shadow-inner">
                        <Bell size={32} />
                      </div>
                      <div>
                        <h3 className="text-2xl font-black text-content">{t('settings_page.notifications.title', 'إشعارات النظام والبريد')}</h3>
                        <p className="text-sm text-content-muted font-medium mt-1 uppercase">{t('settings_page.notifications.subtitle', 'تحكم في تنبيهات المتصفح وإشعارات الجوال')}</p>
                      </div>
                    </div>

                    <div className="space-y-4 w-full">
                      {[
                        { field: 'notificationSettings.lowStock', title: t('settings_page.notifications.low_stock_title', 'تحذيرات المخزون المنخفض'), desc: t('settings_page.notifications.low_stock_desc', 'سيتم تنبيهك عندما تصل كمية أحد أصناف المخزون للحد الأدنى.'), icon: Database, color: 'text-danger' },
                        { field: 'notificationSettings.newOrder', title: t('settings_page.notifications.new_order_title', 'إشعارات الطلبات الجديدة'), desc: t('settings_page.notifications.new_order_desc', 'إشعار فوري عند قيام أي موظف بإنشاء فاتورة بيع جديدة.'), icon: Store, color: 'text-brand' },
                        { field: 'notificationSettings.dailyClose', title: t('settings_page.notifications.daily_close_title', 'تقارير الإغلاق اليومية'), desc: t('settings_page.notifications.daily_close_desc', 'ملخص بالأرباح والخسائر والمبيعات فور إغلاق الوردية.'), icon: FileText, color: 'text-success' },
                        { field: 'notificationSettings.tomorrowDelivery', title: t('settings_page.notifications.tomorrow_delivery_title', 'مواعيد تسليم الغد'), desc: t('settings_page.notifications.tomorrow_delivery_desc', 'تنبيه لقائمة العملاء الذين يجب تسليم طلباتهم في اليوم التالي.'), icon: Bell, color: 'text-warning' },
                      ].map((item) => (
                        <label key={item.title} className="flex flex-col main-640:flex-row items-stretch main-640:items-center justify-between p-5 main-640:p-8 bg-surface-muted/30 hover:bg-surface border-2 border-transparent hover:border-border rounded-2xl transition-all group gap-4 cursor-pointer">
                          <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
                            <div className={cn("p-4 bg-white rounded-2xl shadow-sm transition-transform group-hover:scale-110 shrink-0", item.color)}>
                              <item.icon size={26} />
                            </div>
                            <div className="space-y-1">
                              <p className="text-lg font-black text-content">{item.title}</p>
                              <p className="text-sm text-content-muted font-medium leading-relaxed max-w-md">{item.desc}</p>
                            </div>
                          </div>
                          <div className="flex justify-end main-640:justify-start">
                            <span className="relative inline-flex items-center">
                              <input type="checkbox" className="sr-only peer" {...register(item.field as any)} />
                              <div className="w-14 h-7 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:start-[3px] after:bg-white after:border-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand"></div>
                            </span>
                          </div>
                        </label>
                      ))}
                    </div>

                    {canEdit && (
                      <div className="pt-5 border-t border-border flex flex-col main-640:flex-row justify-end items-stretch main-640:items-center gap-3 w-full">
                        {saveSuccess && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.9 }}
                            className="flex items-center gap-2 px-3.5 py-2 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-xl text-sm font-bold"
                          >
                            <CheckCircle2 size={16} />
                            <span>{t('settings_page.notifications.save_success', 'تم حفظ إعدادات التنبيهات بنجاح')}</span>
                          </motion.div>
                        )}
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
                          <span>{isSubmitting ? t('settings_page.notifications.saving', 'جاري الحفظ...') : saveSuccess ? t('settings_page.notifications.save_success', 'تم الحفظ بنجاح') : t('settings_page.notifications.save_btn', 'حفظ إعدادات التنبيهات')}</span>
                        </button>
                      </div>
                    )}
                </form>
              )}

              {activeTab === 'data' && (currentStaff?.role === 'owner' || currentStaff?.role === 'super_admin') && tenantId && (
                <React.Suspense fallback={null}>
                  <TenantSupportHistory tenantId={tenantId} />
                </React.Suspense>
              )}
              {activeTab === 'data' && (currentStaff?.role === 'owner' || currentStaff?.role === 'super_admin') && (
                <div className="bg-surface p-5 main-640:p-8 main-720:p-10 rounded-2xl border border-border shadow-xl shadow-brand/5 space-y-6 main-720:space-y-10 w-full">
                   <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 border-b border-border pb-6 main-640:pb-8 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
                      <div className="p-4 bg-[var(--seen-danger-bg)] text-danger rounded-2xl shadow-inner">
                        <Database size={32} />
                      </div>
                      <div>
                        <h3 className="text-2xl font-black text-content">{t('settings_page.data.title', 'إدارة البيانات وسرية المعلومات')}</h3>
                        <p className="text-sm text-content-muted font-medium mt-1 uppercase">{t('settings_page.data.subtitle', 'التحكم في سجلات النظام والبيانات المؤرشفة')}</p>
                      </div>
                    </div>

                    <div className="space-y-6 main-720:space-y-8 w-full">
                      <div className={cn("p-5 main-640:p-10 bg-danger/5 rounded-2xl border-2 border-dashed border-danger/20 space-y-6", isRtl ? "text-right" : "text-left")}>
                        <div className={cn("flex flex-col main-640:flex-row items-center gap-4 text-danger text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
                          <div className="p-3 bg-danger text-white rounded-2xl shadow-lg shadow-danger/20">
                            <AlertCircle size={28} />
                          </div>
                          <h4 className="text-lg main-640:text-2xl font-black">{t('settings_page.data.critical_zone', 'المنطقة الخطرة (Critical Zone)')}</h4>
                        </div>
                        <p className={cn("text-sm main-640:text-base text-danger/80 font-bold leading-relaxed max-w-2xl text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
                          {t('settings_page.data.critical_desc', 'حذف البيانات التجريبية سيمسح جميع السجلات التي تم تمييزها كـ "بيانات اختبار". هذا الإجراء مفيد جداً قبل الانتقال لبيئة التشغيل الفعلية (Go-Live) لتصفير عداد الطلبات والعملاء الوهميين.')}
                        </p>
                        <div className="pt-2 flex justify-center main-640:justify-start">
                          <button
                            onClick={() => setShowResetConfirm(true)}
                            disabled={isDeletingTestData}
                            className="flex items-center justify-center gap-2 main-640:gap-3 bg-danger text-white w-full main-640:w-auto px-5 main-640:px-6 py-3.5 main-640:py-4 rounded-xl font-black hover:bg-danger/90 transition-all shadow-xl shadow-danger/20 disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98]"
                          >
                            {isDeletingTestData ? (
                              <div className="w-5 h-5 main-640:w-6 main-640:h-6 border-4 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                            ) : (
                              <Trash2 size={20} className="shrink-0" />
                            )}
                            <span className="text-sm main-640:text-lg">{t('settings_page.data.reset_system', 'تصفير النظام وحذف البيانات التجريبية')}</span>
                          </button>
                        </div>
                      </div>

                      <button
                        onClick={() => setShowAuditModal(true)}
                        className={cn(
                          "w-full flex items-center gap-5 p-5 main-640:p-8 bg-surface rounded-2xl border-2 border-border border-dashed hover:border-success/40 hover:bg-success/5 transition-all group cursor-pointer",
                          isRtl ? "text-right" : "text-left"
                        )}
                      >
                        <div className="p-4 bg-surface-muted rounded-2xl shrink-0 group-hover:scale-110 transition-transform">
                          <FileText size={28} className="text-success" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-black text-content">{t('settings_page.data.audit_title', 'سجلات تدقيق العمليات (Audit)')}</p>
                          <p className="text-sm text-content-muted font-bold mt-1">{t('settings_page.data.audit_desc', 'اضغط لفتح وعرض سجلات الموظفين والعمليات الحساسة')}</p>
                        </div>
                      </button>
                    </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      
      <BuildStamp className="mt-12 text-center" />

      <AnimatePresence>
        {saveSuccess && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="fixed bottom-6 left-6 z-50 bg-success text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 font-black text-sm border border-success/30"
          >
            <CheckCircle2 size={22} className="text-white" />
            <span>{t('settings_page.data.save_success')}</span>
          </motion.div>
        )}

        {showResetConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            dir={isRtl ? "rtl" : "ltr"}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-surface rounded-3xl shadow-2xl w-full max-w-sm border border-border p-6 space-y-5 text-center"
            >
              <div className="w-14 h-14 mx-auto rounded-full bg-[var(--seen-danger-bg)] text-danger flex items-center justify-center">
                <AlertTriangle size={26} />
              </div>
              <div>
                <h3 className="font-black text-content">{t('settings_page.data.reset_confirm_title', 'تصفير النظام؟')}</h3>
                <p className="text-sm text-content-muted font-bold mt-1.5 leading-relaxed">
                  {t('settings_page.data.delete_test_confirm')}
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleDeleteTestData}
                  disabled={isDeletingTestData}
                  className="flex-1 bg-danger text-white py-3 rounded-2xl font-black text-sm hover:bg-danger/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDeletingTestData ? (
                    <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    t('settings_page.data.reset_confirm_action', 'تصفير وحذف')
                  )}
                </button>
                <button
                  onClick={() => setShowResetConfirm(false)}
                  disabled={isDeletingTestData}
                  className="px-5 py-3 bg-surface-muted text-content-muted rounded-2xl font-black text-sm hover:bg-surface-muted/70 transition-all disabled:opacity-50"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {resetResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            dir={isRtl ? "rtl" : "ltr"}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-surface rounded-3xl shadow-2xl w-full max-w-sm border border-border p-6 space-y-5 text-center"
            >
              <div
                className={cn(
                  "w-14 h-14 mx-auto rounded-full flex items-center justify-center",
                  resetResult.type === 'success' ? "bg-[var(--seen-success-bg)] text-success" : "bg-[var(--seen-danger-bg)] text-danger"
                )}
              >
                {resetResult.type === 'success' ? <CheckCircle2 size={26} /> : <AlertCircle size={26} />}
              </div>
              <div>
                <h3 className="font-black text-content">
                  {resetResult.type === 'success' ? t('settings_page.data.reset_result_success_title', 'تم بنجاح') : t('settings_page.data.reset_result_error_title', 'حدث خطأ')}
                </h3>
                <p className="text-sm text-content-muted font-bold mt-1.5 leading-relaxed">{resetResult.message}</p>
              </div>
              <button
                onClick={() => setResetResult(null)}
                className="w-full bg-brand text-white py-3 rounded-2xl font-black text-sm hover:bg-brand/90 transition-all"
              >
                {t('common.close')}
              </button>
            </motion.div>
          </motion.div>
        )}

        {showAuditModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md z-50 flex items-center justify-center p-4"
            dir={isRtl ? "rtl" : "ltr"}
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className={cn("bg-surface w-full max-w-4xl h-[80vh] flex flex-col rounded-3xl border border-border shadow-2xl overflow-hidden", isRtl ? "text-right" : "text-left")}
            >
              {/* Modal Header */}
              <div className="p-5 main-640:p-6 border-b border-border flex items-center justify-between bg-surface-muted/50">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-[var(--seen-success-bg)] text-success rounded-2xl shrink-0">
                    <FileText size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-content">{t('settings_page.data.audit_logs_modal_title', 'سجلات تدقيق العمليات (Audit Logs)')}</h3>
                    <p className="text-sm text-content-muted font-bold mt-0.5">{t('settings_page.data.audit_logs_modal_desc', 'تتبع عمليات الموظفين والتغييرات في النظام في الوقت الفعلي')}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowAuditModal(false)}
                  className="p-2 hover:bg-surface-muted rounded-full transition-colors cursor-pointer"
                >
                  <CloseIcon size={24} className="text-content-muted hover:text-content" />
                </button>
              </div>

              {/* Search Bar */}
              <div className="p-4 main-640:p-6 border-b border-border bg-surface flex flex-col main-640:flex-row gap-3">
                <IconInput
                  type="text"
                  startIcon={Search}
                  placeholder={t('settings_page.data.search_placeholder', 'ابحث باسم الموظف، العملية، أو التفاصيل...')}
                  value={searchTerm}
                  containerClassName="flex-1"
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <button
                  onClick={fetchAuditLogs}
                  disabled={loadingLogs}
                  className="px-5 py-3 bg-brand/5 hover:bg-brand text-brand hover:text-white rounded-2xl text-sm font-black transition-all cursor-pointer border border-brand/10 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loadingLogs ? (
                    <div className="w-4 h-4 border-2 border-brand/30 border-t-brand rounded-full animate-spin" />
                  ) : (
                    <Database size={14} />
                  )}
                  {t('settings_page.data.refresh_logs', 'تحديث السجل')}
                </button>
              </div>

              {/* Logs Content */}
              <div className="flex-1 overflow-y-auto p-4 main-640:p-6 space-y-4 custom-scrollbar">
                {loadingLogs ? (
                  <div className="h-full flex flex-col items-center justify-center space-y-3">
                    <div className="w-12 h-12 border-4 border-brand/30 border-t-brand rounded-full animate-spin" />
                    <p className="text-sm font-bold text-content-muted">{t('settings_page.data.loading_logs', 'جاري تحميل سجلات العمليات...')}</p>
                  </div>
                ) : auditLogs.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8">
                    <FileText size={48} className="text-content-muted mb-3 opacity-40" />
                    <p className="font-black text-content text-lg">{t('settings_page.data.no_logs', 'لا توجد سجلات تدقيق حتى الآن')}</p>
                    <p className="text-sm text-content-muted font-bold mt-1">{t('settings_page.data.no_logs_desc', 'تظهر السجلات هنا فور قيام الموظفين بعمليات الحفظ أو التعديل.')}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {auditLogs
                      .filter(log => {
                        const term = (searchTerm || '').toLowerCase();
                        return (
                          (log.staff_name || '').toLowerCase().includes(term) ||
                          (log.action || '').toLowerCase().includes(term) ||
                          (log.details || '').toLowerCase().includes(term) ||
                          (log.branch_name || '').toLowerCase().includes(term)
                        );
                      })
                      .map((log) => (
                        <div key={log.id} className={cn("p-4 bg-surface-muted/30 border border-border/60 rounded-2xl flex flex-col main-640:flex-row main-640:items-start justify-between gap-3", isRtl ? "text-right" : "text-left")}>
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="font-black text-sm text-content flex items-center gap-1">
                                {log.staff_name}
                              </span>
                              <span className="text-sm bg-brand/5 text-brand px-2 py-0.5 rounded-full font-black border border-brand/10">
                                {log.action}
                              </span>
                              {log.branch_name && (
                                <span className="text-sm bg-[var(--seen-warning-bg)] text-warning px-2 py-0.5 rounded-full font-black border border-warning/10">
                                  {log.branch_name}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-content font-semibold leading-relaxed break-words">
                              {log.details}
                            </p>
                          </div>
                          <div className={cn("shrink-0 text-sm font-bold text-content-muted flex items-center gap-1.5", isRtl ? "justify-end text-right" : "justify-start text-left")}>
                            <span>{new Date(log.occurred_at).toLocaleString(localeOf(i18n.language))}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLocationPickerOpen && (
        <LocationPickerModal
          onClose={() => setIsLocationPickerOpen(false)}
          onConfirm={({ address, city }) => {
            if (address) setValue('address', address, { shouldValidate: true });
            if (city) setValue('city', city, { shouldValidate: true });
          }}
        />
      )}
    </div>
  );
}
