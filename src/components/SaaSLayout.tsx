import React, { useState, useEffect, useCallback, useRef } from 'react';
import { endActingSession } from '../lib/actingSession';
import { SkipLink } from './ui/SkipLink';
import { useMeasuredSteps } from '../hooks/useShellLayout';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, ShieldCheck, Users, BarChart3, Settings, LogOut, ChevronRight, Search, Bell, User, LayoutDashboard, Clock, CreditCard, Newspaper, Inbox } from 'lucide-react';
import { SalemMenuIcon } from './ui/SalemMenuIcon';
import { RiyalIcon, InvoiceIcon } from './ui/seenIconComponents';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { logSaaSSecurityEvent } from '../services/saasSecurityService';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase/client';
import { useTranslation } from 'react-i18next';
import UserPreferencesMenu from './UserPreferencesMenu';
import ImpersonationBanner, { IMPERSONATION_BANNER_HEIGHT } from './ImpersonationBanner';
import { endImpersonation } from '../services/impersonationService';
import TwoFactorChallenge from './TwoFactorChallenge';
import TempPasswordModal from './superadmin/TempPasswordModal';
import { MfaBanner, MfaRequired } from './superadmin/MfaGate';
import { mfaGateState, useOwnPlatformSettings } from './superadmin/platformSettings';
import { useSaaSAlerts } from './superadmin/saasAlerts';

import { IconInput } from './ui/IconInput';

import { isRtlLang, localeOf } from '../lib/direction';
import { useIdleTimeout } from '../hooks/useIdleTimeout';

interface SaaSLayoutProps {
  children: React.ReactNode;
  userRole: string | null;
}

const SAAS_MENU_ITEMS = [
  { id: 'overview', labelKey: 'saas.menu_overview', icon: LayoutDashboard, path: '/admin/dashboard', roles: ['super_admin', 'support_tech', 'billing_admin', 'sales'] },
  { id: 'tenants', labelKey: 'saas.menu_tenants', icon: Users, path: '/admin/tailors', roles: ['super_admin', 'support_tech', 'billing_admin', 'sales'] },
  { id: 'licenses', labelKey: 'saas.menu_licenses', icon: InvoiceIcon, path: '/admin/licenses', roles: ['super_admin', 'support_tech', 'billing_admin', 'sales'] },
  { id: 'roles', labelKey: 'saas.menu_roles', icon: ShieldCheck, path: '/admin/roles', roles: ['super_admin'] },
  { id: 'reports', labelKey: 'saas.menu_reports', icon: BarChart3, path: '/admin/reports', roles: ['super_admin', 'billing_admin', 'sales'] },
  { id: 'subscriptions', labelKey: 'saas.menu_subscriptions', icon: CreditCard, path: '/admin/subscriptions', roles: ['super_admin', 'billing_admin'] },
  { id: 'payments', labelKey: 'saas.payments.menu', icon: CreditCard, path: '/admin/payments', roles: ['super_admin', 'billing_admin'] },
  { id: 'leads', labelKey: 'saas.console.layout.menu_leads', icon: Inbox, path: '/admin/leads', roles: ['super_admin'] },
  { id: 'withdrawals', labelKey: 'saas.menu_withdrawals', icon: RiyalIcon, path: '/admin/withdrawals', roles: ['super_admin', 'billing_admin'] },
  { id: 'audit', labelKey: 'saas.menu_audit', icon: Shield, path: '/admin/audit', roles: ['super_admin'] },
  { id: 'blog', labelKey: 'saas.menu_blog', icon: Newspaper, path: '/admin/blog', roles: ['super_admin'] },
  { id: 'team', labelKey: 'saas.menu_team', icon: Users, path: '/admin/team', roles: ['super_admin'] },
  { id: 'system', labelKey: 'saas.menu_system', icon: Settings, path: '/admin/system', roles: ['super_admin'] },
  { id: 'assistant', labelKey: 'saas.menu_assistant', icon: SalemMenuIcon, path: '/admin/assistant-settings', roles: ['super_admin'] },
];

