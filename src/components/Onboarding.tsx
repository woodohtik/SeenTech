import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Coins, Globe, MapPin, Store, Phone, ArrowLeft, ArrowRight, Loader2, Navigation, Upload, ShieldCheck, CheckCircle, ChevronDown, CheckCircle2, Image as ImageIcon, Check, LogOut } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { SmartSelect } from './ui/SmartSelect';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icons in Leaflet with Vite
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIconRetina from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIconRetina,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;
import { useTranslation } from 'react-i18next';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { uploadImageToSupabase } from '../lib/supabase/storage';
import { isAllowedImageFile } from '../lib/imageValidation';
import { supabase } from '../lib/supabase/client';
import { useNavigate } from 'react-router-dom';
import { hashPin } from '../services/staffService';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { onboardingSchema } from '../lib/validations';
import { formatSaudiPhone } from '../utils/phoneUtils';
import { cn } from '../lib/utils';
import { analytics, AnalyticsEvent } from '../services/analyticsService';
import { logEmployeeAction } from '../services/employeeAuditService';
import { markSetup } from '../services/activationService';
import { useDirection } from '../lib/direction';
import { listVerticals, DEFAULT_VERTICAL } from '../services/verticalService';
import type { Vertical } from '../types/expansion';

type Step = 1 | 2 | 3;

interface OnboardingProps {
  onComplete?: () => void;
}

function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

