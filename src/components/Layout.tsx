import { useDialogOpen } from '../hooks/useDialogOpen';
import React from 'react';
import { SkipLink } from './ui/SkipLink';
import { useMeasuredSteps, useShellLayout } from '../hooks/useShellLayout';
import { assistantWidthCss } from '../lib/shellLayout';
import SubscriptionExpiryBanner from './SubscriptionExpiryBanner';
import { setShopWhatsAppSettings } from '../utils/whatsapp';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LogOut,
  ChevronLeft, ChevronDown,
  Lock,
  Building2,
  ArrowRightLeft,
  Globe,
  Sun,
  Moon,
  LayoutGrid,
  List,
  Menu,
  X as XIcon
} from 'lucide-react';
import { Icon } from './ui/Icon';
import OfflineBanner from './OfflineBanner';
// Lazy: it reads the offline queue through Dexie, which then stays out of the
// startup download (seen-performance-first-open-login-task.md Phase 2).
const OfflineStatusIndicator = React.lazy(() => import('./OfflineStatusIndicator'));
import UpdateAvailableBanner from './UpdateAvailableBanner';
import { supabase } from '../lib/supabase/client';
import { readTenantRow, setTestTools, setVatOff } from '../lib/tenantRow';
import { cn } from '../lib/utils'; import { isFitPage, isFormPage, isFocusPage } from '../lib/formPages'; import { QuickStartLink, QuickStartSectionsLabel } from './start/QuickStartLink'; import { pageTitle, usePageTitle } from '../lib/pageTitle'; import { SettingsSidebarSections } from './settings/SettingsSidebarSections';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../contexts/ThemeContext';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { motion, AnimatePresence } from 'motion/react';

import { UserRole, Staff as StaffType, PermissionKey } from '../types';
import { getFilteredNavItems, isNavModuleOn, navLabelKey } from '../config/navigation';
import { usePermissions } from '../hooks/usePermissions';
import { VerticalConfigProvider, useVerticalConfig } from '../hooks/useVerticalConfig';
import { useVerticalTerms } from '../hooks/useVerticalTerms';
import UserPreferencesMenu from './UserPreferencesMenu';
import ImpersonationBanner, { IMPERSONATION_BANNER_HEIGHT } from './ImpersonationBanner';
import { endImpersonation } from '../services/impersonationService';
// Phase 2 of seen-performance-first-open-login-task.md: the next three load
// after the shell is on screen instead of in the startup bundle.
const SupportConsentModal = React.lazy(() => import('./SupportConsentModal'));
const LegalReacceptGate = React.lazy(() => import('./LegalReacceptGate'));
import StaffTutorialModal from './StaffTutorialModal';
const SeenAIFab = React.lazy(() => import('./SeenAIFab'));
import ErrorBoundary from './ErrorBoundary';
import { useConfirm } from '../contexts/ConfirmContext';
const OnboardingTour = React.lazy(() => import('./OnboardingTour'));
import SetupChecklistBar from './SetupChecklistBar';
import NewOrderAlert from './NewOrderAlert';




import { isRtlLang } from '../lib/direction';
import { usePosCartOnScreen } from '../lib/posCartOnScreen';
import { aiFabClassName } from './assistant/aiFabPlacement'; import { AssistantControlContext } from './assistant/AssistantControlContext';

interface LayoutProps {
  children: React.ReactNode;
  role?: UserRole | null;
  tenantId?: string | null;
  currentStaff?: StaffType | null;
  onLock?: () => void;
  isLocked?: boolean;
}

/**
 * The shop's activity settings wrap the whole shell, so the menu itself can
 * follow them (seen-verticals-readiness-task.md Phase 6: a fabric store has
 * no orders section).
 */
export default function Layout(props: LayoutProps) {
  return (
    <VerticalConfigProvider tenantId={props.tenantId}>
      <LayoutShell {...props} />
    </VerticalConfigProvider>
  );
}

