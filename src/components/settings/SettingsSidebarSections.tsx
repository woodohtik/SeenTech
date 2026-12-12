import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { groupSettingsSections, useSettingsSections } from './settingsSections';

/**
 * The settings' sections in the sidebar, under «الإعدادات», while /settings is open
 * (seen-quickstart-settings-invoice-numbers-task.md, phase 2; this undoes the
 * 26 November decision that settings had its own tabs only). The same sections
 * as the page (useSettingsSections), in three groups; the open one is marked and
 * kept in view inside the sidebar's own scroll.
 */
export function SettingsSidebarSections({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation();
  const { sections } = useSettingsSections();
  const [params] = useSearchParams();
  const open = params.get('tab') || 'profile';
  const openRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => { openRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [open]);

  return (
    <div data-settings-sections="" className="pb-1">
      {groupSettingsSections(t, sections).map(({ group, label, sections: inGroup }) => (
        <div key={group} role="group" aria-labelledby={`settings-group-${group}`}>
          <h3 id={`settings-group-${group}`} className="px-4 pt-2.5 pb-1 text-[11px] font-bold text-content-muted/80">{label}</h3>
          {inGroup.map((s) => {
            const isOpen = s.id === open;
            return (
              <Link key={s.id} ref={isOpen ? openRef : undefined} to={`/settings?tab=${s.id}`} aria-current={isOpen ? 'page' : undefined} onClick={onNavigate}
                className={cn(
                  'ms-6 block border-s-2 px-3 py-2 text-[13px] leading-snug rounded-e-lg transition-colors',
                  isOpen ? 'border-brand bg-brand/5 font-bold text-brand' : 'border-border text-content-muted hover:bg-surface-muted hover:text-content',
                )}>
                {s.label}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );
}
