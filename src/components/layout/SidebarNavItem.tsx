import React, { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Play } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Icon } from '../ui/Icon';
import type { NavItemConfig } from '../../config/navigation';
import { navClip } from '../help/helpClips';
import { useHelpClip } from '../help/useHelpClip';

/**
 * A section of the sidebar (moved out of Layout.tsx as it was, seen-help-clips-task.md, phase 1) and its help
 * clip: hover on it opens the section's clip; once the clip has been watched (or turned off) a small ▶ beside
 * it opens it instead. The tour's ids and what lights a section stay in Layout, which decides them.
 */
interface Props {
  item: NavItemConfig & { label: string };
  tourId?: string;
  /** Lit on another path too (the home on «/», the orders on «/my-work»). */
  alsoActive: boolean;
  /** The sidebar is folded (icons only). */
  folded: boolean;
  /** Folded on a computer: its name comes as a tooltip. */
  collapsed: boolean;
  isRtl: boolean;
  /** «الإعدادات» opens its sections under it. */
  chevron: boolean;
  /** Was the phone drawer's close; the drawer is gone (seen-mobile-first-task.md). */
  onNavigate?: () => void;
}

export function SidebarNavItem({ item, tourId, alsoActive, folded, collapsed, isRtl, chevron, onNavigate }: Props) {
  const { t } = useTranslation();
  const help = useHelpClip(navClip(item.id));
  const link = useRef<HTMLAnchorElement>(null);
  const showBadge = help.badge && !folded;
  return (
    <div className="relative">
      <NavLink
        ref={link}
        to={item.to}
        id={tourId}
        data-tour={tourId ? tourId.replace('tour-', '') : undefined}
        aria-label={folded ? item.label : undefined}
        // On /settings its sections open under it (SettingsSidebarSections); this undoes the 26 November «its own tabs only».
        onClick={onNavigate}
        {...help.props}
        className={({ isActive }) => cn(
          "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group relative",
          (isActive || alsoActive)
            ? "bg-brand/10 text-brand font-medium"
            : "text-content-muted hover:bg-surface-muted hover:text-content",
          collapsed && "lg:justify-center lg:px-0",
          showBadge && "pe-10"
        )}
      >
        {({ isActive }) => (
          <>
            <Icon name={item.icon} className={cn("shrink-0", !isActive && "group-hover:scale-110 transition-transform")} />
            {!folded && <span data-nav-label className={cn("flex-grow min-w-0 line-clamp-2 break-words leading-snug", isRtl ? "text-right" : "text-left")}>{item.label}</span>}
            {chevron && !folded && <ChevronDown size={16} aria-hidden="true" className="shrink-0" />}
            {/* Tooltip for collapsed state */}
            {collapsed && (
              <div aria-hidden="true" className="hidden lg:block absolute start-full ms-2 px-2 py-1 bg-brand text-white text-sm rounded-[6px] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50 shadow-lg">
                {item.label}
              </div>
            )}
          </>
        )}
      </NavLink>
      {showBadge && (
        <button
          type="button"
          aria-label={`${t('help.clips.watch')}: ${item.label}`}
          onClick={() => help.open(link.current)}
          className="absolute end-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-brand/10 text-brand hover:bg-brand hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Play size={12} aria-hidden="true" className="fill-current" />
        </button>
      )}
    </div>
  );
}