export default function SaaSLayout({ children, userRole }: SaaSLayoutProps) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);

  const navigate = useNavigate();
  const location = useLocation();
  const { impersonationTenantId, setImpersonationTenantId, dbUser, user: currentAuthUser } = useAuth();
  const mainRef = useMeasuredSteps<HTMLElement>();
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [impersonatedTenantName, setImpersonatedTenantName] = useState<string | null>(null);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile && !isSidebarOpen) {
        // Option: expand sidebar automatically on desktop, or let it stay collapsed.
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isSidebarOpen]);
  
  const [quickSearchValue, setQuickSearchValue] = useState('');
  const handleQuickSearch = useCallback(() => {
    const q = quickSearchValue.trim();
    if (!q) return;
    navigate(`/admin/tailors?${new URLSearchParams({ q })}`);
  }, [quickSearchValue, navigate]);

  const [showNotifications, setShowNotifications] = useState(false);
  const { alerts: notifications, unreadCount, pendingRequests, markAllAsRead, markAsRead } = useSaaSAlerts(userRole, t, i18n.language);
  const notificationsRef = useRef<HTMLDivElement>(null);

  // One read of saas_settings for this account: the temporary password and the 2FA date
  // (superadmin/platformSettings.ts; it was read twice).
  const { data: ownSettings } = useOwnPlatformSettings(currentAuthUser?.id);
  const [passwordDone, setPasswordDone] = useState(false);
  const mustChangePassword = !!ownSettings?.mustChangePassword && !passwordDone;

  // 1. Session Timeout Logic (Idle Timeout)
  const IDLE_TIMEOUT = 15 * 60 * 1000; // 15 minutes
  // Warn this long before the forced logout, so an admin mid-form (Roles,
  // System Settings, ...) gets a chance to stay signed in instead of losing
  // unsaved input with no notice.
  const IDLE_WARNING_LEAD = 60 * 1000; // 60 seconds

  const handleLogout = useCallback(async () => {
    await logSaaSSecurityEvent('saas_logout', 'User logged out or session timed out');
    try {
      localStorage.clear();
      sessionStorage.clear();
      // S-35 (audit 2026-11-22): the PIN session ends with the sign-in, on the server too.
      await endActingSession();
      await supabase.auth.signOut();
    } catch (e) {
      console.error(e);
    }
    window.location.replace('/login');
  }, [navigate]);

  // useIdleTimeout keeps activity timestamps in a ref, not React state --
  // the previous inline version stored lastActivity via useState and
  // listed it as this effect's dependency, so every single mousemove tore
  // down and recreated the window listeners + interval and forced a full
  // layout re-render (confirmed live: a few dozen rapid mousemove events
  // froze the tab).
  const { showWarning: showIdleWarning, resetActivity: stayLoggedIn } = useIdleTimeout(
    IDLE_TIMEOUT,
    IDLE_WARNING_LEAD,
    handleLogout
  );

  // 2. 2FA Verification Check -- seen-admin-reengineering-task.md بند 7.
  // nextLevel هو 'aal2' فقط إذا كان الحساب يملك عامل TOTP موثَّق فعلاً؛
  // حساب بلا تفعيل 2FA يبقى يدخل كالمعتاد (nextLevel = 'aal1').
  const [mfaChecked, setMfaChecked] = useState(false);
  const [needsMfaChallenge, setNeedsMfaChallenge] = useState(false);
  const [hasMfa, setHasMfa] = useState<boolean | null>(null);
  useEffect(() => {
    (async () => {
      try {
        const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (!error && data) {
          setNeedsMfaChallenge(data.nextLevel === 'aal2' && data.currentLevel !== 'aal2');
          setHasMfa(data.nextLevel === 'aal2');
        }
      } finally {
        setMfaChecked(true);
      }
    })();
  }, []);

  // 3. Impersonation Check (Fetch names)
  useEffect(() => {
    const fetchTenantName = async () => {
      if (impersonationTenantId) {
        try {
          const { data } = await supabase
            .from('tenants')
            .select('name')
            .eq('id', impersonationTenantId)
            .single();
          if (data) setImpersonatedTenantName(data.name);
        } catch (error) {
          console.error("Error fetching impersonated tenant name:", error);
          setImpersonatedTenantName(t('saas.console.unknown_shop'));
        }
      } else {
        setImpersonatedTenantName(null);
      }
    };
    fetchTenantName();
  }, [impersonationTenantId, t]);

  // Click outside to close notifications
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const stopImpersonation = async () => {
    if (impersonationTenantId) await endImpersonation(impersonationTenantId);
    setImpersonationTenantId(null);
    window.location.href = '/admin/dashboard';
  };

  const getRoleLabel = (role: string | null) => {
    switch (role) {
      case 'super_admin': return t('saas.role_super_admin', 'المدير العام');
      case 'support_tech': return t('saas.role_support_tech', 'فريق الدعم الفني');
      case 'billing_admin': return t('saas.role_billing_admin', 'فريق المبيعات والمحاسبة');
      default: return t('saas.console.roles.staff');
    }
  };

  if (mfaChecked && needsMfaChallenge) {
    return <TwoFactorChallenge onVerified={() => setNeedsMfaChallenge(false)} />;
  }
  // seen-superadmin-audit-2026-12-10-task.md, phase 2 item 9: a banner, then required.
  const mfaGate = mfaGateState({ hasMfa, requiredFrom: ownSettings?.mfaRequiredFrom ?? null, now: new Date() });
  if (mfaGate === 'required') return <MfaRequired />;

  return (
    <div
      className="w-full overflow-hidden bg-surface flex font-sans"
      style={{
        height: impersonationTenantId ? `calc(100vh - ${IMPERSONATION_BANNER_HEIGHT}px)` : '100vh',
        marginTop: impersonationTenantId ? IMPERSONATION_BANNER_HEIGHT : 0,
      }}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <SkipLink targetId="saas-main" />
      <ImpersonationBanner
        tenantId={impersonationTenantId}
        tenantLabel={impersonatedTenantName}
        onEnd={stopImpersonation}
      />

      {/* Sidebar Overlay for mobile */}
      <AnimatePresence>
        {isSidebarOpen && isMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{
          width: (isMobile || isSidebarOpen) ? 280 : 80,
          x: (isMobile && !isSidebarOpen) ? (isRtl ? 280 : -280) : 0
        }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        style={isMobile ? { top: impersonationTenantId ? IMPERSONATION_BANNER_HEIGHT : 0 } : undefined}
        className={cn(
          "bg-surface border-l rtl:border-l ltr:border-r border-border shadow-2xl shadow-brand/5 relative z-40 flex flex-col h-screen sticky top-0",
          isMobile && cn("fixed inset-y-0 z-40", isRtl ? "right-0" : "left-0")
        )}
      >
        {/* Sidebar Header */}
        <div className={cn("p-6 flex items-center", (isSidebarOpen || isMobile) ? "gap-4" : "justify-center px-0")}>
          <div className="w-10 h-10 bg-brand rounded-xl flex items-center justify-center shadow-lg shadow-brand/20 shrink-0">
            <Shield className="text-white" size={24} />
          </div>
          {(isSidebarOpen || isMobile) && (
            <div className="overflow-hidden whitespace-nowrap">
              <h1 className="text-lg font-black text-content">{t('saas.console.layout.brand')}</h1>
              <p className="text-sm text-content-muted font-black">{t('saas.console.layout.brand_note')}</p>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
          {SAAS_MENU_ITEMS.filter(item => {
            if (!userRole) return false;
            const isOwnerEquivalent = userRole === 'owner' || userRole === 'super_admin';
            return item.roles.includes(userRole) || (isOwnerEquivalent && item.roles.includes('super_admin'));
          }).map((item) => {
            const isActive = location.pathname === item.path;
            
            return (
              <Link 
                key={item.id}
                to={item.path}
                onClick={() => isMobile && setIsSidebarOpen(false)}
                className={cn(
                  "flex items-center rounded-2xl transition-all group relative",
                  (isSidebarOpen || isMobile) ? "gap-4 p-4" : "justify-center p-4",
                  isActive ? "bg-brand text-white shadow-xl shadow-brand/20" : "text-content-muted hover:bg-surface-muted hover:text-brand"
                )}
              >
                <item.icon size={24} className={cn("shrink-0", isActive ? "text-white" : "group-hover:scale-110 transition-transform")} />
                {(isSidebarOpen || isMobile) && <span className="font-bold text-sm truncate">{t(item.labelKey)}</span>}
                {/* The count only (phase 4): the list is on its page. */}
                {item.id === 'subscriptions' && pendingRequests > 0 && (
                  <span data-menu-count="" className={cn('min-w-6 h-6 px-1.5 rounded-full text-sm font-black leading-none flex items-center justify-center tabular-nums',
                    (isSidebarOpen || isMobile) ? 'ms-auto' : 'absolute top-1 end-1',
                    isActive ? 'bg-white text-brand' : 'bg-danger text-white')}>{pendingRequests}</span>
                )}
                {(!isSidebarOpen && !isMobile) && isActive && (
                  <div className="absolute right-0 ltr:right-auto ltr:left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-brand rounded-l-full ltr:rounded-r-full" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-border">
          <button 
            onClick={handleLogout}
            className={cn(
              "w-full flex items-center rounded-2xl text-danger hover:bg-danger/10 transition-all font-bold text-sm",
              (isSidebarOpen || isMobile) ? "gap-4 p-4" : "justify-center p-4"
            )}
          >
            <LogOut size={24} className="shrink-0" />
            {(isSidebarOpen || isMobile) && <span>{t('saas.logout', 'تسجيل الخروج')}</span>}
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main ref={mainRef} id="saas-main" tabIndex={-1} className="flex-1 flex flex-col min-w-0 overflow-hidden outline-none focus-visible:shadow-none">
        {mfaGate === 'banner' && <MfaBanner requiredFrom={ownSettings?.mfaRequiredFrom ?? null} />}
        {/* Top Header */}
        <header className="h-20 bg-surface border-b border-border px-4 main-640:px-8 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 main-640:gap-4 min-w-0">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-surface-muted rounded-xl transition-all text-content-muted animate-none"
            >
              <ChevronRight size={24} className={cn("transition-transform", (!isSidebarOpen ? isRtl : !isRtl) && "rotate-180")} />
            </button>
            <div className="hidden main-640:block h-8 w-px bg-border mx-2" />
            <div className="hidden main-640:flex flex-col min-w-0">
              <span className="text-sm font-black text-content">{t('common.welcome_user', { name: dbUser?.display_name || currentAuthUser?.user_metadata?.full_name || t('common.support_engineer') })}</span>
              <span className="text-sm font-bold text-brand">{getRoleLabel(userRole)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 main-640:gap-4">
            <div className="hidden main-900:block w-64">
              <IconInput
                type="text"
                name="saas-quick-search"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
                value={quickSearchValue}
                onChange={(e) => setQuickSearchValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleQuickSearch(); } }}
                placeholder={t('saas.quick_search', 'بحث سريع...')}
                startIcon={Search}
                className="rounded-2xl"
              />
            </div>

            {/* Language Preferences */}
            <UserPreferencesMenu role={userRole} dropdownPosition="bottom" />

            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                aria-label={t('dashboard.notifications')}
                aria-expanded={showNotifications}
                className="p-3 bg-surface-muted text-content-muted rounded-2xl hover:bg-surface transition-all relative"
              >
                <Bell size={20} aria-hidden="true" />
                {unreadCount > 0 && (
                  // A pill that grows with its number (it was a 16px circle under 14px type).
                  <span className="absolute -top-1 -start-1 min-w-6 h-6 px-1.5 bg-danger text-white text-sm leading-none font-black rounded-full border-2 border-surface flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '+9' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      "absolute mt-2 w-[min(24rem,calc(100vw-2rem))] bg-surface border border-border rounded-3xl shadow-2xl z-50 overflow-hidden",
                      isRtl ? "left-0" : "right-0"
                    )}
                  >
                    <div className="p-4 border-b border-border flex items-center justify-between bg-surface-muted/30">
                      <h3 className="font-black text-content">{t('saas.notifications', 'التنبيهات')} ({unreadCount})</h3>
                      {unreadCount > 0 && (
                        <button 
                          onClick={markAllAsRead}
                          className="text-sm text-brand font-bold hover:underline"
                        >
                          {t('saas.mark_all_read', 'تحديد الكل كمقروء')}
                        </button>
                      )}
                    </div>
                    
                    <div className="max-h-[400px] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="p-8 text-center text-content-muted">
                          <Bell size={32} className="mx-auto mb-3 opacity-20" />
                          <p className="font-bold">{t('saas.no_notifications', 'لا توجد تنبيهات حالياً')}</p>
                        </div>
                      ) : (
                        <div className="divide-y divide-border">
                          {notifications.map((notif) => (
                            <div 
                              key={notif.id}
                              onClick={() => markAsRead(notif.id)}
                              className={cn(
                                "p-4 hover:bg-surface-muted/50 transition-colors cursor-pointer flex gap-4",
                                !notif.read && "bg-brand/5"
                              )}
                            >
                              <div className={cn(
                                "w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-sm",
                                notif.type === 'new_tenant' ? "bg-[var(--seen-success-bg)] text-success"
                                  : notif.type === 'subscription_request' ? "bg-brand/10 text-brand"
                                  : "bg-[var(--seen-warning-bg)] text-warning"
                              )}>
                                {notif.type === 'new_tenant' ? <User size={18} />
                                  : notif.type === 'subscription_request' ? <CreditCard size={18} />
                                  : <Clock size={18} />}
                              </div>
                              <div className="flex-1 space-y-1">
                                <h4 className={cn("font-bold text-sm", notif.read ? "text-content" : "text-brand")}>
                                  {notif.title}
                                </h4>
                                <p className="text-sm text-content-muted font-medium line-clamp-2 leading-relaxed">
                                  {notif.message}
                                </p>
                                <span className="text-sm text-content-muted font-bold pt-1 block opacity-75">
                                  {new Date(notif.date).toLocaleDateString(localeOf(i18n.language), { 
                                    month: 'short', 
                                    day: 'numeric', 
                                    hour: '2-digit', 
                                    minute: '2-digit' 
                                  })}
                                </span>
                              </div>
                              {!notif.read && (
                                <div className="shrink-0 flex items-center justify-center">
                                  <div className="w-2 h-2 rounded-full bg-brand" />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="p-3 border-t border-border bg-surface-muted/30 text-center">
                      <Link to="/admin/dashboard" onClick={() => setShowNotifications(false)} className="text-sm font-black text-content hover:text-brand transition-colors">
                        {t('saas.view_dashboard', 'عرض لوحة التحكم')}
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div role="img" aria-label={t('saas.console.layout.account', { name: dbUser?.display_name || currentAuthUser?.user_metadata?.full_name || currentAuthUser?.email || '', role: getRoleLabel(userRole) })}
              title={t('saas.console.layout.account', { name: dbUser?.display_name || currentAuthUser?.user_metadata?.full_name || currentAuthUser?.email || '', role: getRoleLabel(userRole) })}
              className="w-10 h-10 shrink-0 bg-brand/10 text-brand rounded-2xl flex items-center justify-center font-black shadow-sm">
              {(dbUser?.display_name || currentAuthUser?.user_metadata?.full_name || currentAuthUser?.email || '؟').charAt(0)}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-y-auto p-4 main-640:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </div>
      </main>

      <AnimatePresence>
        {mustChangePassword && (
          <TempPasswordModal onDone={() => setPasswordDone(true)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showIdleWarning && (
          <div className="fixed bottom-6 inset-x-0 z-[110] flex justify-center px-4 pointer-events-none" dir={isRtl ? 'rtl' : 'ltr'}>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="pointer-events-auto bg-surface border border-warning/30 shadow-2xl rounded-2xl px-5 py-4 flex items-center gap-4 max-w-md w-full"
            >
              <div className="w-10 h-10 bg-[var(--seen-warning-bg)] text-warning rounded-xl flex items-center justify-center shrink-0">
                <Clock size={20} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-black text-content">{t('saas.idle_warning_title')}</p>
                <p className="text-sm text-content-muted font-medium mt-0.5">{t('saas.idle_warning_desc')}</p>
              </div>
              <button
                type="button"
                onClick={stayLoggedIn}
                className="shrink-0 bg-brand text-white text-sm font-black px-4 py-2.5 rounded-xl hover:bg-brand/90 transition-all"
              >
                {t('saas.idle_warning_stay')}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
