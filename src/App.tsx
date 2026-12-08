import React, { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CheckCircle, LogOut, AlertCircle, RefreshCw } from 'lucide-react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useParams
} from 'react-router-dom';
// مراجعة-الفريق-التقني-الكامل-2026-10-19.md (أداء): كانا مستوردين بشكل
// ساكن رغم كونهما مسارين عامّين منفصلين لا علاقة لهما بتطبيق تسجيل الدخول
// -- كل مستخدم مسجّل دخول (حتى الكاشير) كان يُحمِّل LandingPage.html المضمّن
// (~74KB) ضمن حزمته الرئيسية بلا أي استفادة منه إطلاقاً.
const OrderTracking = React.lazy(() => import('./components/public/OrderTracking'));
const CustomerMeasurementsForm = React.lazy(() => import('./components/public/CustomerMeasurementsForm'));
const LandingPage = React.lazy(() => import('./components/LandingPage'));
const PartnerLogin = React.lazy(() => import('./components/public/PartnerLogin'));
// seen-readiness-fixes-task.md P5 (PLATFORM-01): the privacy policy and the terms of use.
const LegalPage = React.lazy(() => import('./pages/LegalPage'));
const SubscriptionLockScreen = React.lazy(() => import('./components/SubscriptionLockScreen'));
const PartnerReferrals = React.lazy(() => import('./components/public/PartnerReferrals'));
// The customer's quote link (seen-open-verticals-task.md, shared item 3) — /q/:token
const PublicQuote = React.lazy(() => import('./components/public/PublicQuote'));
const QuotesPage = React.lazy(() => import('./components/quotes/QuotesPage'));
// The design approval link (seen-open-verticals-task.md, wave 3) — /d/:token
const PublicDesign = React.lazy(() => import('./components/public/PublicDesign'));
const DesignRoute = () => {
  const { token } = useParams();
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <PublicDesign token={token || ''} />
    </React.Suspense>
  );
};
const QuoteRoute = () => {
  const { token } = useParams();
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <PublicQuote token={token || ''} />
    </React.Suspense>
  );
};

// صفحة تتبّع الطلب العامة للعميل النهائي (بلا مصادقة) — /track/:token
const TrackRoute = () => {
  const { token } = useParams();
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <OrderTracking token={token || ''} />
    </React.Suspense>
  );
};

// فورم مقاسات العميل العام (بلا مصادقة) — /measurements/:token
const MeasurementsRoute = () => {
  const { token } = useParams();
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <CustomerMeasurementsForm token={token || ''} />
    </React.Suspense>
  );
};

// كل المسارات العامة (بلا مصادقة) المُسجَّلة في <Routes> أدناه -- يستخدمها
// AppContent لإعفاء هذه المسارات من شاشات اعتراض جلسة الموظف (تعارض جهاز،
// قفل انتهاء الاشتراك، إعداد/دخول PIN) التي تُفحص قبل الوصول لـ<Routes>
// إطلاقاً بلا أي شرط على المسار نفسه.
const PUBLIC_ROUTE_PREFIXES = ['/track/', '/p/inv/', '/measurements/', '/partner/', '/privacy', '/terms', '/refund', '/cookies', '/q/', '/d/'];

// The home page for a visitor: its content is already in index.html (landing/landingGate.ts).
const LandingRedirect = () => <React.Suspense fallback={null}><LandingPage /></React.Suspense>;
import { useAppShown } from './landing/landingGate';
import { logError } from './lib/logger';
import Login from './components/auth/LoginPage';
import { PermissionGuard } from './components/PermissionGuard';

// Helper for implementing React.lazy pre-fetching capability
const lazyWithPreload = <T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) => {
  const Component = React.lazy(factory);
  (Component as any).preload = factory;
  return Component as React.LazyExoticComponent<T> & { preload: () => Promise<{ default: T }> };
};

// seen-performance-first-open-login-task.md Phase 2: the app shell is not in
// the login screen's download. Someone already signed in (a saved Supabase
// session) starts fetching it immediately, in parallel with everything else,
// so opening the app does not wait an extra round trip for it.
const LayoutLazy = lazyWithPreload(() => import('./components/Layout'));
try {
  if (typeof window !== 'undefined' && Object.keys(localStorage).some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))) {
    void LayoutLazy.preload();
  }
} catch {
  // no storage access: it loads when first rendered instead
}
function Layout(props: React.ComponentProps<typeof LayoutLazy>) {
  return (
    <React.Suspense fallback={<MainSkeleton />}>
      <LayoutLazy {...props} />
    </React.Suspense>
  );
}

// Lazy loaded core tenant components with pre-fetching capability
const Dashboard = lazyWithPreload(() => import('./components/Dashboard'));
const Customers = lazyWithPreload(() => import('./components/Customers'));
const Orders = lazyWithPreload(() => import('./components/Orders'));
const NewOrderPage = React.lazy(() => import('./components/orders/NewOrderPage')); // seen-order-page-no-scroll-task.md
const MyWork = React.lazy(() => import('./components/myWork/MyWork')); // seen-reports-by-role-study.md, phase 4
const QuickStart = React.lazy(() => import('./components/start/QuickStart')); // seen-quick-start-and-no-scroll-order-task.md: the first page, by HomeRedirect
const CustomerFormPage = React.lazy(() => import('./components/customers/CustomerFormPage')); // seen-customer-page-style-prefs-home-tab-task.md
const Settings = React.lazy(() => import('./components/Settings'));
const Sales = React.lazy(() => import('./components/Sales'));
const Suppliers = React.lazy(() => import('./components/Suppliers'));
const InventoryManager = React.lazy(() => import('./components/Inventory/InventoryManager'));
const Reports = React.lazy(() => import('./components/Reports'));
const Referral = React.lazy(() => import('./components/Referral'));
const Onboarding = React.lazy(() => import('./components/Onboarding'));
const ResetPassword = React.lazy(() => import('./components/ResetPassword'));
const PublicInvoice = React.lazy(() => import('./pages/PublicInvoice'));

