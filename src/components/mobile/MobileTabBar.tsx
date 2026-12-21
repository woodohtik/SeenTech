import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal, Plus } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { cn } from '../../lib/utils';
import { isFormPage } from '../../lib/formPages';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';
import type { MobileNavItem } from '../../config/navigation';

interface MobileTabBarProps {
  /** The role's sections, three at most (config/navigation mobileTabsFor). */
  tabs: MobileNavItem[];
  /** «+»: shown when there is something to create. */
  onCreate?: () => void;
  onMore: () => void;
  moreOpen?: boolean;
}

/** The section is open: its page or one inside it. */
export const isTabActive = (to: string, pathname: string) =>
  pathname === to || pathname.startsWith(`${to}/`) || (to === '/dashboard' && pathname === '/');

/**
 * seen-mobile-first-task.md, phase 1, rule 1: the phone's bottom bar, under 1024px. Each section is one
 * press away, «+» in the middle under the thumb, «المزيد» for the rest. Not on the task pages (rule 5:
 * they keep their own save bar there) and not while the keyboard is up.
 */
export function MobileTabBar({ tabs, onCreate, onMore, moreOpen }: MobileTabBarProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const keyboard = useKeyboardOpen();
  if (isFormPage(pathname) || keyboard) return null;

  const tab = (item: MobileNavItem) => {
    const active = isTabActive(item.to, pathname);
    return (
      <Link
        key={item.id}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        className={cn('flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[0.75rem] font-extrabold leading-tight', active ? 'text-brand' : 'text-content-muted')}
      >
        <span className={cn('grid h-7 w-11 place-items-center rounded-full transition-colors motion-reduce:transition-none', active && 'bg-brand/10')}>
          <Icon name={item.icon} size={20} strokeWidth={active ? 2.25 : 1.9} />
        </span>
        <span className="max-w-full truncate px-1">{t(item.labelKey)}</span>
      </Link>
    );
  };
  const half = onCreate ? Math.min(2, tabs.length) : tabs.length;

  return (
    <nav
      id="tour-mobile-tabbar"
      aria-label={t('mobile.tabs')}
      data-mobile-tabbar
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div data-tabbar-row className="mx-auto flex h-16 max-w-xl items-stretch px-1">
        {tabs.slice(0, half).map(tab)}
        {onCreate && (
          <div className="flex w-[4.5rem] shrink-0 items-center justify-center">
            <button
              type="button"
              aria-label={t('mobile.create')}
              onClick={onCreate}
              className="-mt-5 grid h-14 w-14 place-items-center rounded-[1.125rem] bg-brand text-white shadow-lg shadow-brand/30 transition-transform active:scale-95 motion-reduce:transition-none"
            >
              <Plus size={28} strokeWidth={2.5} aria-hidden />
            </button>
          </div>
        )}
        {tabs.slice(half).map(tab)}
        <button
          id="tour-mobile-more"
          type="button"
          aria-label={t('mobile.more')}
          aria-expanded={moreOpen ?? false}
          onClick={onMore}
          className={cn('flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[0.75rem] font-extrabold leading-tight', moreOpen ? 'text-brand' : 'text-content-muted')}
        >
          <span className={cn('grid h-7 w-11 place-items-center rounded-full', moreOpen && 'bg-brand/10')}><MoreHorizontal size={20} aria-hidden /></span>
          <span aria-hidden>{t('mobile.more')}</span>
        </button>
      </div>
    </nav>
  );
}
