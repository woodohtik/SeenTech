import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UserCircle,
  Settings,
  Lock,
  LogOut,
  Globe,
  Sun,
  Moon,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Sparkles,
  Compass,
  ChevronDown,
  Bell,
  BellOff
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme, ThemeType } from '../contexts/ThemeContext';
import { Staff } from '../types';
import { cn } from '../lib/utils';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
// Loaded on use: it pulls in the Firebase SDK (seen-performance-first-open-login-task.md Phase 2).

import { isRtlLang, changeAppLanguage } from '../lib/direction'; import { HelpClipsPrefsItem } from './help/HelpClipsPrefsItem'; import FirstOrderGuideMenuItem from './guide/FirstOrderGuideMenuItem';

const STAFF_NOTIFY_STORAGE_KEY = 'seen_staff_new_order_push';

interface UserPreferencesMenuProps {
  currentStaff?: Staff | null;
  role?: string | null;
  tenantLogo?: string | null;
  onLock?: () => void;
  onLogout?: () => void;
  layoutMode?: 'sidebar' | 'grid';
  onToggleLayout?: () => void;
  className?: string;
  isCollapsed?: boolean;
  dropdownPosition?: 'top' | 'bottom';
  align?: 'left' | 'right';
}

export default function UserPreferencesMenu({
  currentStaff = null,
  role = null,
  tenantLogo = null,
  onLock = () => {},
  onLogout = () => {},
  layoutMode = 'sidebar',
  onToggleLayout,
  className,
  isCollapsed = false,
  dropdownPosition = 'bottom',
  align
}: UserPreferencesMenuProps) {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const { dbUser } = useAuth();
  const { success: toastSuccess, error: toastError, warning: toastWarning } = useToast();
  const [newOrderPushEnabled, setNewOrderPushEnabled] = useState(() => {
    try { return localStorage.getItem(STAFF_NOTIFY_STORAGE_KEY) === 'granted'; } catch { return false; }
  });
  const [newOrderPushLoading, setNewOrderPushLoading] = useState(false);

  const effectiveRole = currentStaff?.role || role || dbUser?.role;
  const effectiveName = currentStaff?.name || dbUser?.display_name || dbUser?.email || t('common.system_user');

  const isRtl = isRtlLang(i18n.language);

  const handleToggleNewOrderPush = async () => {
    if (newOrderPushEnabled) {
      // No server-side unsubscribe endpoint yet -- just stop showing as
      // enabled locally. The FCM token stays registered server-side
      // (harmless: worst case an extra push to a device that stopped
      // caring, no data exposure), a fuller "revoke" is a later polish.
      setNewOrderPushEnabled(false);
      try { localStorage.removeItem(STAFF_NOTIFY_STORAGE_KEY); } catch { /* non-fatal */ }
      return;
    }

    setNewOrderPushLoading(true);
    const { subscribeStaffToNewOrderNotifications } = await import('../lib/pushNotificationsStaff');
    const result = await subscribeStaffToNewOrderNotifications();
    setNewOrderPushLoading(false);

    if (result === 'granted') {
      setNewOrderPushEnabled(true);
      try { localStorage.setItem(STAFF_NOTIFY_STORAGE_KEY, 'granted'); } catch { /* non-fatal */ }
      toastSuccess(t('common.new_order_push_enabled_toast'));
    } else if (result === 'denied') {
      toastWarning(t('common.new_order_push_denied_toast'));
    } else {
      toastError(t('common.new_order_push_error_toast'));
    }
  };

  // Determine dynamic alignment to prevent clipping when direction is LTR
  let alignmentClass = '';
  if (align) {
    alignmentClass = align === 'left' ? 'left-0' : 'right-0';
  } else if (layoutMode === 'sidebar') {
    alignmentClass = isRtl ? 'right-0' : 'left-0';
  } else {
    alignmentClass = isRtl ? 'left-0' : 'right-0';
  }

  const menuRef = useRef<HTMLDivElement>(null);

  // Click outside to close menu
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLanguageToggle = () => {
    const langs = ['ar', 'en', 'ur'];
    const currentIndex = langs.indexOf(i18n.language || 'ar');
    const nextIndex = (currentIndex + 1) % langs.length;
    const nextLang = langs[nextIndex];
    changeAppLanguage(nextLang);
  };

  const handleThemeToggle = () => {
    const themes: ThemeType[] = ['light', 'dark'];
    const currentIndex = themes.indexOf(theme);
    const nextIndex = (currentIndex + 1) % themes.length;
    setTheme(themes[nextIndex]);
  };

  const getThemeLabel = (themeVal: string) => {
    switch (themeVal) {
      case 'light': return t('common.theme_light');
      case 'dark': return t('common.theme_dark');
      default: return themeVal;
    }
  };

  return (
    <div className={cn("relative select-none", className)} ref={menuRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isCollapsed ? t('common.account_menu') : undefined}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={cn(
          "w-full rounded-2xl flex items-center gap-3 transition-all active:scale-98 bg-brand/5 border border-brand/10 hover:bg-brand/10 text-content cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand",
          isCollapsed ? "justify-center p-2" : "p-3"
        )}
      >
        <div className="w-10 h-10 rounded-xl bg-surface shadow-sm flex items-center justify-center text-brand shrink-0 border border-brand/10 overflow-hidden">
          {tenantLogo ? (
            <img src={tenantLogo} alt="Logo" className="w-full h-full object-cover" />
          ) : (
            <UserCircle size={24} />
          )}
        </div>
        
        {!isCollapsed && (
          <>
            <div className={cn("flex flex-col flex-1 truncate", isRtl ? "text-right" : "text-left")}>
              <span className="text-sm font-black text-content truncate">
                {effectiveName}
              </span>
              <span className="text-sm font-bold text-brand uppercase mt-0.5">
                {effectiveRole === 'owner' 
                  ? t('permissions.roles.owner.name') 
                  : effectiveRole === 'cashier' 
                    ? t('common.roles.cashier') 
                    : effectiveRole === 'tailor'
                      ? t('common.roles.tailor')
                      : effectiveRole === 'super_admin'
                        ? t('common.roles.super_admin')
                        : effectiveRole === 'support_tech'
                          ? t('common.roles.support_tech')
                          : effectiveRole === 'billing_admin'
                            ? t('common.roles.billing_admin')
                            : effectiveRole === 'sales'
                              ? t('common.sales')
                              : (effectiveRole || t('common.roles.user'))}
              </span>
            </div>
            <ChevronDown size={16} className={cn("text-content-muted transition-transform duration-300", isOpen && "rotate-180")} />
          </>
        )}
      </button>

      {/* Floating Menu Popover */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 15, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={cn(
              "absolute z-[150] w-72 bg-surface border border-border rounded-3xl shadow-2xl p-4 flex flex-col gap-1.5",
              (dropdownPosition === 'bottom' || (dropdownPosition === undefined && layoutMode === 'grid'))
                ? "top-full mt-2" 
                : "bottom-full mb-3",
              alignmentClass
            )}
          >
            {/* Context Header */}
            <div className="px-3 py-2 border-b border-border mb-1.5">
              <p className="text-sm font-black text-content-muted uppercase">{t('common.user_preferences')}</p>
            </div>

            {/* Menu Items */}
            
            {/* 1. Navigation Style Toggle (Grid vs Sidebar) */}
            {onToggleLayout && (
              <button
                onClick={() => {
                  onToggleLayout();
                  setIsOpen(false);
                }}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-muted text-content-muted hover:text-content text-sm transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand w-full",
                  isRtl ? "text-right" : "text-left"
                )}
              >
                <LayoutGrid size={18} className="text-brand" />
                <div className={cn("flex-1 flex flex-col", isRtl ? "text-right" : "text-left")}>
                  <span className="font-bold">{t('common.navigation_style')}</span>
                  <span className="text-sm text-content-muted">
                    {layoutMode === 'grid' ? t('common.layout_grid') : t('common.layout_sidebar')}
                  </span>
                </div>
              </button>
            )}

            {/* 3. Language Switcher - Direct Picker */}
            <div className="flex flex-col gap-1 p-2 bg-surface-muted/60 rounded-2xl border border-border/80">
              <div className="flex items-center gap-2 px-2 pb-1 text-sm font-black text-content-muted">
                <Globe size={14} className="text-brand" />
                <span>{t('common.language')}</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { code: 'ar', label: 'العربية', flag: '🇸🇦' },
                  { code: 'en', label: 'English', flag: '🇺🇸' },
                  { code: 'ur', label: 'اردو', flag: '🇵🇰' }
                ].map((lang) => {
                  const isActive = (i18n.language || 'ar').startsWith(lang.code);
                  return (
                    <button
                      key={lang.code}
                      onClick={() => {
                        changeAppLanguage(lang.code);
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center p-1.5 rounded-xl text-sm font-black transition-all cursor-pointer border",
                        isActive 
                          ? "bg-brand text-white border-brand shadow-sm" 
                          : "bg-surface hover:bg-brand/5 text-content-muted hover:text-content border-border/60 hover:border-brand/40"
                      )}
                    >
                      <span className="text-base mb-0.5" role="img" aria-label={lang.label}>{lang.flag}</span>
                      <span>{lang.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Theme Mode */}
            <button
              onClick={handleThemeToggle}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-muted text-content-muted hover:text-content text-sm transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand w-full",
                isRtl ? "text-right" : "text-left"
              )}
            >
              {theme === 'dark' ? (
                <Moon size={18} className="text-brand" />
              ) : (
                <Sun size={18} className="text-brand" />
              )}
              <div className={cn("flex-1 flex flex-col", isRtl ? "text-right" : "text-left")}>
                <span className="font-bold">{t('common.theme_mode')}</span>
                <span className="text-sm text-content-muted">
                  {getThemeLabel(theme)}
                </span>
              </div>
            </button>

            {/* 4.2 New-order push notifications (Phase 3, seen-companion-app-task_1.md) --
                explicit opt-in, never enabled silently. Tenant staff only --
                POST /api/staff/push-subscribe resolves the subscriber via
                a `staff` table row, which SaaS admins (saas_users, no
                currentStaff here -- see SaaSLayout.tsx) don't have; the
                button would 404 every time for that audience. */}
            {currentStaff && (
              <button
                onClick={handleToggleNewOrderPush}
                disabled={newOrderPushLoading}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-surface-muted text-content-muted hover:text-content text-sm transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand w-full disabled:opacity-60",
                  isRtl ? "text-right" : "text-left"
                )}
              >
                {newOrderPushEnabled ? (
                  <Bell size={18} className="text-success" />
                ) : (
                  <BellOff size={18} className="text-brand" />
                )}
                <div className={cn("flex-1 flex flex-col", isRtl ? "text-right" : "text-left")}>
                  <span className="font-bold">{t('common.new_order_push_label')}</span>
                  <span className="text-sm text-content-muted">
                    {newOrderPushLoading
                      ? t('common.new_order_push_loading')
                      : newOrderPushEnabled
                        ? t('common.new_order_push_on')
                        : t('common.new_order_push_off')}
                  </span>
                </div>
              </button>
            )}

            {/* 4.5 Restart Onboarding Tour */}
            <button
              onClick={() => {
                setIsOpen(false);
                window.dispatchEvent(new CustomEvent('start_onboarding_tour'));
              }}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-brand/5 text-content hover:text-brand text-sm transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand w-full",
                isRtl ? "text-right" : "text-left"
              )}
            >
              <Compass size={18} className="text-brand" />
              <div className={cn("flex-1 flex flex-col", isRtl ? "text-right" : "text-left")}>
                <span className="font-bold">{t('settings_page.appearance.restart_tour')}</span>
                <span className="text-sm text-content-muted">{t('settings_page.appearance.restart_tour_desc')}</span>
              </div>
            </button>
            <FirstOrderGuideMenuItem variant="menu" onDone={() => setIsOpen(false)} />
            <HelpClipsPrefsItem />

            <div className="h-px bg-border my-1" />

            {/* 5. Lock Screen */}
            {currentStaff?.pin && (
              <button
                onClick={() => {
                  setIsOpen(false);
                  onLock();
                }}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-brand/5 text-brand hover:text-brand/80 text-sm font-bold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand w-full",
                  isRtl ? "text-right" : "text-left"
                )}
              >
                <Lock size={18} />
                <div className={cn("flex-1 flex flex-col", isRtl ? "text-right" : "text-left")}>
                  <span>{t('common.lock_screen')}</span>
                  <span className="text-sm font-bold opacity-80 uppercase">{t('common.lock_desc', 'SCREEN LOCK')}</span>
                </div>
              </button>
            )}

            {/* 6. Log Out */}
            <button
              onClick={() => {
                setIsOpen(false);
                onLogout();
              }}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-danger/5 text-danger hover:text-danger text-sm font-bold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand w-full",
                isRtl ? "text-right" : "text-left"
              )}
            >
              <LogOut size={18} />
              <div className={cn("flex-1 flex flex-col", isRtl ? "text-right" : "text-left")}>
                <span>{t('common.logout_account')}</span>
                <span className="text-sm font-bold opacity-80 uppercase">{t('common.logout_desc', 'LOG OUT')}</span>
              </div>
            </button>

          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