function LayoutShell({ children, role, tenantId, currentStaff, onLock, isLocked = false }: LayoutProps) {
  const { modules: verticalModules, vertical: activeVertical } = useVerticalConfig();
  const tv = useVerticalTerms();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { theme, setTheme } = useTheme();
  const { impersonationTenantId, setImpersonationTenantId, dbUser, logout } = useAuth();
  const [tenantLogo, setTenantLogo] = React.useState<string | null>(null);
  const [tenantName, setTenantName] = React.useState<string>(t('common.tailor_system'));
  const [isLangOpen, setIsLangOpen] = React.useState(false);
  const [layoutMode, setLayoutMode] = React.useState<'sidebar' | 'grid'>('sidebar');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);

  // seen-responsive-layout-task.md Phase 1: the sidebar's fold and the
  // assistant's place are one decision (lib/shellLayout.ts), by the window's
  // width; the content measures itself (data-main on <html>).
  const dialogOpen = useDialogOpen();
  const { shell, setSidebar, openSidebarForNow, endSidebarForNow, assistantOpen, setAssistantOpen, toggleExpanded } = useShellLayout({
    hasSidebar: layoutMode === 'sidebar',
    // The person's choice is kept per shop and employee, once both are known.
    owner: tenantId && currentStaff?.id ? `${tenantId}_${currentStaff.id}` : null,
  });
  const [assistantAvailable, setAssistantAvailable] = React.useState(false); const posCartOnScreen = usePosCartOnScreen();
  const assistantControl = React.useMemo(() => ({ open: assistantOpen, setOpen: setAssistantOpen, available: assistantAvailable }), [assistantOpen, setAssistantOpen, assistantAvailable]);
  // The new order and the customer's page fold the sidebar while open; the saved choice is not touched (isFocusPage).
  const orderFocus = isFocusPage(location.pathname);
  const isCollapsed = shell.sidebar === 'collapsed' || orderFocus;
  const setIsCollapsed = (collapsed: boolean) => setSidebar(collapsed ? 'collapsed' : 'open');
  const mainRef = useMeasuredSteps<HTMLElement>();

  // Settings lists its sections under «الإعدادات» (seen-quickstart-settings-invoice-numbers-task.md, Q2): a folded sidebar opens for now, and folds back on leaving; the saved choice is not touched.
  const onSettings = location.pathname.startsWith('/settings');
  React.useEffect(() => { if (onSettings) openSidebarForNow(); else endSidebarForNow(); }, [onSettings, openSidebarForNow, endSidebarForNow]);

  React.useEffect(() => {
    const fetchTenant = async () => {
      if (tenantId && tenantId !== 'saas_management') {
        try {
          // Shared read (lib/tenantRow): usually already in hand from the identity request.
          const { data, error } = await readTenantRow(tenantId);

          if (data && !error) {
            // P4 (OPERATIONS-13): the shop's WhatsApp settings, for every send button.
            setShopWhatsAppSettings(data.whatsapp_settings, data.name || '');
            setTenantLogo(data.logo_url || null);
            setTenantName(data.name || t('common.tailor_system'));
            setTestTools(data.is_test === true); setVatOff(data.is_tax_enabled === false); // lib/tenantRow.ts: what only some shops see
            // Load layout preference
            const savedMode = localStorage.getItem(`layoutMode_${tenantId}_${currentStaff?.id || role}`);
            if (savedMode) {
              setLayoutMode(savedMode as 'sidebar' | 'grid');
            } else if (data.defaultLayout) {
              setLayoutMode(data.defaultLayout);
            }
          }
        } catch (error) {
          console.error('Error fetching tenant logo:', error);
        }
      }
    };
    fetchTenant();
    window.addEventListener('tenant_settings_updated', fetchTenant);
    return () => {
      window.removeEventListener('tenant_settings_updated', fetchTenant);
    };
  }, [tenantId, t, currentStaff?.id, role]);

  React.useEffect(() => {
    const handleLayoutSync = () => {
      const savedMode = localStorage.getItem(`layoutMode_${tenantId}_${currentStaff?.id || role}`);
      if (savedMode) {
        setLayoutMode(savedMode as 'sidebar' | 'grid');
      }
    };
    window.addEventListener('layout_mode_changed', handleLayoutSync);
    return () => {
      window.removeEventListener('layout_mode_changed', handleLayoutSync);
    };
  }, [tenantId, currentStaff?.id, role]);

  const toggleLayoutMode = () => {
    const newMode = layoutMode === 'sidebar' ? 'grid' : 'sidebar';
    setLayoutMode(newMode);
    const storageKey = `layoutMode_${tenantId}_${currentStaff?.id || role}`;
    localStorage.setItem(storageKey, newMode);
    window.dispatchEvent(new CustomEvent('layout_mode_changed'));

    if (newMode === 'grid') {
      navigate('/');
    } else {
      navigate('/dashboard');
    }
  };

  const { confirm } = useConfirm();
  // P3.4 / RELIABILITY-05: operations still waiting to sync are sent only under
  // the account that made them -- say so before signing out.
  const handleLogout = async () => {
    try {
      const { getPendingOutboxCount } = await import('../lib/offline/outbox');
      const pending = await getPendingOutboxCount();
      if (pending > 0 && !(await confirm({ description: t('common.logout_pending_sync', { count: pending }), danger: true }))) return;
    } catch {
      // the queue could not be read: sign out as asked
    }
    await logout();
  };

  const isSuperAdmin = role === 'super_admin';
  const isSupportTech = role === 'support_tech';
  const isBillingAdmin = role === 'billing_admin';
  const isSaaSStaff = isSuperAdmin || isSupportTech || isBillingAdmin;

  // When impersonating, they want to see the tenant UI
  const isActingAsSaaS = isSaaSStaff && !impersonationTenantId;
  const isImpersonatingSaaS = isSaaSStaff && !!impersonationTenantId;
  
  const isOwner = role === 'owner' || isImpersonatingSaaS;
  const isCashier = role === 'cashier';
  const isTailor = role === 'tailor';

  const effectiveRole = currentStaff?.role || role;

  const { hasPermission, loading: permissionsLoading } = usePermissions(currentStaff ?? null);

  // Dynamic RBAC Menu Configuration
  const navItems = getFilteredNavItems(effectiveRole, isActingAsSaaS, isImpersonatingSaaS).map(item => ({
    ...item,
    label: t(navLabelKey(item, verticalModules), item.defaultLabel ?? item.labelKey)
  }))
  // A section whose module is off for this shop (tenants.enabled_modules,
  // narrowed by the activity -- a fabric store takes no orders) is hidden.
  // Not before the settings are known: nothing disappears while loading.
  .filter(item => isNavModuleOn(item, verticalModules))
  // A section for some activities only (quotes: furniture).
  .filter(item => !item.verticals || (!!activeVertical && item.verticals.includes(activeVertical)))
  .filter(item => {
    // Secondary check for fine-grained permissions if explicitly required
    if (isImpersonatingSaaS || isOwner || effectiveRole === 'super_admin') return true;
    if (item.permissions) return item.permissions.some(p => hasPermission(p as PermissionKey));
    if (item.permission) return hasPermission(item.permission as PermissionKey);
    return true;
  });
  usePageTitle(pageTitle(location.pathname, navItems, t, i18n.language)); // the tab's title, page by page (seen-full-live-test-2026-12-13-task.md, ت15)
  const canViewBilling = hasPermission('settings.billing');

  // Stable identities for the guided tour, so its internal memoization holds
  // instead of rebuilding the step list on every Layout render.
  const tourNavRoutes = React.useMemo(
    () => navItems.map(item => item.to),
    [navItems.map(item => item.to).join('|')] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const tourHasPermission = React.useCallback(
    (key: string) => hasPermission(key as PermissionKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [permissionsLoading, currentStaff?.id, currentStaff?.role]
  );

  return (
    <>
    <div
      // The page gives room to the assistant only when it is docked. Padding
      // alone moves, briefly, and not at all for people who asked for less motion.
      className={cn("flex min-h-[100dvh] bg-surface-muted font-sans overflow-x-clip w-full transition-[padding] duration-200 motion-reduce:transition-none", isLocked && "blur-xl select-none pointer-events-none scale-98")}
      data-assistant={shell.assistant}
      style={{
        height: impersonationTenantId ? `calc(100dvh - ${IMPERSONATION_BANNER_HEIGHT}px)` : '100dvh',
        marginTop: impersonationTenantId ? IMPERSONATION_BANNER_HEIGHT : 0,
        paddingInlineEnd: shell.assistant === 'docked' ? assistantWidthCss(shell.expanded) : undefined,
      }}
    >
      <SkipLink targetId="tour-dashboard-container" />
      {/* The document's one h1: which shop this is. Each screen's title is an h2 under it (src/responsiveGuard.test.ts). */}
      <h1 className="sr-only">{tenantName || t('common.tailor_system')}</h1>
      <ImpersonationBanner
        tenantId={impersonationTenantId}
        tenantLabel={tenantName}
        onEnd={async () => {
          if (impersonationTenantId) await endImpersonation(impersonationTenantId);
          setImpersonationTenantId(null);
          window.location.href = '/admin/dashboard';
        }}
      />
      <div className="fixed left-0 right-0 z-[190] flex flex-col" style={{ top: impersonationTenantId ? IMPERSONATION_BANNER_HEIGHT : 0 }}>
        <OfflineBanner />
      </div>
      <React.Suspense fallback={null}><OfflineStatusIndicator tenantId={tenantId || undefined} /></React.Suspense>
      <UpdateAvailableBanner />
      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      {layoutMode === 'sidebar' && (
        <aside
          id="tour-sidebar"
          data-tour="sidebar"
          dir={isRtl ? 'rtl' : 'ltr'}
          style={{ top: impersonationTenantId ? IMPERSONATION_BANNER_HEIGHT : 0 }}
          className={cn(
            "bg-surface flex flex-col transition-all duration-300 z-40",
            isRtl ? "border-l border-border" : "border-r border-border",
            // Desktop behavior
            isCollapsed ? "lg:w-20" : "lg:w-64",
            // Mobile behavior
            isRtl 
              ? "fixed inset-y-0 right-0 lg:sticky lg:inset-y-0 lg:right-0 lg:left-auto transform" 
              : "fixed inset-y-0 left-0 lg:sticky lg:inset-y-0 lg:left-0 lg:right-auto transform",
            isMobileMenuOpen 
              ? "translate-x-0 w-64 max-w-[80vw] shadow-2xl" 
              : (isRtl ? "translate-x-full lg:translate-x-0" : "-translate-x-full lg:translate-x-0")
          )}
        >
        {/* Collapse Toggle - Desktop only */}
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={t(isCollapsed ? 'common.sidebar_expand' : 'common.sidebar_collapse')}
          aria-expanded={!isCollapsed}
          aria-controls="tour-sidebar"
          data-touch-ok
          className={cn(
            orderFocus ? "hidden" : "hidden lg:flex", "absolute top-10 bg-surface border border-border rounded-full p-1 shadow-sm hover:bg-surface-muted transition-colors z-20",
            // A 24px circle to look at, 44px to press.
            "after:absolute after:-inset-2.5",
            isRtl ? "-left-3" : "-right-3"
          )}
        >
          {/* Reverse the chevron rotation/direction visually since the layout flow is RTL / LTR:
              When expanded (!isCollapsed), collapse moves towards the screen edge on the right under RTL, so we visually rotate the arrow to point right.
              When collapsed (isCollapsed), opening expands it to the left, so arrow points left. */}
          <ChevronLeft 
            size={16} 
            className={cn(
              "transition-transform duration-300", 
              isRtl 
                ? (!isCollapsed ? "rotate-180" : "") 
                : (isCollapsed ? "rotate-180" : "")
            )} 
          />
        </button>

        <div className={cn(
          "p-4 flex items-center border-b border-border min-h-[5.5rem] relative",
          isCollapsed && !isMobileMenuOpen ? "justify-center" : "justify-center w-full"
        )}>
          <Link to="/" data-testid="sidebar-logo" aria-label={t('start.first_page')} onClick={() => setIsMobileMenuOpen(false)} className="flex justify-center items-center py-1 w-full overflow-hidden rounded-2xl">
            <img
              src="/Logo.svg"
              alt="Seen Logo"
              className={cn(
                "object-contain shrink-0 transition-all duration-300",
                (isCollapsed && !isMobileMenuOpen) ? "h-5 max-w-[24px] w-auto" : "w-[120px] h-[80px]"
              )}
            />
          </Link>
          
          {/* Close button for mobile */}
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden absolute left-4 top-1/2 -translate-y-1/2 p-2 hover:bg-surface-muted rounded-full"
          >
            <XIcon size={20} className="text-content-muted" />
          </button>
        </div>

        {currentStaff && (
          <div
            id="tour-user-menu"
            data-tour="user-menu"
            className={cn(
            "px-4 py-4 border-b border-border hidden lg:block",
            isCollapsed ? "lg:flex lg:justify-center" : ""
          )}>
            <UserPreferencesMenu
              currentStaff={currentStaff}
              role={effectiveRole || null}
              tenantLogo={tenantLogo}
              onLock={() => {
                if (onLock) onLock();
              }}
              onLogout={handleLogout}
              layoutMode={layoutMode}
              isCollapsed={isCollapsed}
              dropdownPosition="bottom"
              onToggleLayout={toggleLayoutMode}
            />
          </div>
        )}

        <QuickStartLink variant="sidebar" collapsed={isCollapsed && !isMobileMenuOpen} onNavigate={() => setIsMobileMenuOpen(false)} />
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto overflow-x-hidden"><QuickStartSectionsLabel collapsed={isCollapsed && !isMobileMenuOpen} />
          {permissionsLoading ? (
            <div className="space-y-3 px-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="flex items-center gap-3 py-3 px-3 rounded-2xl bg-surface-muted/30 animate-pulse">
                  <div className="w-5 h-5 rounded-md bg-content-muted/10 shrink-0" />
                  {!isCollapsed && <div className="h-4 bg-content-muted/15 rounded-md w-24 shrink-0" />}
                </div>
              ))}
            </div>
          ) : (
            navItems.map((item) => {
              // The tour's targets, written whole: config/tourSteps looks for these ids in the code.
              const tourId = ({ '/dashboard': 'tour-dashboard-nav', '/sales': 'tour-pos-nav', '/orders': 'tour-orders-nav', '/customers': 'tour-customers-nav', '/inventory': 'tour-inventory-nav', '/suppliers': 'tour-suppliers-nav', '/reports': 'tour-reports-nav', '/settings': 'tour-settings-nav' } as Record<string, string | undefined>)[item.to];

              return (
                <React.Fragment key={item.to}>
                  <NavLink
                    to={item.to}
                    id={tourId}
                    data-tour={tourId ? tourId.replace('tour-', '') : undefined}
                    aria-label={isCollapsed && !isMobileMenuOpen ? item.label : undefined}
                    // On /settings its sections open under it (SettingsSidebarSections); this undoes the 26 November «its own tabs only».
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) => cn(
                      "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group relative",
                      (isActive || (item.to === '/dashboard' && location.pathname === '/') || (item.to === '/orders' && location.pathname === '/my-work'))
                        ? "bg-brand/10 text-brand font-medium" 
                        : "text-content-muted hover:bg-surface-muted hover:text-content",
                      isCollapsed && "lg:justify-center lg:px-0"
                    )}
                  >
                    {({ isActive }) => (
                      <>
                        <Icon name={item.icon} className={cn("shrink-0", !isActive && "group-hover:scale-110 transition-transform")} />
                        {(!isCollapsed || isMobileMenuOpen) && <span data-nav-label className={cn("flex-grow min-w-0 line-clamp-2 break-words leading-snug", isRtl ? "text-right" : "text-left")}>{item.label}</span>}
                        {item.to === '/settings' && onSettings && (!isCollapsed || isMobileMenuOpen) && <ChevronDown size={16} aria-hidden="true" className="shrink-0" />}
                        {/* Tooltip for collapsed state */}
                        {isCollapsed && (
                          <div aria-hidden="true" className="hidden lg:block absolute start-full ms-2 px-2 py-1 bg-brand text-white text-sm rounded-[6px] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50 shadow-lg">
                            {item.label}
                          </div>
                        )}
                      </>
                    )}
                  </NavLink>
                  {item.to === '/settings' && onSettings && (!isCollapsed || isMobileMenuOpen) && <SettingsSidebarSections onNavigate={() => setIsMobileMenuOpen(false)} />}
                </React.Fragment>
              );
            })
          )}
        </nav>

        <div className="p-4 border-t border-border mt-auto hidden lg:block">
        </div>
      </aside>
      )}

      {/* Main Content */}
      {/* overflow-x-clip, not -hidden: "hidden" made this column (and <main>) scroll boxes of their own,
          so on a phone the page never scrolled -- the address bar stayed, a tap on the status bar did not
          go to the top (seen-ui-responsive-alignment-audit-task.md, finding 06). */}
      <div className={cn("flex-1 flex flex-col overflow-x-clip relative min-w-0", isFitPage(location.pathname) && "h-full min-h-0 overflow-y-hidden")}>
        {/* Mobile Header (Fixed Top Bar) */}
        {layoutMode === 'sidebar' && (
          <header
            className="lg:hidden fixed left-0 right-0 h-20 bg-surface/90 backdrop-blur-xl border-b border-border/60 flex items-center justify-between px-4 sm:px-6 shrink-0 z-40 shadow-[0_8px_30px_rgb(0,0,0,0.02)]"
            style={{ top: impersonationTenantId ? IMPERSONATION_BANNER_HEIGHT : 0 }}
            dir={isRtl ? 'rtl' : 'ltr'}
          >
            <div className="flex min-w-0 items-center gap-3">
              <button
                id="tour-mobile-menu-btn"
                data-tour="mobile-menu-btn"
                type="button"
                aria-label={t('common.menu', 'القائمة')}
                aria-expanded={isMobileMenuOpen}
                aria-controls="tour-sidebar"
                onClick={() => setIsMobileMenuOpen(true)}
                className="p-2.5 bg-surface-muted hover:bg-border/60 text-content rounded-2xl transition-all active:scale-95 border border-border/40 flex items-center justify-center shadow-sm cursor-pointer"
              >
                <Menu size={22} />
              </button>
              
              <div className="flex min-w-0 items-center gap-2.5">
                {tenantLogo ? (
                  <img src={tenantLogo} alt="Logo" className="w-10 h-10 rounded-2xl object-cover border border-border/60 shadow-sm shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-2xl bg-brand/10 text-brand flex items-center justify-center font-black text-sm border border-brand/20 shadow-sm shrink-0">
                    {tenantName?.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex min-w-0 flex-col text-start">
                  <span data-shop-name className="font-black text-content line-clamp-2 break-words max-w-[150px] text-sm leading-tight">{tenantName}</span>
                  <div className="flex items-center gap-1.5 mt-0.5 justify-start rtl:justify-start ltr:justify-start">
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse shadow-[0_0_6px_rgba(16,185,129,0.5)]" />
                    <span className="text-sm text-success font-bold uppercase leading-none">
                      {t('saas.status_active')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="flex shrink-0 items-center gap-3">
              <QuickStartLink variant="bar" />
              <div className={cn("hidden sm:flex flex-col", isRtl ? "items-start ml-2" : "items-end mr-2")}>
                <span className="text-sm font-black text-content leading-none">{currentStaff?.name || dbUser?.display_name || dbUser?.email || 'User'}</span>
                <span className="text-sm font-bold text-content-muted uppercase mt-1">
                  {effectiveRole === 'owner'
                    ? t('permissions.roles.owner.name')
                    : effectiveRole === 'cashier'
                      ? t('common.roles.cashier')
                      : effectiveRole === 'tailor'
                        ? tv('common.roles.tailor')
                        : effectiveRole === 'super_admin'
                          ? t('common.roles.super_admin')
                          : effectiveRole === 'support_tech'
                            ? t('common.roles.support_tech')
                            : (effectiveRole || t('common.roles.user'))}
                </span>
              </div>
              
              <div id="tour-user-menu-mobile" data-tour="user-menu-mobile">
                <UserPreferencesMenu
                  currentStaff={currentStaff}
                  role={effectiveRole || null}
                  onLock={() => {
                    if (onLock) onLock();
                  }}
                  onLogout={handleLogout}
                  layoutMode={layoutMode}
                  isCollapsed={true}
                  dropdownPosition="bottom"
                  align={isRtl ? 'left' : 'right'}
                  onToggleLayout={toggleLayoutMode}
                  className="shadow-sm"
                />
              </div>
            </div>
          </header>
        )}

        {/* Top Header for Grid Mode */}
        {layoutMode === 'grid' && (
          <header className="h-20 bg-surface border-b border-border flex items-center justify-between px-6 shrink-0">
            <div className="flex items-center gap-4">
              {tenantLogo ? (
                <>
                  <img src={tenantLogo} alt="Logo" className="h-10 md:h-12 lg:h-14 w-auto rounded-lg object-cover shadow-sm" />
                  <h1 className="text-lg font-bold text-content">{tenantName}</h1>
                </>
              ) : (
                <img src="/Logo.svg" alt="Seen Logo" className="h-6 md:h-7 lg:h-8 w-auto object-contain shrink-0 max-h-8" />
              )}
            </div>
            
            <div className="flex items-center gap-3">
              {location.pathname !== '/' && (
                <button
                  onClick={() => navigate('/')}
                  className="flex items-center gap-2 px-4 py-2 bg-surface-muted hover:bg-border text-content rounded-xl transition-all font-medium text-sm"
                >
                  <LayoutGrid size={18} />
                  {t('common.home')}
                </button>
              )}
              
              <div id="tour-user-menu-grid" data-tour="user-menu-grid">
                <UserPreferencesMenu
                  currentStaff={currentStaff}
                  role={effectiveRole || null}
                  onLock={() => {
                    if (onLock) onLock();
                  }}
                  onLogout={handleLogout}
                  layoutMode={layoutMode}
                  onToggleLayout={toggleLayoutMode}
                />
              </div>
            </div>
          </header>
        )}

        {/* Wraps the checklist bar + page content together so the fixed
            mobile header's height is compensated for exactly once, whether
            or not the checklist bar itself is currently shown. */}
        <div className={cn(
          "flex-1 flex flex-col overflow-x-hidden", isFitPage(location.pathname) && "min-h-0 overflow-y-hidden",
          layoutMode === 'sidebar' ? "mt-20 lg:mt-0" : "" // Add margin for fixed mobile header only in sidebar mode
        )}>
        {!orderFocus && !isActingAsSaaS && !impersonationTenantId && currentStaff?.has_seen_onboarding && (
          <SetupChecklistBar tenantId={tenantId} hasPermission={tourHasPermission} />
        )}
        {/* P5 (PLATFORM-02): warn before the subscription ends and during the grace days. */}
        {!orderFocus && !isActingAsSaaS && !impersonationTenantId && canViewBilling && (
          <SubscriptionExpiryBanner tenantId={tenantId} />
        )}

        <main
          ref={mainRef}
          tabIndex={-1}
          id="tour-dashboard-container"
          data-tour="dashboard-container"
          className={cn("flex-1 overflow-x-clip flex flex-col outline-none focus-visible:shadow-none p-4 main-640:px-8 main-640:pt-8 ", isFitPage(location.pathname) && 'min-h-0', isFormPage(location.pathname) ? 'pb-0' : isFitPage(location.pathname) ? 'pb-[calc(1rem+env(safe-area-inset-bottom))]' : cn('pb-[calc(5.5rem+env(safe-area-inset-bottom))]', location.pathname.startsWith('/sales') ? 'lg:pb-8' : 'lg:pb-24'), orderFocus && 'max-[899px]:pt-2 [@media(max-height:680px)]:main-640:pt-4')}
        >
          {layoutMode === 'grid' && location.pathname === '/' ? (
            <div className="max-w-7xl mx-auto space-y-12 py-8 flex-1">
              <div className="text-center space-y-2">
                <h2 className="text-3xl sm:text-4xl font-black text-content">
                  {t('dashboard.welcome_to', { name: tenantName })}
                </h2>
                <p className="text-content-muted font-medium text-base sm:text-lg">
                  {t('dashboard.select_system')}
                </p>
              </div>
              
              <div id="tour-grid-launcher" data-tour="grid-launcher" className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 lg:gap-6">
                {permissionsLoading ? (
                  [1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="bg-surface p-4 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-border animate-pulse flex flex-col items-center justify-center gap-3 sm:gap-4 lg:gap-5"
                    >
                      <div className="w-12 h-12 sm:w-16 sm:h-16 lg:w-20 lg:h-20 rounded-xl sm:rounded-2xl bg-content-muted/10 shrink-0" />
                      <div className="h-4 bg-content-muted/15 rounded-md w-20 sm:w-24 shrink-0" />
                    </div>
                  ))
                ) : (
                  navItems.filter(i => i.to !== '/').map(item => (
                    <button
                      key={item.to}
                      onClick={() => navigate(item.to)}
                      className="bg-surface p-4 sm:p-6 lg:p-8 rounded-2xl sm:rounded-3xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] hover:shadow-2xl hover:shadow-brand/10 hover:-translate-y-1 active:scale-95 active:translate-y-0 active:shadow-sm transition-all duration-300 flex flex-col items-center justify-center gap-3 sm:gap-4 lg:gap-5 group border border-border"
                    >
                      <div className="w-12 h-12 sm:w-16 sm:h-16 lg:w-20 lg:h-20 rounded-xl sm:rounded-2xl bg-brand/5 flex items-center justify-center text-brand transition-transform duration-300 group-hover:scale-110">
                        <Icon name={item.icon} className="w-6 h-6 sm:w-8 sm:h-8 lg:w-10 lg:h-10" strokeWidth={1.5} />
                      </div>
                      <span className="text-sm sm:text-base lg:text-xl font-bold text-content text-center">{item.label}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className={cn("flex-1", isFitPage(location.pathname) && "min-h-0 flex flex-col")}>
              <AssistantControlContext.Provider value={assistantControl}>{children}</AssistantControlContext.Provider>
            </div>
          )}


        </main>
        </div>
      </div>

      {/* عزل مقصود: عطل في المساعد الذكي يجب أن يُخفي الودجت فقط (أو يعرض
          زر إعادة تحميل صغير) بدل إسقاط الصفحة المحيطة بالكامل. الغلاف
          fixed هنا يضمن أن بطاقة الخطأ الصغيرة تظهر بنفس زاوية الودجت
          حتى لو SeenAIFab نفسه لم يُتح فرصة لعرض موضعه الداخلي fixed. */}
      {/* POS.tsx's mobile cart FAB sits at a hardcoded bottom-6 left-6 below
          lg -- kept in sync with SeenAIFab.tsx's own internal positioning
          (right-6 below lg regardless of direction, RTL-aware only at lg+)
          so the crash-fallback position here never lands on top of it. */}
      {/* Bottom left on every page, «المبيعات» too: it no longer moves beside the sidebar, over the page.
          While the cashier's cart is on screen it is hidden and «المساعد» sits at the end of the tab bar
          (seen-assistant-button-sales-side-task.md). Hidden too over a window and on the order and customer
          pages (seen-ui-responsive-alignment-audit-task.md, finding 01; seen-order-page-no-scroll-task.md). */}
      <div data-ai-fab className={aiFabClassName({ isRtl, assistantOpen, posCartOnScreen,
        coversPage: dialogOpen || isFormPage(location.pathname) || isFitPage(location.pathname) })}>
        <ErrorBoundary variant="inline" inlineLabel={t('errors.assistant_unavailable')}>
          <React.Suspense fallback={null}>
          <SeenAIFab
            mode={shell.assistant}
            open={assistantOpen}
            onOpenChange={setAssistantOpen}
            expanded={shell.expanded}
            onToggleExpanded={toggleExpanded}
            tenantId={tenantId}
            userName={currentStaff?.name || dbUser?.display_name || dbUser?.email || ''}
            userRole={effectiveRole ?? undefined}
            can={(permission) => hasPermission(permission as Parameters<typeof hasPermission>[0])}
            onAvailableChange={setAssistantAvailable}
          />
          </React.Suspense>
        </ErrorBoundary>
      </div>

      <React.Suspense fallback={null}>
      <OnboardingTour
        role={effectiveRole}
        tenantId={tenantId}
        staffId={currentStaff?.id}
        staffName={currentStaff?.name}
        tenantName={tenantName}
        tenantLogo={tenantLogo}
        hasPermission={tourHasPermission}
        navRoutes={tourNavRoutes}
        ready={!permissionsLoading && !isActingAsSaaS}
        hasSeenOnboardingDb={currentStaff?.has_seen_onboarding}
      />
      </React.Suspense>

      {tenantId && <React.Suspense fallback={null}><SupportConsentModal tenantId={tenantId} /></React.Suspense>}
      {tenantId && !isActingAsSaaS && <React.Suspense fallback={null}><LegalReacceptGate tenantId={tenantId} staffId={currentStaff?.id} /></React.Suspense>}

      {tenantId && !isActingAsSaaS && (
        <NewOrderAlert tenantId={tenantId} enabled={hasPermission('orders.view')} currentStaffId={currentStaff?.id} />
      )}
    </div>
    </>
  );
}
