import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass, Globe, Lock, LogOut, Moon, Play, Sun, UserRound } from 'lucide-react';
import { cn } from '../../lib/utils';
import { changeAppLanguage } from '../../lib/direction';
import { readTenantRow } from '../../lib/tenantRow';
import { useShowcaseShop } from '../../lib/showcaseShop';
import { useTheme } from '../../contexts/ThemeContext';
import { Icon } from '../ui/Icon';
import { useHelpClipHost } from '../help/helpClipContext';
import { planDaysLeft } from '../planDaysLeft';
import { showHeaderTrialBadge } from '../headerTrialBadge';
import type { MobileNavItem } from '../../config/navigation';
import { Sheet, SheetItem, SheetRule } from './Sheet';
import FirstOrderGuideMenuItem from '../guide/FirstOrderGuideMenuItem';

interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  tenantId?: string | null;
  shopName: string;
  /** The sections not in the bottom bar (config/navigation mobileTabsFor), with their names for this shop. */
  sections: Array<MobileNavItem & { label: string }>;
  /** «حسابي»: the person's name and role; their page when they may see the settings. */
  person: { name: string; role: string; to?: string };
  onLock?: () => void;
  onLogout: () => void;
}

const LANGS = [{ code: 'ar', label: 'العربية' }, { code: 'en', label: 'English' }, { code: 'ur', label: 'اردو' }];

/**
 * seen-mobile-first-task.md, phase 1: «المزيد» -- what the phone's top bar and drawer held. The shop's name,
 * its status and its days left; the other sections as tiles, one press each; then the page's explainer,
 * the language, the theme, the tour, the person's account, and signing out.
 */
export function MoreSheet({ open, onClose, tenantId, shopName, sections, person, onLock, onLogout }: MoreSheetProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const help = useHelpClipHost();
  const clip = help?.pageClip;
  const [plan, setPlan] = useState<{ days: number | null; isTrial: boolean }>({ days: null, isTrial: true });

  useEffect(() => {
    if (!open || !tenantId || tenantId === 'saas_management') return;
    let live = true;
    readTenantRow(tenantId).then(({ data }) => { if (live && data) setPlan(planDaysLeft(data, new Date())); });
    return () => { live = false; };
  }, [open, tenantId]);

  const go = (to: string) => { onClose(); navigate(to); };
  const showcase = useShowcaseShop(); // «محل عرض» (seen-showcase-shop-task.md): no days left
  const badge = !showcase && plan.days !== null && showHeaderTrialBadge(plan.days, plan.isTrial)
    ? (plan.isTrial ? t('subscription.trial_days_left', { days: plan.days }) : t('subscription.subscription_days_left', { days: plan.days }))
    : null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={<span data-shop-name>{shopName}</span>}
      head={(
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-[0.8125rem] font-extrabold text-success">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success" />{t('saas.status_active')}
          </span>
          {badge && <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[0.8125rem] font-extrabold text-content-muted">{badge}</span>}
        </div>
      )}
    >
      {sections.length > 0 && (
        <nav aria-label={t('mobile.sections')} className="grid grid-cols-3 gap-2 pb-1">
          {sections.map((item) => (
            <Link
              key={item.id}
              to={item.to}
              onClick={onClose}
              className="flex h-[5.375rem] flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-muted px-1 text-center text-[0.8125rem] font-extrabold leading-tight text-content active:bg-brand/10"
            >
              <Icon name={item.icon} size={22} className="text-brand" />
              <span className="line-clamp-2">{item.label}</span>
            </Link>
          ))}
        </nav>
      )}
      <SheetRule />
      {clip && <SheetItem icon={<Play size={18} className="fill-current" />} onClick={() => { onClose(); help.openNow(clip, null, 'sheet'); }}>{t('help.clips.watch')}</SheetItem>}
      <div className="flex min-h-[3.25rem] items-center gap-3 px-1.5">
        <span aria-hidden className="grid h-[2.375rem] w-[2.375rem] shrink-0 place-items-center rounded-[0.6875rem] bg-brand/10 text-brand"><Globe size={18} /></span>
        <span id="more-lang" className="text-[0.9375rem] font-extrabold text-content">{t('mobile.language')}</span>
        <div role="group" aria-labelledby="more-lang" className="ms-auto flex gap-1">
          {LANGS.map((lang) => {
            const on = (i18n.language || 'ar').startsWith(lang.code);
            return (
              <button key={lang.code} type="button" aria-pressed={on} onClick={() => changeAppLanguage(lang.code)}
                className={cn('h-11 rounded-xl border px-2.5 text-sm font-extrabold', on ? 'border-brand bg-brand text-white' : 'border-border bg-surface text-content-muted')}>
                {lang.label}
              </button>
            );
          })}
        </div>
      </div>
      <SheetItem icon={theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {t(theme === 'dark' ? 'common.theme_light' : 'common.theme_dark')}
      </SheetItem>
      <SheetItem icon={<Compass size={18} />} onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('start_onboarding_tour')); }}>
        {t('settings_page.appearance.restart_tour')}
      </SheetItem>
      <FirstOrderGuideMenuItem variant="sheet" onDone={onClose} />
      <SheetItem icon={<UserRound size={18} />} onClick={person.to ? () => go(person.to as string) : undefined}>
        <span className="block">{t('mobile.account')}</span>
        <span className="block text-sm font-bold text-content-muted">{person.name} · {person.role}</span>
      </SheetItem>
      {onLock && <SheetItem icon={<Lock size={18} />} onClick={() => { onClose(); onLock(); }}>{t('common.lock_screen')}</SheetItem>}
      <SheetRule />
      <SheetItem danger icon={<LogOut size={18} />} onClick={() => { onClose(); onLogout(); }}>{t('common.logout_account')}</SheetItem>
    </Sheet>
  );
}