// seen-performance-first-open-login-task.md Phase 2: screens only some
// people ever see load on demand instead of in every visitor's first
// download. The PIN screens are fetched ahead as soon as AuthContext says
// the shop uses PINs (effect in AppContent), so they still open at once.
const PinLogin = lazyWithPreload(() => import('./components/PinLogin'));
const ForcePinSetup = lazyWithPreload(() => import('./components/ForcePinSetup'));
const LockScreen = lazyWithPreload(() => import('./components/LockScreen'));
import MainSkeleton from './components/MainSkeleton'; import PageSkeleton from './components/PageSkeleton'; import ErrorBoundary from './components/ErrorBoundary';

/** Wraps a route element in an inline ErrorBoundary so one page crashing never takes down the rest of the app. */
function RouteBoundary({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary variant="inline">{children}</ErrorBoundary>;
}
import { UserRole, Staff as StaffType } from './types';
import { autoSeed } from './services/seedService';
import { seedGlobalRoles } from './services/permissionService';
import { Tailor } from './types';
import { StaffProvider, useStaff } from './contexts/StaffContext';
import { endActingSession, getActingSession } from './lib/actingSession';
import { usePermissionsLiveRefresh } from './hooks/usePermissionsLiveRefresh';
import { BrandingProvider } from './contexts/BrandingContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { ConfirmProvider } from './contexts/ConfirmContext';
import { analytics, AnalyticsEvent } from './services/analyticsService';
import { useTranslation } from 'react-i18next';
import { useFullTranslations } from './i18n/config';
import { useDirection, localeOf } from './lib/direction';

const SaaSLayout = React.lazy(() => import('./components/SaaSLayout'));
import RoleGuard from './components/RoleGuard';
import ProtectedRoute from './components/ProtectedRoute';
import { HomeRedirect, HomeRedirectOutside } from './components/start/HomeRedirect';
import AccessDenied from './components/AccessDenied';

// Lazy loaded SaaS Super Admin components
const SuperAdminDashboard = React.lazy(() => import('./components/SuperAdminDashboard'));
const AdminTailors = React.lazy(() => import('./components/AdminTailors'));
const AdminTenantLicenses = React.lazy(() => import('./components/AdminTenantLicenses'));
const SaaSReports = React.lazy(() => import('./components/SaaSReports'));
const SaaSAuditLogs = React.lazy(() => import('./components/SaaSAuditLogs'));
const SaaSSystemSettings = React.lazy(() => import('./components/SaaSSystemSettings'));
const SaaSAssistantSettings = React.lazy(() => import('./components/SaaSAssistantSettings'));
const SaaSWithdrawals = React.lazy(() => import('./components/SaaSWithdrawals'));
const SubscriptionRequestsAdminManager = React.lazy(() => import('./components/SubscriptionRequestsAdminManager'));
const AdminBlogEditor = React.lazy(() => import('./components/admin/BlogAdminScreen'));
const SaaSTeamManagement = React.lazy(() => import('./components/SaaSTeamManagement'));
const TenantAnalyticsDashboard = React.lazy(() => import('./components/TenantAnalyticsDashboard'));
const RolePermissionsSettings = React.lazy(() =>
  import('./components/RolePermissionsSettings').then((m) => ({ default: m.RolePermissionsSettings })));

import { AuthProvider, useAuth } from './contexts/AuthContext';

type AccountIssueVariant = 'no_profile' | 'not_approved' | 'error';

/**
 * Every "authenticated but can't route you anywhere" case used to funnel
 * into a silent sign-out (StaleAccountRedirect, now removed): the user saw
 * a spinner, then landed back on /login with zero explanation. That made a
 * transient network blip indistinguishable from "your account is broken"
 * and a broken registration indistinguishable from "login doesn't work".
 * This always shows *something* concrete instead, with a retry path that
 * costs nothing when the cause was transient.
 */
function AccountIssueScreen({ variant, email, detail, onRetry, onLogout }: {
  variant: AccountIssueVariant;
  email: string | null | undefined;
  detail?: string | null;
  onRetry: () => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const { dir, isRtl } = useDirection();
  const copy = {
    no_profile: { title: t('login.incomplete_account_title'), desc: t('login.incomplete_account_desc') },
    not_approved: { title: t('login.account_not_approved_title'), desc: t('login.account_not_approved_desc') },
    error: { title: t('login.account_check_failed_title'), desc: t('login.account_check_failed_desc') },
  }[variant];
  return (
    <div className={`min-h-screen flex items-center justify-center bg-surface-muted ${isRtl ? 'text-right' : 'text-left'} p-6 font-sans`} dir={dir}>
      <div
        className="seen-enter-zoom max-w-md w-full bg-surface rounded-3xl shadow-2xl p-10 border border-warning/20 text-center relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-32 h-32 bg-warning/10 rounded-full blur-3xl opacity-50 -mr-16 -mt-16" />
        <div className="w-20 h-20 bg-[var(--seen-warning-bg)] text-warning rounded-3xl flex items-center justify-center mx-auto mb-6 border border-warning/20">
          <AlertCircle size={40} />
        </div>
        <h2 className="text-2xl font-black text-content mb-3">{copy.title}</h2>
        <p className="text-content-muted font-medium leading-relaxed mb-2 px-2 text-sm">
          {copy.desc}
        </p>
        {email && <p className="text-content-muted font-mono text-sm mt-2">{email}</p>}
        {detail && <p className="text-content-muted font-mono text-sm mt-1 break-all" dir="ltr">{detail}</p>}
        <div className="space-y-3 mt-8">
          <button
            onClick={onRetry}
            className="w-full bg-brand hover:bg-brand/90 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-brand/10 flex items-center justify-center gap-2"
          >
            <RefreshCw size={18} />
            {t('common.retry')}
          </button>
          <button
            onClick={onLogout}
            className="w-full bg-surface-muted hover:bg-border text-content py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
          >
            <LogOut size={18} />
            {t('common.logout_from_account')}
          </button>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const { t, i18n } = useTranslation();
  // seen-performance-first-open-login-task.md Phase 1: the first render has
  // only the core of the language file (login, PIN, errors). Everything
  // past the login screen waits for the rest so no raw key is ever shown.
  const translationsReady = useFullTranslations();

  // The PIN and lock screens are lazy (Phase 2): fetch them ahead the moment
  // we know this shop uses PINs, so they open without a wait.
  const { hasStaffWithPin: shopUsesPins, currentUserStaff: staffForPins } = useAuth();
  useEffect(() => {
    if (shopUsesPins || (staffForPins as any)?.must_change_pin) {
      void PinLogin.preload();
      void ForcePinSetup.preload();
      void LockScreen.preload();
    }
  }, [shopUsesPins, staffForPins]);
  const { dir, isRtl } = useDirection();
  const { currentStaff, setCurrentStaff } = useStaff();
  const {
    user, isApproved, userRole, tenantId, onboardingStep, hasStaffWithPin, currentUserStaff, hasNoProfile, resolveError,
    loading, conflictUser, resolveConflict, rejectConflict, impersonationTenantId, logout: authLogout, refreshDbUser,
  } = useAuth();
  useAppShown(!loading && ((!!user && isApproved) || window.location.pathname !== '/'));

  // AuthContext.logout() clears the auth session but has no access to
  // StaffContext (AuthProvider wraps StaffProvider, not the other way
  // around), so currentStaff used to survive logout untouched -- a
  // different user logging into the same browser tab right after could
  // briefly render with the previous user's stale staff data (name,
  // branchId, permissions) until their own staff row loaded
  // (seen-master-backlog-and-structure.md P2 item 8).
  const logout = React.useCallback(() => {
    setCurrentStaff(null);
    return authLogout();
  }, [authLogout, setCurrentStaff]);

  // "Not approved" briefly flashes true on some logins before a fresh
  // resolveIdentity pass corrects it (session restore firing before a
  // read-after-write is fully visible, a cold PostgREST embed, etc.) --
  // AccountIssueScreen only earns its interruption once that state has
  // actually stuck around for a moment, not on every such flash.
  // Offline sync engine (seen-offline-sync-architecture-task.md Phase 3):
  // one real-connectivity monitor + outbox drain loop for the whole app,
  // not per-screen -- a sale queued while on POS must still sync once the
  // cashier has navigated elsewhere and connectivity actually returns.
  //
  // seen-performance-first-open-login-task.md Phase 2: started once the
  // first screen is up and the browser is idle (well under a second), and
  // loaded then too, so Dexie and the outbox are not in the startup
  // download. What they do once started is unchanged.
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      void import('./lib/offline/connectivity').then((m) => { if (!cancelled) m.startConnectivityMonitor(); });
      void import('./lib/offline/outbox').then((m) => { if (!cancelled) m.initOutboxSync(); });
    };
    const idle = (window as any).requestIdleCallback as ((cb: () => void, opts?: { timeout: number }) => number) | undefined;
    const handle = idle ? idle(start, { timeout: 2000 }) : window.setTimeout(start, 500);
    return () => {
      cancelled = true;
      if (idle) (window as any).cancelIdleCallback?.(handle); else window.clearTimeout(handle);
    };
  }, []);

  const [showAccountIssue, setShowAccountIssue] = useState(false);
  useEffect(() => {
    if (user && !isApproved && !loading) {
      const timer = setTimeout(() => setShowAccountIssue(true), 1800);
      return () => clearTimeout(timer);
    }
    setShowAccountIssue(false);
  }, [user, isApproved, loading]);

  // Desktop/Mobile viewport sync mode
  const [isDesktopView, setIsDesktopView] = useState<boolean>(() => {
    const saved = localStorage.getItem('desktop_view');
    if (saved === null) {
      return false; // Default to false so that mobile users get a beautifully adapted responsive layout by default
    }
    return saved === 'true';
  });

  useEffect(() => {
    const handleDesktopViewChange = (e: Event) => {
      const customEvent = e as CustomEvent;
      setIsDesktopView(customEvent.detail);
    };
    window.addEventListener('desktop-view-changed', handleDesktopViewChange);
    return () => window.removeEventListener('desktop-view-changed', handleDesktopViewChange);
  }, []);

  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    const root = document.documentElement;
    if (meta) {
      if (isDesktopView) {
        meta.setAttribute('content', 'width=1280, initial-scale=0.3, minimum-scale=0.1, maximum-scale=5.0, user-scalable=yes');
        root.classList.add('desktop-mode-active');
      } else {
        meta.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
        root.classList.remove('desktop-mode-active');
      }
    }
  }, [isDesktopView]);

  useEffect(() => {
    if (impersonationTenantId && !currentStaff) {
      setCurrentStaff({
        id: 'super_admin_mock_id',
        name: t('saas.support_staff_name'),
        email: 'support@super.com',
        role: 'owner',
        tenantId: impersonationTenantId,
        permissions: {},
        branchId: 'all'
      } as any);
    } else if (!impersonationTenantId && currentStaff?.id === 'super_admin_mock_id') {
      setCurrentStaff(null);
    }
  }, [impersonationTenantId, currentStaff, setCurrentStaff]);

  const [isLocked, setIsLocked] = useState<boolean>(() => {
    return localStorage.getItem('pos_locked') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('pos_locked', isLocked ? 'true' : 'false');
    // seen-permissions-fix-task.md Phase 2: locking ends the PIN session (unlocking verifies the PIN again).
    if (isLocked) void endActingSession();
  }, [isLocked]);

  // seen-permissions-fix-task.md Phase 6: permission changes reach this device.
  usePermissionsLiveRefresh(currentStaff && currentStaff.id !== 'super_admin_mock_id' ? currentStaff.tenantId : null);

  // Phase 2: an employee other than this device's account is only on the
  // device through a server-side PIN session. Without one (an offline PIN
  // switch, a session that ended) and with the network up, the server would
  // see the account instead -- so ask for the PIN again.
  useEffect(() => {
    const check = () => {
      if (!currentStaff || !currentUserStaff || currentStaff.id === 'super_admin_mock_id') return;
      if (currentStaff.id === (currentUserStaff as any).id) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (!getActingSession()) setCurrentStaff(null);
    };
    check();
    window.addEventListener('online', check);
    return () => window.removeEventListener('online', check);
  }, [currentStaff, currentUserStaff, setCurrentStaff]);

  // Auto-login if the authenticated user has no PIN
  useEffect(() => {
    if (currentUserStaff && !currentStaff) {
      if (!currentUserStaff.pin) {
        setCurrentStaff(currentUserStaff as any);
      }
    }
  }, [currentUserStaff, currentStaff, setCurrentStaff]);

  // Prefetch core modules to reduce page transition latency when the user has completed login/auth setup
  useEffect(() => {
    if (user && isApproved) {
      // Run prefetching in the background 1500ms after user is verified & approved
      const timer = setTimeout(() => {
        console.log('[Prefetch] Pre-fetching core modules (Dashboard, Orders, Customers) in background...');
        Dashboard.preload().catch((err: any) => console.warn('[Prefetch] Dashboard prefetch failed:', err));
        Orders.preload().catch((err: any) => console.warn('[Prefetch] Orders prefetch failed:', err));
        Customers.preload().catch((err: any) => console.warn('[Prefetch] Customers prefetch failed:', err));
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [user, isApproved]);

  // Native push registration (seen-companion-app-android-task.md) -- a
  // pure no-op on the regular web build, since initNativePushNotifications
  // itself checks Capacitor.isNativePlatform() before doing anything. Only
  // meaningful once the staff Android wrapper actually runs this code.
  // Not gated on isSaaSStaff: staff_push_subscriptions is keyed by
  // staff_id (from the authenticated session server-side), and a SaaS
  // admin has no staff row to begin with, so registration harmlessly
  // no-ops server-side for that audience regardless.
  useEffect(() => {
    if (user && isApproved) {
      import('./lib/pushNotificationsCapacitor')
        .then(({ initNativePushNotifications }) => initNativePushNotifications())
        .catch((err) => console.warn('[NativePush] init failed:', err));
    }
  }, [user, isApproved]);

  const handleResolveConflict = resolveConflict;
  const handleRejectConflict = rejectConflict;

  useEffect(() => {
    const dir = i18n.language === 'en' ? 'ltr' : 'rtl';
    document.documentElement.dir = dir;
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  // A per-tenant currency symbol was never actually implemented: `tenants`
  // has no currency/currency_symbol column on staging (confirmed live --
  // information_schema.columns lists none), Settings.tsx's `currencySymbol`
  // form field is never persisted anywhere, and getCurrencySymbol()'s
  // module-level default ('﷼') is the only value this ever produced. The
  // Supabase query that used to sit here (select('currency')) failed with
  // 42703 on every single page load for that reason (found live via
  // /qa-test on staging: 2026-09-20) without ever changing the result.

  // Auth-state resolution (device-session conflict, role, tenant, onboarding
  // step) is now entirely owned by AuthContext (see resolveIdentity there) —
  // this used to be a second, duplicate Firebase onIdTokenChanged listener.

  const onboardingCompletedLocal = localStorage.getItem('onboarding_completed') === 'true';
  /*
   * hasNoProfile (لا صف staff/saas_users/tailor_requests بعد إعادة محاولات
   * AuthContext) يعني أغلب الأحيان تسجيلاً ناجحاً لكن إعداد المتجر لم
   * يكتمل بعد — نُوجّه مباشرة لصفحة التهيئة بدل عرض شاشة "تعذّر التحقق"
   * (AccountIssueScreen، متغيّر no_profile) التي كانت تتطلّب من المستخدم
   * الضغط على "إعادة المحاولة" أو "تسجيل الخروج" يدوياً بلا داعٍ.
   *
   * onboardingStep < 4 وحدها لا تكفي: حساب لديه tailor_requests معتمد
   * (approved) بـonboarding_step = 4 لكن بلا أي متجر فعلي فعلاً (tenantId
   * null -- السيناريو الذي يغطيه الشفاء الذاتي في Onboarding.tsx نفسه،
   * "لا متجر مرتبط بهذا الحساب على الإطلاق") كان يمر من هذا الشرط دون أن
   * يُوجَّه لصفحة التهيئة أبداً، فيدخل التطبيق الرئيسي بـtenantId فارغ إلى
   * الأبد -- كل صفحة تعتمد عليه (الطلبات، المبيعات) تبقى عالقة في شاشة
   * التحميل بلا نهاية. إضافة `!tenantId` هنا آمنة: هذا الفرع من
   * AuthContext.resolveIdentity (قسم 4، "Onboarding request") هو المصدر
   * الوحيد لـtenantId=null مع userRole='owner' -- أي حساب staff/tenant
   * فعلي يُحسَم في قسم أسبق بـtenantId حقيقي، فلا يصل لهذا الشرط إطلاقاً.
   */
  const needsOnboarding = (user && isApproved && userRole === 'owner' && (!tenantId || (onboardingStep > 0 && onboardingStep < 4)))
    || (user && hasNoProfile);
  const isTenantOwner = userRole === 'owner' || userRole === 'admin';
  
  // Security Checks
  const isSaaSStaff = userRole === 'super_admin' || 
                      (userRole === 'owner' && (tenantId === 'saas' || tenantId === 'super_admin')) || 
                      userRole === 'support_tech' || 
                      userRole === 'billing_admin' || 
                      userRole === 'sales';
  const isReferralPartner = userRole === 'referral_partner';
  const effectiveTenantId = (isSaaSStaff && impersonationTenantId) ? impersonationTenantId : tenantId;

  // Trial & Subscription Expiry Checks
  const tenant = (currentUserStaff as any)?.tenant;
  const tenantCreatedAt = tenant?.created_at;
  let isTrialExpired = false;
  let isSubscriptionExpired = false;

  if (user && !isSaaSStaff && tenant) {
    const now = new Date();

    // 1. Check if they are currently on an active trial (trial_ends_at is in the future)
    const trialEndsAt = tenant.trial_ends_at ? new Date(tenant.trial_ends_at) : null;
    const hasActiveTrial = trialEndsAt ? (trialEndsAt > now) : false;

    // 2. Determine if the plan is free or trial
    const planId = tenant.plan_id || '';
    const isFreePlan = !planId || planId === 'free' || planId.includes('trial');

    // 3. Paid-subscription lifecycle lives in subscription_status
    // (trial/active/locked/purge_pending; the database's trial_lock_sweep and
    // app_current_tenant_id set and read it) -- tenants has no subscription_end_date column at
    // all (confirmed absent live, see
    // 20260822090400_tenants_owner_update_and_plan_guard.sql), and
    // tenant.status is a *different* column (tenant_status:
    // active/inactive/pending) that never actually holds 'locked' or
    // 'suspended'. A prior version of this check read both of those, so a
    // paid tenant whose subscription_status the billing-enforcement sweep
    // set to 'locked' was never actually locked out here -- always fell
    // through to full access.
    const hasActiveSubscription = !isFreePlan && tenant.subscription_status === 'active';
    const isLockedOrPurging = tenant.subscription_status === 'locked' || tenant.subscription_status === 'purge_pending';

    if (!hasActiveSubscription && !hasActiveTrial) {
      if (isFreePlan) {
        // Free plan: expired if trial_ends_at is past or 14-day limit from creation
        if (trialEndsAt) {
          if (trialEndsAt <= now) {
            isTrialExpired = true;
          }
        } else if (tenantCreatedAt) {
          const createdDate = new Date(tenantCreatedAt);
          const diffTime = now.getTime() - createdDate.getTime();
          const diffDays = diffTime / (1000 * 60 * 60 * 24);
          if (diffDays > 14) {
            isTrialExpired = true;
          }
        }
      } else if (isLockedOrPurging) {
        isSubscriptionExpired = true;
      }
    }
  }

  const effectiveRole = currentStaff?.role || userRole || 'tailor';
  const layoutModeKey = `layoutMode_${effectiveTenantId}_${currentStaff?.id || effectiveRole}`;

  const [savedLayoutMode, setSavedLayoutMode] = useState<'sidebar' | 'grid'>(() => {
    return (localStorage.getItem(layoutModeKey) as 'sidebar' | 'grid') || 'sidebar';
  });

  useEffect(() => {
    const handleLayoutChange = () => {
      const current = (localStorage.getItem(layoutModeKey) as 'sidebar' | 'grid') || 'sidebar';
      setSavedLayoutMode(current);
    };
    handleLayoutChange();
    window.addEventListener('layout_mode_changed', handleLayoutChange);
    window.addEventListener('storage', handleLayoutChange);
    return () => {
      window.removeEventListener('layout_mode_changed', handleLayoutChange);
      window.removeEventListener('storage', handleLayoutChange);
    };
  }, [layoutModeKey]);

  // PIN Access Logic
  const needsPinSetup = user && isApproved && !needsOnboarding && userRole === 'owner' && currentUserStaff?.mustChangePin === true && !isSaaSStaff && !!tenantId && tenantId !== 'null';
  const showPinLogin = user && isApproved && !isSaaSStaff && !currentStaff && hasStaffWithPin && !needsPinSetup;
  const showForcePinSetup = false; // Retired in favor of automatic setup

  // Public, unauthenticated pages (/track/:token, /p/inv/:id, /measurements/:token)
  // must render for EVERY visitor regardless of any staff session state in this
  // browser -- these interception screens below (conflict/trial-lock/PIN setup/PIN
  // login) all gate on `user` being truthy, with no path check at all, so a
  // customer opening a public link from a device/browser that also has an active
  // staff session (same shop computer, same tester's browser, etc.) was shown a
  // staff login screen instead of the public page. A genuine customer's own
  // phone never has `user` set, so none of these fire for them regardless --
  // this exemption only matters for the shared-browser case, but it matters
  // every time it happens.
  const isPublicRoute = PUBLIC_ROUTE_PREFIXES.some((prefix) => window.location.pathname.startsWith(prefix));

  if (conflictUser && !isPublicRoute) {
    return (
      <div className={`min-h-screen flex items-center justify-center bg-slate-900/65 backdrop-blur-md ${isRtl ? 'text-right' : 'text-left'} p-6 font-sans select-none`} dir={dir}>
        <div
          className="seen-enter-zoom max-w-md w-full bg-surface rounded-3xl shadow-2xl p-8 md:p-10 border border-border relative overflow-hidden"
        >
          {/* Decorative accents */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-warning/5 rounded-full blur-3xl -mr-16 -mt-16" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-brand/5 rounded-full blur-3xl -ml-16 -mb-16" />

          <div className="w-20 h-20 bg-[var(--seen-warning-bg)] text-warning rounded-3xl flex items-center justify-center mx-auto mb-6 border border-warning/10 shadow-sm">
            <AlertCircle size={40} className="animate-pulse" />
          </div>

          <h2 className="text-2xl font-black text-content text-center mb-3 leading-tight">{t('login.multi_device_title')}</h2>
          <p className="text-content-muted text-center font-medium leading-relaxed mb-8 px-2 text-sm">
            {t('login.multi_device_desc')}
          </p>

          <div className="flex flex-col gap-3">
            <button
              onClick={handleResolveConflict}
              className="w-full bg-brand hover:bg-brand/90 text-white py-4 rounded-2xl font-bold transition-all shadow-lg shadow-brand/10 flex items-center justify-center gap-2 text-base"
            >
              {t('login.multi_device_confirm')}
            </button>
            <button
              onClick={handleRejectConflict}
              className="w-full bg-surface-muted hover:bg-border text-content py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 text-base"
            >
              {t('login.multi_device_reject')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return <MainSkeleton />;
  }

  if (!translationsReady && (user || isPublicRoute)) {
    return <MainSkeleton />;
  }

  // Trial or Subscription expiration lock interception -- P5 (PLATFORM-02/03):
  // the owner renews from here; see SubscriptionLockScreen.
  if ((isTrialExpired || isSubscriptionExpired) && user && !isSaaSStaff && !isPublicRoute) {
    return (
      <React.Suspense fallback={<MainSkeleton />}>
        <SubscriptionLockScreen
          tenant={tenant}
          userId={user.id}
          userEmail={user.email}
          kind={isSubscriptionExpired ? 'subscription' : 'trial'}
          dir={dir === 'ltr' ? 'ltr' : 'rtl'}
          onLogout={() => logout()}
        />
      </React.Suspense>
    );
  }

  // Intercept for PIN setups
  if (needsPinSetup && !isPublicRoute) {
    return (
      <React.Suspense fallback={<MainSkeleton />}>
        <ForcePinSetup
          tenantId={tenantId!}
          onSuccess={() => refreshDbUser()}
        />
      </React.Suspense>
    );
  }

  if (showPinLogin && !isPublicRoute) {
    return (
      <React.Suspense fallback={<MainSkeleton />}>
        <PinLogin
          tenantId={tenantId!}
          currentUserStaff={currentUserStaff as any}
          onLogin={(staff) => setCurrentStaff(staff)}
        />
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-surface-muted font-sans" dir={i18n.language === 'en' ? 'ltr' : 'rtl'}>
      {/* An AnimatePresence used to wrap <Routes>; with no keyed motion child it
          animated nothing, and it kept the motion library on the startup path. */}
        <Routes>
          {/* Public order tracking (no auth) */}
          {/* Public Digital Invoice Route */}
          <Route 
            path="/p/inv/:id" 
            element={
              <React.Suspense fallback={<PageSkeleton />}>
                <PublicInvoice />
              </React.Suspense>
            } 
          />
          <Route path="/track/:token" element={<TrackRoute />} />
          <Route path="/q/:token" element={<QuoteRoute />} />
          <Route path="/d/:token" element={<DesignRoute />} />
          <Route path="/measurements/:token" element={<MeasurementsRoute />} />
          <Route path="/privacy" element={<React.Suspense fallback={<PageSkeleton />}><LegalPage kind="privacy" /></React.Suspense>} />
          <Route path="/terms" element={<React.Suspense fallback={<PageSkeleton />}><LegalPage kind="terms" /></React.Suspense>} />
          <Route path="/refund" element={<React.Suspense fallback={<PageSkeleton />}><LegalPage kind="refund" /></React.Suspense>} />
          <Route path="/cookies" element={<React.Suspense fallback={<PageSkeleton />}><LegalPage kind="cookies" /></React.Suspense>} />
          {/* /blog and /blog/:slug are now real static files (scripts/build-blog.ts),
              served directly by Vercel -- see vercel.json's rewrite exclusion.
              No React route needed or reachable for them. */}
          <Route
            path="/reset-password"
            element={
              <React.Suspense fallback={<MainSkeleton />}>
                <ResetPassword />
              </React.Suspense>
            }
          />
          {/* SaaS Admin Portal */}
          <Route 
            path="/admin/*" 
            element={
              isSaaSStaff ? (
                <React.Suspense fallback={<MainSkeleton />}>
                <SaaSLayout userRole={userRole}>
                  <React.Suspense fallback={<PageSkeleton />}>
                    <Routes>
                      <Route path="/dashboard" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
                            <SuperAdminDashboard />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/tailors" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
                            <AdminTailors />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/licenses" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
                            <AdminTenantLicenses />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/roles" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin']}>
                            <RolePermissionsSettings isSuperAdmin={true} />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/tailors/:tenantId/analytics" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales']}>
                            <TenantAnalyticsDashboard />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/reports" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales']}>
                            <SaaSReports />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/withdrawals" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin', 'billing_admin']}>
                            <SaaSWithdrawals />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/subscriptions" element={
                        <RouteBoundary>
                          {/* approve_subscription_request/reject_subscription_request are
                              super_admin-only at the DB level (see
                              20260908050000_subscription_requests_table.sql) -- billing_admin/
                              sales could view this page but every approve/reject click would
                              fail with a permission error, so it's super_admin-only here too. */}
                          <RoleGuard allowedRoles={['super_admin']}>
                            <SubscriptionRequestsAdminManager />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/audit" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin']}>
                            <SaaSAuditLogs />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/blog" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin']}>
                            <AdminBlogEditor />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/system" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin']}>
                            <SaaSSystemSettings />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/assistant-settings" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin']}>
                            <SaaSAssistantSettings />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="/team" element={
                        <RouteBoundary>
                          <RoleGuard allowedRoles={['super_admin']}>
                            <SaaSTeamManagement />
                          </RoleGuard>
                        </RouteBoundary>
                      } />
                      <Route path="*" element={<Navigate to="/admin/dashboard" />} />
                    </Routes>
                  </React.Suspense>
                </SaaSLayout>
                </React.Suspense>
              ) : <Navigate to="/login" />
            }
          />
          {/* Referral Partner Portal — standalone accounts, unrelated to any tenant */}
          <Route
            path="/partner/*"
            element={
              isReferralPartner ? (
                <React.Suspense fallback={<PageSkeleton />}>
                  <Routes>
                    <Route path="/referrals" element={<PartnerReferrals />} />
                    <Route path="*" element={<Navigate to="/partner/referrals" />} />
                  </Routes>
                </React.Suspense>
              ) : (
                <React.Suspense fallback={<PageSkeleton />}>
                  <Routes>
                    <Route path="/login" element={<PartnerLogin />} />
                    <Route path="*" element={<Navigate to="/partner/login" />} />
                  </Routes>
                </React.Suspense>
              )
            }
          />
          <Route path="/invoice-test" element={<React.Suspense fallback={<div>Loading...</div>}>{React.createElement(React.lazy(() => import('./components/printing/InvoiceReceipt')))}</React.Suspense>} />

          {/* User Onboarding */}
          <Route 
            path="/onboarding" 
            element={
              needsOnboarding ? (
                <React.Suspense fallback={<MainSkeleton />}>
                  <Onboarding onComplete={() => refreshDbUser()} />
                </React.Suspense>
              ) : <Navigate to="/" />
            } 
          />

          {/* Authentication */}
          <Route 
            path="/login"
            element={
              localStorage.getItem('is_registering') === 'true' ? <Login /> : (
              (user && isApproved) ? <Navigate to="/" /> : (
                needsOnboarding ? <Navigate to="/onboarding" /> : (
                  (user && !isApproved) ? (
                    showAccountIssue ? (
                      <AccountIssueScreen
                        variant={resolveError ? 'error' : hasNoProfile ? 'no_profile' : 'not_approved'}
                        email={user.email}
                        detail={resolveError}
                        onRetry={refreshDbUser}
                        onLogout={logout}
                      />
                    ) : <MainSkeleton />
                  ) : <Login />
                )
              ))
            }
          />

          {/* Root Route — Landing page for visitors, Dashboard for logged-in tenants */}
          <Route
            path="/"
            element={
              (user && isApproved) ? (
                isReferralPartner ? (
                  <Navigate to="/partner/referrals" />
                ) : needsOnboarding ? (
                  <Navigate to="/onboarding" />
                ) : (
                  userRole === 'super_admin' && !impersonationTenantId ? (
                    <Navigate to="/admin/dashboard" />
                  ) : (
                    savedLayoutMode === 'grid' ? (
                      <>
                        <Layout 
                          role={userRole || 'tailor'} 
                          tenantId={effectiveTenantId!}
                          currentStaff={currentStaff}
                          onLock={() => setIsLocked(true)}
                          isLocked={isLocked}
                        >
                          <React.Suspense fallback={<PageSkeleton />}>
                            <Routes>
                              <Route path="/" element={userRole === 'super_admin' && !impersonationTenantId ? <Navigate to="/admin/dashboard" /> : <HomeRedirect role={effectiveRole}><RouteBoundary><Dashboard tenantId={effectiveTenantId!} /></RouteBoundary></HomeRedirect>} />
                              <Route path="/start" element={<RouteBoundary><QuickStart tenantId={effectiveTenantId!} /></RouteBoundary>} />
                              <Route path="/dashboard" element={currentStaff?.role === 'tailor' ? <Navigate to="/my-work" replace /> : ( // the tailor has no home: «شغلي» (sign-in lands here)
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager']} permission="dashboard.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    {userRole === 'super_admin' && !impersonationTenantId ? <Navigate to="/admin/dashboard" /> : <Dashboard tenantId={effectiveTenantId!} />}
                                  </ProtectedRoute>
                                </RouteBoundary>
                              )} />
                              <Route path="/sales" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'accountant']} permission={['sales.view', 'invoices.view', 'shifts.manage']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <Sales tenantId={effectiveTenantId!} />
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/orders" element={<RouteBoundary><ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor']} permission="orders.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><Orders tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                              <Route path="/my-work" element={<RouteBoundary><ProtectedRoute permission="orders.my_work" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'branch_manager', 'accountant', 'warehouse_manager', 'cashier', 'tailor']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><MyWork tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />{/* «شغلي», phase 4 */}
                              <Route path="/orders/new" element={<RouteBoundary><ProtectedRoute permission="orders.create" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><NewOrderPage tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                              {/* Quotes (seen-open-verticals-task.md, shared item 3). */}
                              <Route path="/quotes" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor']} permission="orders.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <React.Suspense fallback={<PageSkeleton />}>
                                      <QuotesPage tenantId={effectiveTenantId!} />
                                    </React.Suspense>
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/customers" element={<RouteBoundary><ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier']} permission="customers.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><Customers tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                              <Route path="/customers/new" element={<RouteBoundary><ProtectedRoute permission="customers.create" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><CustomerFormPage tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                              <Route path="/customers/:id/edit" element={<RouteBoundary><ProtectedRoute permission="customers.edit" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><CustomerFormPage tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                              <Route path="/inventory" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'warehouse_manager']} permission="inventory.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <InventoryManager tenantId={effectiveTenantId!} />
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/suppliers" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'accountant']} permission="suppliers.manage" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <Suppliers tenantId={effectiveTenantId!} />
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/reports" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'accountant']} permission={['reports.view', 'reports.inventory']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <Reports tenantId={effectiveTenantId!} />
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/settings" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin']} permission="settings.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <Settings tenantId={effectiveTenantId!} />
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/referral" element={
                                <RouteBoundary>
                                  <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin']} permission="settings.view" userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                    <Referral tenantId={effectiveTenantId!} />
                                  </ProtectedRoute>
                                </RouteBoundary>
                              } />
                              <Route path="/403" element={<AccessDenied userRole={effectiveRole} />} />
                              <Route path="*" element={<Navigate to="/" />} />
                            </Routes>
                          </React.Suspense>
                        </Layout>
                        {/* LockScreen has no exit animation on its root, so no AnimatePresence here. */}
                          {isLocked && (
                            <React.Suspense fallback={null}>
                              <LockScreen 
                              currentStaff={currentStaff} 
                              onUnlock={() => setIsLocked(false)} 
                              tenantId={effectiveTenantId || undefined}
                              onUnlockWithStaff={(staff) => {
                                setCurrentStaff(staff);
                                setIsLocked(false);
                              }}
                            />
                            </React.Suspense>
                          )}
                      </>
                    ) : (
                      // The first page by who signed in (HomeRedirect): the screen, «شغلي», the till, or «الرئيسية».
                      // (Not before the staff member is known: without one, nobody has a tool and all would go to «الرئيسية».)
                      // No shell here, so the rule loads the shop's activity itself (HomeRedirectOutside).
                      !currentStaff && currentUserStaff ? <MainSkeleton /> : <HomeRedirectOutside role={effectiveRole} tenantId={effectiveTenantId}><Navigate to="/dashboard" replace /></HomeRedirectOutside>
                    )
                  )
                )
              ) : (
                <LandingRedirect />
              )
            } 
          />

          {/* Main Application Routes */}
          <Route 
            path="/*"
            element={
              (user && isApproved) ? (
                isReferralPartner ? (
                  <Navigate to="/partner/referrals" />
                ) : needsOnboarding ? (
                  <Navigate to="/onboarding" />
                ) : (
                  <>
                    <Layout 
                      role={userRole || 'tailor'} 
                      tenantId={effectiveTenantId!}
                      currentStaff={currentStaff}
                      onLock={() => setIsLocked(true)}
                      isLocked={isLocked}
                    >
                      <React.Suspense fallback={<PageSkeleton />}>
                        <Routes>
                          <Route path="/" element={userRole === 'super_admin' && !impersonationTenantId ? <Navigate to="/admin/dashboard" /> : <HomeRedirect role={effectiveRole}><RouteBoundary><Dashboard tenantId={effectiveTenantId!} /></RouteBoundary></HomeRedirect>} />
                          <Route path="/start" element={<RouteBoundary><QuickStart tenantId={effectiveTenantId!} /></RouteBoundary>} />
                          <Route path="/dashboard" element={currentStaff?.role === 'tailor' ? <Navigate to="/my-work" replace /> : ( // the tailor has no home: «شغلي» (sign-in lands here)
                            <RouteBoundary>
                              <ProtectedRoute permission="dashboard.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                {userRole === 'super_admin' && !impersonationTenantId ? <Navigate to="/admin/dashboard" /> : <Dashboard tenantId={effectiveTenantId!} />}
                              </ProtectedRoute>
                            </RouteBoundary>
                          )} />
                          <Route path="/sales" element={
                            <RouteBoundary>
                              <ProtectedRoute allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'accountant']} permission={['sales.view', 'invoices.view', 'shifts.manage']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <Sales tenantId={effectiveTenantId!} />
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/orders" element={<RouteBoundary><ProtectedRoute permission="orders.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><Orders tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                          <Route path="/my-work" element={<RouteBoundary><ProtectedRoute permission="orders.my_work" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'branch_manager', 'accountant', 'warehouse_manager', 'cashier', 'tailor']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><MyWork tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />{/* «شغلي», phase 4 */}
                          <Route path="/orders/new" element={<RouteBoundary><ProtectedRoute permission="orders.create" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><NewOrderPage tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                          {/* Quotes (seen-open-verticals-task.md, shared item 3) -- in both route sets. */}
                          <Route path="/quotes" element={
                            <RouteBoundary>
                              <ProtectedRoute permission="orders.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier', 'tailor']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <React.Suspense fallback={<PageSkeleton />}>
                                  <QuotesPage tenantId={effectiveTenantId!} />
                                </React.Suspense>
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/customers" element={<RouteBoundary><ProtectedRoute permission="customers.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><Customers tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                          <Route path="/customers/new" element={<RouteBoundary><ProtectedRoute permission="customers.create" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><CustomerFormPage tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                          <Route path="/customers/:id/edit" element={<RouteBoundary><ProtectedRoute permission="customers.edit" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'cashier']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}><CustomerFormPage tenantId={effectiveTenantId!} /></ProtectedRoute></RouteBoundary>} />
                          <Route path="/inventory" element={
                            <RouteBoundary>
                              <ProtectedRoute permission="inventory.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'warehouse_manager']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <InventoryManager tenantId={effectiveTenantId!} />
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/suppliers" element={
                            <RouteBoundary>
                              <ProtectedRoute permission="suppliers.manage" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'accountant']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <Suppliers tenantId={effectiveTenantId!} />
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/reports" element={
                            <RouteBoundary>
                              <ProtectedRoute permission={['reports.view', 'reports.inventory']} allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin', 'manager', 'accountant']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <Reports tenantId={effectiveTenantId!} />
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/settings" element={
                            <RouteBoundary>
                              <ProtectedRoute permission="settings.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <Settings tenantId={effectiveTenantId!} />
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/referral" element={
                            <RouteBoundary>
                              <ProtectedRoute permission="settings.view" allowedRoles={['super_admin', 'tenant_admin', 'owner', 'admin']} userRole={effectiveRole} staff={currentStaff} isImpersonating={!!impersonationTenantId}>
                                <Referral tenantId={effectiveTenantId!} />
                              </ProtectedRoute>
                            </RouteBoundary>
                          } />
                          <Route path="/403" element={<AccessDenied userRole={effectiveRole} />} />
                          <Route path="*" element={<Navigate to="/" />} />
                        </Routes>
                      </React.Suspense>
                    </Layout>
                    {/* LockScreen has no exit animation on its root, so no AnimatePresence here. */}
                      {isLocked && (
                        <React.Suspense fallback={null}>
                          <LockScreen 
                          currentStaff={currentStaff} 
                          onUnlock={() => setIsLocked(false)} 
                          tenantId={effectiveTenantId || undefined}
                          onUnlockWithStaff={(staff) => {
                            setCurrentStaff(staff);
                            setIsLocked(false);
                          }}
                        />
                        </React.Suspense>
                      )}
                  </>
                )
              ) : <Navigate to="/login" />
            } 
          />
        </Routes>
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <ThemeProvider>
            <Router>
              <AuthProvider>
                <BrandingProvider>
                  <StaffProvider>
                    <AppContent />
                  </StaffProvider>
                </BrandingProvider>
              </AuthProvider>
            </Router>
          </ThemeProvider>
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
