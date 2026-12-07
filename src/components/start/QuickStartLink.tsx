/**
 * The way back to «الوصول السريع» from any page
 * (seen-quick-start-and-no-scroll-order-task.md, phase 1, item 6): a coloured
 * button above the sidebar's sections -- a button, not one of them -- an icon
 * alone when the sidebar is folded, and an icon in the phone's top bar. On
 * the screen itself it shows that this is where you are. Someone who has no
 * such screen (the tailor, the accountant) has no button.
 */
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Zap } from 'lucide-react';
import { cn } from '../../lib/utils';
import { START_PATH, useQuickTools } from './quickTools';

export function QuickStartLink({ variant, collapsed = false, onNavigate }: { variant: 'sidebar' | 'bar'; collapsed?: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { opensOnStart } = useQuickTools();
  if (!opensOnStart) return null;
  const label = t('start.title');
  const iconOnly = variant === 'bar' || collapsed;
  return (
    <div className={variant === 'sidebar' ? 'px-4 pt-4' : 'contents'}>
      <NavLink
        to={START_PATH}
        data-testid={`quick-start-link-${variant}`}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        onClick={onNavigate}
        className={({ isActive }) => cn(
          'flex min-h-12 items-center gap-2.5 rounded-2xl font-black transition motion-reduce:transition-none motion-safe:active:scale-[0.97]',
          iconOnly ? 'size-12 justify-center' : 'px-4',
          isActive ? 'bg-brand/10 text-brand' : 'bg-brand text-white shadow-md shadow-brand/30 motion-safe:hover:-translate-y-px',
        )}
      >
        <Zap size={20} aria-hidden="true" className="shrink-0" />
        {!iconOnly && <span className="min-w-0 break-words">{label}</span>}
      </NavLink>
      {/* The sections start under it: the button is not one of them. */}
      {variant === 'sidebar' && !collapsed && <p className="px-1 pt-4 text-sm font-bold text-content-muted">{t('start.sections')}</p>}
    </div>
  );
}

export default QuickStartLink;