function LocationMarker({ 
  latitude, 
  longitude, 
  onLocationSelect 
}: { 
  latitude: number | undefined, 
  longitude: number | undefined,
  onLocationSelect: (lat: number, lng: number, address: string, city: string) => void
}) {
  const { i18n } = useTranslation();
  const map = useMapEvents({
    async click(e) {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${e.latlng.lat}&lon=${e.latlng.lng}&accept-language=${i18n.language || 'ar'}`
        );
        const data = await response.json();
        let address = '';
        let city = '';
        if (data && data.display_name) {
          address = data.display_name;
          if (data.address) {
            city = data.address.city || data.address.town || data.address.village || data.address.state || '';
          }
        }
        onLocationSelect(e.latlng.lat, e.latlng.lng, address, city);
      } catch (error) {
        console.warn('Reverse geocoding failed:', error);
        onLocationSelect(e.latlng.lat, e.latlng.lng, '', '');
      }
    },
  });

  return latitude && longitude ? (
    <Marker position={[latitude, longitude]} />
  ) : null;
}

export default function Onboarding({ onComplete }: OnboardingProps) {
  const { t, i18n } = useTranslation();
  const { dir } = useDirection();
  const { success: showSuccess, handleError: handleGlobalError, error: showError } = useToast();
  const { user: authUser, logout } = useAuth();
  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const [verticals, setVerticals] = useState<Vertical[]>([]);
  // The vertical's starter kit, optional (seen-open-verticals-task.md, phase 5).
  const [starterKit, setStarterKit] = useState(true);
  const navigate = useNavigate();

  // Dynamic activity-type list — DB-driven (verticals table) instead of a
  // hardcoded 3-option enum, so a newly-added vertical (e.g. fabric_store)
  // shows up here with no code change.
  useEffect(() => {
    listVerticals().then(setVerticals).catch((err) => {
      console.error('Failed to load verticals list:', err);
    });
  }, []);

  const { 
    register, 
    handleSubmit, 
    trigger, 
    setValue,
    watch,
    control,
    formState: { errors, isValid } 
  } = useForm({
    resolver: zodResolver(onboardingSchema),
    mode: 'onChange',
    defaultValues: {
      customerId: `SN-${Math.floor(100000 + Math.random() * 900000)}`,
      shopName: '',
      phone: authUser?.phone || '',
      vertical: DEFAULT_VERTICAL,
      taxNumber: '',
      taxStatus: 'registered' as const,
      address: '',
      city: '',
      country: 'KSA',
      currency: 'SAR',
      language: 'ar' as const,
      inventoryStrategy: 'decentralized' as const,
      invoiceDefaults: 'نتطلع لخدمتكم مرة أخرى',
      defaultLayout: 'sidebar' as const,
      logoUrl: '',
      pin: '',
      latitude: 24.7136,
      longitude: 46.6753
    }
  });

  const formData = watch();

  // Handle immediate language switcher update
  useEffect(() => {
    if (formData.language && formData.language !== i18n.language) {
      i18n.changeLanguage(formData.language);
    }
  }, [formData.language, i18n]);

  // Handle automatic translation of invoiceDefaults if they are default values
  useEffect(() => {
    const currentLang = formData.language || 'ar';
    const defaults: Record<string, string> = {
      ar: 'نتطلع لخدمتكم مرة أخرى',
      en: 'Looking forward to serving you again',
      ur: 'دوبارہ آپ کی خدمت کے منتظر ہیں'
    };
    
    const val = formData.invoiceDefaults;
    if (!val || val === 'نتطلع لخدمتكم مرة أخرى' || val === 'Looking forward to serving you again' || val === 'دوبارہ آپ کی خدمت کے منتظر ہیں') {
      setValue('invoiceDefaults', defaults[currentLang] || defaults.ar);
    }
  }, [formData.language, setValue]);

  // Trigger map resize when stepping into map step
  useEffect(() => {
    if (currentStep === 2) {
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 500);
    }
  }, [currentStep]);

  const steps = [
    { id: 1 as Step, title: t('onboarding.steps.identity'), icon: Store, description: t('onboarding.steps.identity_desc') },
    { id: 2 as Step, title: t('onboarding.steps.location'), icon: MapPin, description: t('onboarding.steps.location_desc') },
    { id: 3 as Step, title: t('onboarding.steps.preferences'), icon: ShieldCheck, description: t('onboarding.steps.preferences_desc') }
  ];

  const checkVatValid = (vat: string | undefined) => vat && vat.length === 15 && /^\d+$/.test(vat);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size (2MB)
    if (file.size > 2 * 1024 * 1024) {
      showError(t('onboarding.messages.logo_size_error'));
      return;
    }

    // Validate real file content (not the spoofable browser-reported MIME
    // type) — rejects SVG and anything else that isn't a raster image, since
    // an SVG can carry a <script> that would execute if its public storage
    // URL is ever opened directly.
    if (!(await isAllowedImageFile(file))) {
      showError(t('onboarding.messages.logo_invalid_type'));
      return;
    }

    setLoading(true);
    try {
      const publicUrl = await uploadImageToSupabase(file, 'logos');

      setValue('logoUrl', publicUrl);
    } catch (error) {
      console.error('Logo upload failed:', error);
      handleGlobalError(error, t('onboarding.messages.logo_upload_error'));
    } finally {
      setLoading(false);
    }
  };

  const handleNext = async () => {
    let fieldsToValidate: any[] = [];
    if (currentStep === 1) fieldsToValidate = ['shopName', 'vertical', 'taxNumber', 'taxStatus'];
    if (currentStep === 2) fieldsToValidate = ['address', 'city', 'country'];
    
    if (currentStep === 3) {
      setLoading(true);
      handleSubmit(
        async (data) => {
          try {
            await onSubmit(data);
          } finally {
            setLoading(false);
          }
        }, 
        (errs) => {
          console.error("Form Errors:", errs);
          setLoading(false);
          const errorMessages = Object.values(errs).map(e => (e as any).message).join(', ');
          showError(t('onboarding.messages.validation_failed'), errorMessages);
        }
      )();
      return;
    }

    setLoading(true);
    try {
      const isStepValid = await trigger(fieldsToValidate);
      if (isStepValid) {
        setCurrentStep((prev) => (prev as number + 1) as Step);
        window.scrollTo(0, 0);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => (prev as number - 1) as Step);
  };

  const onSubmit = async (data: any) => {
    console.log("[Onboarding] Starting submission.");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) throw new Error("No authenticated user found. Please login again.");

      // Ensure user exists in users table to satisfy foreign key constraints
      console.log("[Onboarding] Ensuring user exists...");
      const { error: userError } = await supabase.from('users').upsert({
        id: user.id,
        email: user.email,
        display_name: user.user_metadata?.full_name || 'Owner',
        phone: user.phone || ''
      });

      if (userError) {
         if (userError.message?.includes('row-level security') || userError.code === '42501') {
            throw new Error(t('onboarding.messages.rls_permission_error'));
         }
         throw new Error(`Failed to initialize global user profile: ${userError.message}`);
      }

      // 1. Get Existing Tenant
      console.log("[Onboarding] Fetching existing tenant...");
      const { data: existingTenant } = await supabase
        .from('tenants')
        .select('id')
        .eq('owner_uid', user.id)
        .maybeSingle();

      let tenantId = existingTenant?.id;

      /*
       * لا متجر مرتبط بهذا الحساب على الإطلاق — يحدث لحسابات سُجِّلت في وقت
       * كانت فيه صلاحية إنشاء المتجر الذاتي (tenants_onboarding_insert)
       * مفقودة، فوصل التسجيل لصفحة التهيئة بلا أي متجر خلفه، وكانت هذه
       * الصفحة تتوقف هنا برسالة "لم يتم العثور على المتجر" بعد أن يملأ
       * المستخدم النموذج كاملاً. الآن، بدل رفض المستخدم في اللحظة الأخيرة،
       * نُنشئ المتجر والفرع وسجل الموظف من الصفر هنا مباشرة — بنفس ما كان
       * يُفترض أن يحدث أصلاً عند التسجيل — ثم نُكمل بقية الحفظ كالمعتاد.
       */
      if (!tenantId) {
        console.log("[Onboarding] No tenant found for this account — creating one now.");
        const { data: newTenant, error: createTenantError } = await supabase
          .from('tenants')
          .insert({
            name: data.shopName || user.user_metadata?.full_name || 'متجري',
            owner_email: user.email,
            owner_uid: user.id,
            phone: user.phone || '',
            status: 'active',
            plan_id: 'free',
            inventory_strategy: data.inventoryStrategy || 'centralized',
          })
          .select('id')
          .single();

        if (createTenantError || !newTenant) {
          throw new Error(t('onboarding.messages.tenant_not_found'));
        }
        tenantId = newTenant.id;

        const { data: newBranch, error: createBranchError } = await supabase
          .from('branches')
          .insert({
            tenant_id: tenantId,
            name: t('common.branches.main_branch'),
            location: data.address || '',
            phone: user.phone || '',
            type: 'store',
            is_main: true,
          })
          .select('id')
          .single();
        if (createBranchError) throw new Error(`Failed to create branch: ${createBranchError.message}`);

        // لا قيد UNIQUE حقيقياً على staff.uid / tailor_requests.uid في قاعدة
        // البيانات (upsert بـ onConflict يفشل بدونه) — نتحقق من الوجود يدوياً
        // بدلاً من ذلك، تحسّباً لحالة جزئية نادرة (staff موجود بلا tenant مثلاً).
        const { data: existingStaff } = await supabase.from('staff').select('id').eq('uid', user.id).maybeSingle();
        if (!existingStaff) {
          const { error: createStaffError } = await supabase.from('staff').insert({
            tenant_id: tenantId,
            uid: user.id,
            name: user.user_metadata?.full_name || 'Owner',
            email: user.email,
            phone: user.phone || '',
            role: 'owner',
            status: 'active',
            branch_id: newBranch.id,
            must_change_pin: true,
          });
          if (createStaffError) throw new Error(`Failed to create staff: ${createStaffError.message}`);
        }

        try {
          const { data: existingRequest } = await supabase.from('tailor_requests').select('id').eq('uid', user.id).maybeSingle();
          if (!existingRequest) {
            await supabase.from('tailor_requests').insert({
              name: user.user_metadata?.full_name || 'Owner',
              phone: user.phone || '',
              email: user.email,
              uid: user.id,
              tenant_id: tenantId,
              status: 'approved',
              onboarding_step: 1,
            });
          }
        } catch (err) {
          console.warn('[Onboarding] Failed to create tailor_requests row:', err);
        }
      }

      // 2. Update Tenant
      console.log("[Onboarding] Updating tenant...");
      const isTaxRegistered = data.taxStatus === 'registered' || Boolean(data.taxNumber && data.taxNumber.trim().length > 0);
      const taxSettingsObj = {
        enabled: isTaxRegistered,
        trn: data.taxNumber?.trim() || '',
        legalName: data.shopName?.trim() || '',
        vatRate: 15,
        tailoringTaxType: 'exclusive'
      };

      const storePhone = data.phone ? formatSaudiPhone(data.phone) : (user.phone || '');

      const { error: tenantError } = await supabase.from('tenants').update({
        name: data.shopName,
        address: data.address,
        phone: storePhone,
        inventory_strategy: data.inventoryStrategy,
        status: 'active',
        vat_number: data.taxNumber || '',
        is_tax_enabled: isTaxRegistered,
        default_tax_rate: 15,
        logo_url: data.logoUrl || '',
        default_layout: data.defaultLayout || 'sidebar',
        vertical: data.vertical || DEFAULT_VERTICAL
      }).eq('id', tenantId);

      if (tenantError) throw new Error(`Failed to update tenant: ${tenantError.message}`);
      markSetup(tenantId).catch(() => {}); // Reforge: Setup Moment

      // 3. Update Default Branch
      console.log("[Onboarding] Updating branch...");
      const { data: existingBranch, error: fetchBranchError } = await supabase
        .from('branches')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('is_main', true)
        .limit(1)
        .single();

      let branchId;
      if (existingBranch && !fetchBranchError) {
        branchId = existingBranch.id;
        await supabase.from('branches').update({
          location: data.address,
          phone: storePhone
        }).eq('id', branchId);
      } else {
         const { data: branchData, error: branchError } = await supabase.from('branches').insert({
          tenant_id: tenantId,
          name: t('common.branches.main_branch'),
          location: data.address,
          phone: storePhone,
          type: 'store',
          is_main: true
        }).select('id').single();
        if (branchError) throw new Error(`Failed to create branch: ${branchError.message}`);
        branchId = branchData.id;
      }

      // 4. Update Owner Staff record
      console.log("[Onboarding] Updating owner staff branch...");
      const { error: staffError } = await supabase.from('staff').update({
        name: data.shopName,
        branch_id: branchId,
        must_change_pin: true
      }).eq('tenant_id', tenantId).eq('uid', user.id);

      if (staffError) throw new Error(`Failed to update staff: ${staffError.message}`);
      console.log("[Onboarding] Staff updated successfully.");

      // The vertical's starter kit, if chosen: never blocks the sign-up (settings can add it later).
      if (starterKit && data.vertical && data.vertical !== 'mens_tailoring') {
        try {
          await supabase.rpc('apply_vertical_starter');
        } catch (err) {
          console.warn('[Onboarding] Starter kit failed:', err);
        }
      }

      // Update tailor_requests onboarding_step to 4 to mark completion durably
      try {
        await supabase
          .from('tailor_requests')
          .update({ onboarding_step: 4 })
          .eq('uid', user.id);
      } catch (err) {
        console.warn("Failed to update tailor_requests onboarding step:", err);
      }

      // 4. Analytics & Logging (Backgrounded)
      try {
        analytics.track(AnalyticsEvent.TENANT_ONBOARDED, {
          tenant_id: tenantId,
          customer_id: data.customerId,
          vertical: data.vertical
        });

        logEmployeeAction(
          tenantId,
          user.id,
          data.shopName,
          'security',
          t('onboarding.messages.audit_log', { shopName: data.shopName, customerId: data.customerId })
        ).catch(e => console.warn('Background log failed:', e));
      } catch (e) {
        console.warn('Analytics fire failed:', e);
      }

      // Force refresh data
      localStorage.setItem('setup_complete', 'true');
      localStorage.setItem('onboarding_completed', 'true');
      localStorage.setItem('tenant_id', tenantId);
      
      showSuccess(t('onboarding.messages.success'));
      
      // Seamless transition: Trigger callback and direct navigation instead of hard reload
      setTimeout(() => {
        if (onComplete) {
          onComplete();
        } else {
          window.location.href = '/';
        }
      }, 1000);
    } catch (error) {
      console.error('Onboarding failed:', error);
      handleGlobalError(error, t('onboarding.messages.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-muted flex flex-col items-center justify-center p-3 sm:p-6 md:p-8 font-sans" dir={dir}>
      {/* Container Expansion */}
      <div className="w-full max-w-6xl relative">

        <button
          type="button"
          onClick={() => logout()}
          className={cn(
            "absolute top-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold text-content-muted hover:text-danger hover:bg-danger/10 transition-all",
            dir === 'rtl' ? "left-0" : "right-0"
          )}
        >
          <LogOut size={15} />
          {t('common.logout_from_account')}
        </button>

        <div className="mb-14 sm:mb-16">
            {/* Logo/Branding Header */}
            <div className="flex items-center justify-center gap-3 mb-8 sm:mb-10">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-brand rounded-2xl flex items-center justify-center shadow-lg shadow-brand/20">
                <ShieldCheck className="text-white sm:w-7 sm:h-7" size={24} />
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-content">Seen System</h1>
            </div>

            {/* Form Stepper */}
            <div className="flex items-center justify-between relative px-2">
              <div className="absolute top-1/2 left-7 right-7 sm:left-9 sm:right-9 h-0.5 bg-border -translate-y-1/2 z-0" />
              {steps.map((s, idx) => {
                const Icon = s.icon;
                const isActive = currentStep === s.id;
                const isCompleted = (currentStep as number) > s.id;
 
                return (
                  <div key={s.id} className="relative z-10 flex flex-col items-center group">
                    <div className={cn(
                      "w-10 h-10 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center transition-all duration-500 border-4 border-surface-muted",
                      isActive ? "bg-brand text-white shadow-xl shadow-brand/30 scale-110" : 
                      isCompleted ? "bg-success text-white" : "bg-white text-content-muted"
                    )}>
                      {isCompleted ? <CheckCircle size={18} className="sm:w-6 sm:h-6" /> : <Icon size={18} className="sm:w-6 sm:h-6" />}
                    </div>
                    <div className="absolute -bottom-8 sm:-bottom-10 whitespace-nowrap text-center">
                      <p className={cn(
                        "text-sm font-black uppercase transition-colors",
                        isActive ? "text-brand" : "text-content-muted"
                      )}>{s.title}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
 
        <AnimatePresence mode="wait">
            <motion.div 
              key={currentStep}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-white rounded-2xl shadow-2xl shadow-slate-200/50 border border-border overflow-hidden"
            >
              <div className="p-5 sm:p-8 md:p-14">
                {currentStep === 1 && (
                  <div className="space-y-8 sm:space-y-12 md:space-y-16">
                    <div className="max-w-2xl">
                      <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-content mb-2">{t('onboarding.titles.identity')}</h2>
                      <p className="text-content-muted font-medium text-sm sm:text-base md:text-lg leading-relaxed">
                        {t('onboarding.desc.identity')}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 bg-surface-muted p-4 sm:p-6 rounded-2xl border border-border">
                      <div className="md:col-span-2">
                        <h3 className="text-base sm:text-lg font-black text-content mb-1 flex items-center gap-2">
                          <Store className="text-brand" size={18} /> {t('onboarding.steps.identity')}
                        </h3>
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="onboarding-shopName" className="text-sm font-bold text-content flex items-center gap-2">
                          {t('onboarding.fields.shop_name')}
                        </label>
                        <div className={cn(
                          "group flex items-center bg-white border rounded-xl overflow-hidden focus-within:border-brand transition-all shadow-sm focus-within:ring-1 focus-within:ring-brand/30",
                          errors.shopName ? "border-danger bg-danger/10/30" : "border-border"
                        )}>
                          <div className={cn(
                            "flex items-center justify-center p-2.5 sm:p-3 border-e transition-colors shrink-0",
                            errors.shopName ? "text-danger border-danger/20" : "text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand"
                          )}>
                            <Store size={18} />
                          </div>
                          <input id="onboarding-shopName" 
                            {...register('shopName')}
                            placeholder={t('onboarding.fields.shop_name_placeholder')}
                            className="flex-1 w-full bg-transparent border-none py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none ring-0 placeholder:text-content-muted text-content"
                          />
                        </div>
                        {errors.shopName && <p className="text-sm text-danger font-bold mt-1 ps-2">{errors.shopName.message as string}</p>}
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="onboarding-phone" className="text-sm font-bold text-content flex items-center gap-2">
                          {t('settings_page.profile.phone')}
                        </label>
                        <div className={cn(
                          "group flex items-center bg-white border rounded-xl overflow-hidden focus-within:border-brand transition-all shadow-sm focus-within:ring-1 focus-within:ring-brand/30",
                          errors.phone ? "border-danger bg-danger/10/30" : "border-border"
                        )}>
                          <div className={cn(
                            "flex items-center justify-center p-2.5 sm:p-3 border-e transition-colors shrink-0",
                            errors.phone ? "text-danger border-danger/20" : "text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand"
                          )}>
                            <Phone size={18} />
                          </div>
                          <input id="onboarding-phone" 
                            {...register('phone')}
                            placeholder="05XXXXXXXX / 9200XXXXX"
                            className="flex-1 w-full bg-transparent border-none py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none ring-0 placeholder:text-content-muted text-content"
                          />
                        </div>
                        {errors.phone && <p className="text-sm text-danger font-bold mt-1 ps-2">{errors.phone.message as string}</p>}
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <label className="text-sm font-bold text-content flex items-center gap-2">
                          {t('onboarding.fields.activity_type')}
                        </label>
                        <Controller
                          control={control}
                          name="vertical"
                          render={({ field }) => (
                            <SmartSelect
                              {...field}
                              className="w-full bg-white border border-border focus-within:border-brand rounded-xl py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none transition-all shadow-sm"
                              // Only a ready vertical can be chosen (Phase 0 of
                              // seen-verticals-readiness-task.md; the database
                              // refuses the others too). A list from an older
                              // database (no readiness) stays as it was.
                              options={verticals.map((v) => {
                                const open = !v.readiness || v.readiness === 'ready';
                                return {
                                  value: v.key,
                                  label: i18n.language === 'ar' ? v.name_ar : (v.name_en || v.name_ar),
                                  disabled: !open,
                                  badge: open ? undefined : t('onboarding.vertical_coming_soon', 'قريباً'),
                                };
                              })}
                            />
                          )}
                        />
                        {watch('vertical') && watch('vertical') !== 'mens_tailoring' && (
                          <label className="flex items-start gap-3 min-h-11 pt-2 cursor-pointer" data-testid="onboarding-starter-kit">
                            <input type="checkbox" checked={starterKit} onChange={(e) => setStarterKit(e.target.checked)} className="w-5 h-5 mt-0.5 accent-brand shrink-0" />
                            <span className="text-sm text-content">
                              <span className="font-bold block">{t('onboarding.starter_kit')}</span>
                              <span className="text-content-muted">{t('onboarding.starter_kit_hint')}</span>
                            </span>
                          </label>
                        )}
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <label className="text-sm font-bold text-content block">{t('onboarding.fields.logo')}</label>
                        <input 
                          type="file" 
                          id="logo-upload" 
                          className="hidden" 
                          accept="image/*"
                          onChange={handleLogoUpload}
                        />
                        <label 
                          htmlFor="logo-upload"
                          className="flex items-center gap-3 p-1.5 bg-white rounded-xl border border-dashed border-border hover:border-brand hover:bg-surface-muted transition-all cursor-pointer group"
                        >
                          <div className="w-10 h-10 bg-surface-muted rounded-lg flex items-center justify-center shadow-sm text-content-muted overflow-hidden group-hover:scale-105 transition-transform border border-border shrink-0">
                            {formData.logoUrl ? (
                              <img src={formData.logoUrl} alt="Logo Preview" className="w-full h-full object-cover" />
                            ) : (
                              <ImageIcon size={18} />
                            )}
                          </div>
                          <div className={cn("flex-1 min-w-0", i18n.language === 'en' ? "text-left" : "text-right")}>
                            <h3 className="font-bold text-content text-sm truncate group-hover:text-brand transition-colors">
                              {formData.logoUrl ? t('onboarding.fields.logo_uploaded') : t('onboarding.fields.logo_upload')}
                            </h3>
                          </div>
                        </label>
                      </div>

                      <div className="md:col-span-2 pt-4 sm:pt-6 border-t border-border mt-2">
                        <h3 className="text-base sm:text-lg font-black text-content mb-3 flex items-center gap-2">
                          <ShieldCheck className="text-brand" size={18} /> {t('onboarding.fields.tax_info')}
                        </h3>
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="onboarding-taxNumber" className="text-sm font-bold text-content flex items-center gap-2">
                          {t('onboarding.fields.tax_number')}
                        </label>
                        <div className={cn(
                          "group flex items-center bg-white border rounded-xl overflow-hidden transition-all shadow-sm focus-within:ring-1 focus-within:ring-brand/30",
                          errors.taxNumber ? "border-danger bg-danger/10/30" : checkVatValid(watch('taxNumber')) ? "border-success" : "border-border focus-within:border-brand"
                        )}>
                          <div className={cn(
                            "flex items-center justify-center p-2.5 sm:p-3 border-e transition-colors shrink-0",
                            errors.taxNumber ? "text-danger border-danger/20" : checkVatValid(watch('taxNumber')) ? "text-success border-success/20" : "text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand"
                          )}>
                            <ShieldCheck size={18} />
                          </div>
                          <input id="onboarding-taxNumber" 
                            {...register('taxNumber')}
                            placeholder={t('onboarding.fields.tax_number_placeholder')}
                            maxLength={15}
                            className="flex-1 min-w-0 bg-transparent border-none py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none ring-0 placeholder:text-content-muted text-content"
                          />
                          {checkVatValid(watch('taxNumber')) && (
                            <div className="mx-2 bg-[var(--seen-success-bg)] text-success px-2.5 py-0.5 rounded-full text-sm font-black flex items-center gap-1 shrink-0">
                              <Check size={10} /> {t('common.verified')}
                            </div>
                          )}
                        </div>
                        {errors.taxNumber && <p className="text-sm text-danger font-bold mt-1 ps-2">{errors.taxNumber.message as string}</p>}
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-bold text-content flex items-center gap-2">
                          {t('onboarding.fields.tax_status')}
                        </label>
                        <Controller
                          control={control}
                          name="taxStatus"
                          render={({ field }) => (
                            <SmartSelect
                              {...field}
                              value={field.value || ''}
                              className="w-full bg-white border border-border focus-within:border-brand rounded-xl py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none transition-all shadow-sm"
                              options={[
                                { value: 'registered', label: t('onboarding.tax_status_options.registered') },
                                { value: 'unregistered', label: t('onboarding.tax_status_options.unregistered') }
                              ]}
                            />
                          )}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {currentStep === 2 && (
                  <div className="space-y-8 sm:space-y-12 md:space-y-16">
                    <div className="max-w-2xl">
                      <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-content mb-2">{t('onboarding.titles.location')}</h2>
                      <p className="text-content-muted font-medium text-sm sm:text-base md:text-lg leading-relaxed">
                        {t('onboarding.desc.location')}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mt-4 bg-brand/10/50 p-4 sm:p-6 rounded-2xl border border-brand/20/50">
                      <div className="md:col-span-2">
                        <h3 className="text-base sm:text-lg font-black text-content mb-1 flex items-center gap-2">
                          <MapPin className="text-brand" size={18} /> {t('onboarding.fields.address')}
                        </h3>
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <label htmlFor="onboarding-address" className={cn("text-sm font-bold text-content uppercase", i18n.language === 'en' ? "ps-1" : "pe-1")}>{t('onboarding.fields.address')}</label>
                        <div className={cn(
                          "group flex items-center bg-white border rounded-xl overflow-hidden focus-within:border-brand transition-all shadow-sm focus-within:ring-1 focus-within:ring-brand/30",
                          errors.address ? "border-danger bg-danger/10/30" : "border-border"
                        )}>
                          <div className={cn(
                            "flex items-center justify-center p-2.5 sm:p-3 border-e transition-colors shrink-0",
                            errors.address ? "text-danger border-danger/20" : "text-content-muted border-border group-focus-within:border-brand/40 group-focus-within:text-brand"
                          )}>
                            <MapPin size={18} />
                          </div>
                          <input id="onboarding-address" 
                            {...register('address')}
                            placeholder={t('onboarding.fields.address_placeholder')}
                            className="flex-1 w-full bg-transparent border-none py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none ring-0 placeholder:text-content-muted text-content"
                          />
                        </div>
                        {errors.address && <p className="text-sm text-danger font-bold mt-1 ps-2">{errors.address.message as string}</p>}
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="onboarding-city" className={cn("text-sm font-bold text-content uppercase", i18n.language === 'en' ? "ps-1" : "pe-1")}>{t('onboarding.fields.city')}</label>
                        <input id="onboarding-city" 
                          {...register('city')}
                          placeholder={t('onboarding.fields.city_placeholder')}
                          className={cn(
                            "w-full bg-white border border-border outline-none transition-all shadow-sm focus:ring-2 focus:ring-brand/20 focus:border-brand rounded-xl py-2.5 sm:py-3 px-3.5 text-sm sm:text-base font-bold",
                            errors.city && "border-danger bg-danger/10/30"
                          )}
                        />
                        {errors.city && <p className="text-sm text-danger font-bold mt-1 ps-2">{errors.city.message as string}</p>}
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="onboarding-country" className={cn("text-sm font-bold text-content uppercase", i18n.language === 'en' ? "ps-1" : "pe-1")}>{t('onboarding.fields.country')}</label>
                        <input id="onboarding-country" 
                          {...register('country')}
                          placeholder={t('onboarding.fields.country_placeholder')}
                          className={cn(
                            "w-full bg-white border border-border outline-none transition-all shadow-sm focus:ring-2 focus:ring-brand/20 focus:border-brand rounded-xl py-2.5 sm:py-3 px-3.5 text-sm sm:text-base font-bold",
                            errors.country && "border-danger bg-danger/10/30"
                          )}
                        />
                        {errors.country && <p className="text-sm text-danger font-bold mt-1 ps-2">{errors.country.message as string}</p>}
                      </div>

                      <div className="md:col-span-2 space-y-4 sm:space-y-6">
                        <div className="h-[240px] sm:h-[320px] w-full rounded-2xl overflow-hidden border-2 border-white bg-white relative z-0 shadow-md group">
                          <MapContainer 
                            center={[formData.latitude || 24.7136, formData.longitude || 46.6753]} 
                            zoom={13} 
                            style={{ height: '100%', width: '100%', zIndex: 0 }}
                            scrollWheelZoom={false}
                          >
                            <TileLayer
                              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            />
                            <MapController center={[formData.latitude || 24.7136, formData.longitude || 46.6753]} />
                            <LocationMarker 
                              latitude={formData.latitude} 
                              longitude={formData.longitude}
                              onLocationSelect={(lat, lng, address, city) => {
                                setValue('latitude', lat);
                                setValue('longitude', lng);
                                if (address) setValue('address', address);
                                if (city) setValue('city', city);
                              }} 
                            />
                          </MapContainer>
                          
                          <div className={cn(
                            "absolute bottom-3 left-3 right-3 sm:bottom-4 z-[10] bg-white/90 backdrop-blur-md p-3 sm:p-4 rounded-xl border border-white shadow-lg space-y-3 sm:max-w-xs md:min-w-[240px]",
                            i18n.language === 'en' ? "sm:right-4 sm:left-auto" : "sm:left-4 sm:right-auto"
                          )}>
                            <div className="flex items-start gap-3">
                              <div className="w-8 h-8 bg-brand/10 text-brand rounded-lg flex items-center justify-center shrink-0">
                                <Navigation size={16} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-black text-content-muted mb-0.5">{t('onboarding.fields.location_selected')}</p>
                                <p className="text-sm font-bold text-content line-clamp-2 leading-snug">
                                  {formData.address || t('onboarding.fields.location_manual')}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {currentStep === 3 && (
                  <div className="space-y-16">
                    <div className="max-w-2xl">
                      <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-content mb-2">{t('onboarding.titles.financial_tax')}</h2>
                      <p className="text-content-muted font-medium text-sm sm:text-base md:text-lg leading-relaxed">
                        {t('onboarding.desc.financial_tax')}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 bg-surface-muted p-4 sm:p-6 rounded-2xl border border-border">
                      
                      <div className="md:col-span-2">
                        <h3 className="text-base sm:text-lg font-black text-content mb-1 flex items-center gap-2">
                          <Coins className="text-warning" size={18} /> {t('onboarding.titles.preferences')}
                        </h3>
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <label className={cn("text-sm font-bold text-content uppercase", i18n.language === 'en' ? "ps-1" : "pe-1")}>{t('onboarding.fields.language')}</label>
                        <Controller
                          control={control}
                          name="language"
                          render={({ field }) => (
                            <SmartSelect
                              {...field}
                              value={field.value || ''}
                              className="w-full bg-white border border-border focus-within:border-brand rounded-xl py-2.5 sm:py-3 px-3 text-sm sm:text-base font-bold outline-none transition-all shadow-sm"
                              options={[
                                { value: 'ar', label: 'العربية' },
                                { value: 'en', label: 'English' },
                                { value: 'ur', label: 'اردو (Urdu)' }
                              ]}
                            />
                          )}
                        />
                      </div>

                      <div className="md:col-span-2 space-y-2">
                         <label htmlFor="onboarding-invoiceDefaults" className={cn("text-sm font-bold text-content uppercase", i18n.language === 'en' ? "ps-1" : "pe-1")}>{t('onboarding.fields.invoice_terms')}</label>
                         <textarea id="onboarding-invoiceDefaults" 
                           {...register('invoiceDefaults')}
                           placeholder={t('onboarding.fields.invoice_terms_placeholder')}
                           rows={3}
                           className="w-full bg-white border border-border outline-none transition-all shadow-sm focus:ring-2 focus:ring-brand/20 focus:border-brand rounded-xl py-2.5 sm:py-3 px-3.5 text-sm sm:text-base font-bold resize-none"
                         />
                      </div>

                    </div>
                  </div>
                )}
              </div>

              {/* Navigation Footer */}
              <div className="px-5 sm:px-8 md:px-14 py-5 sm:py-8 bg-surface-muted border-t border-border flex items-center justify-between font-sans">
                <div>
                  {currentStep > 1 && (
                    <button 
                      onClick={handleBack}
                      className="flex items-center gap-2 text-content-muted font-black hover:text-content transition-colors text-sm sm:text-base"
                    >
                      {i18n.language === 'en' ? <ArrowLeft size={18} /> : <ArrowRight size={18} />}
                      <span>{t('common.back')}</span>
                    </button>
                  )}
                </div>

                <button 
                  onClick={handleNext}
                  disabled={loading}
                  className="px-6 sm:px-10 py-3.5 sm:py-5 bg-brand text-white rounded-xl font-black text-base sm:text-lg shadow-xl shadow-brand/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 sm:gap-3 disabled:opacity-50 disabled:scale-100"
                >
                  {loading ? (
                    <>
                      <Loader2 size={20} className="animate-spin" />
                      <span>{t('common.saving')}</span>
                    </>
                  ) : (
                    <>
                      <span>{currentStep === 3 ? t('common.finish') : t('common.next')}</span>
                      {i18n.language === 'en' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
                    </>
                  )}
                </button>
              </div>
            </motion.div>
        </AnimatePresence>

        {/* Support Microcopy */}
        <div className="mt-10 text-center opacity-40">
          <p className="text-sm font-black text-content-muted" dir="ltr">
            Powered by Seen System &copy; 2026
          </p>
        </div>
      </div>
    </div>
  );
}
