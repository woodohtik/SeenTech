import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Play, Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { isFormPage } from '../../lib/formPages';
import { SalemAvatar } from '../assistant/chat/SalemAvatar';
import { useNudgeBadge } from '../assistant/nudges/nudgeStore';
import { NudgeCount, NudgePreview } from '../assistant/nudges/NudgeMarks';
import { useHelpClipHost } from '../help/helpClipContext';
import { useMobileSearchSlot } from './useMobileSearch';

interface MobileTopBarProps {
  /** The page's name: the sidebar's, or the page's own (lib/pageTitle). */
  title: string;
  /** Opens the assistant as a sheet; absent where it is off for the shop. */
  onAssistant?: () => void;
  /** Over the impersonation notice, when there is one. */
  top?: number;
}

const ICON_BUTTON = 'grid h-11 w-11 shrink-0 place-items-center rounded-xl text-content active:bg-brand/10';

/**
 * seen-mobile-first-task.md, phase 1, rule 2 (docs/responsive/specs/mobile-shell.md): the phone's top bar,
 * under 1024px. 52px under the safe area: the page's name -- or, on a task page, a way back and the task's
 * name -- and the page's search (useMobileSearch), its explainer, and the assistant. The shop's name and
 * status are in «المزيد».
 */
export function MobileTopBar({ title, onAssistant, top = 0 }: MobileTopBarProps) {
  const { t } = useTranslation();
  const badge = useNudgeBadge();
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const search = useMobileSearchSlot();
  const help = useHelpClipHost();
  const clip = help?.pageClip;
  const [searching, setSearching] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const task = isFormPage(pathname);

  // A page left, or one without a search: the box closes.
  useEffect(() => { if (!search) setSearching(false); }, [search]);
  useEffect(() => { if (searching) box.current?.focus(); }, [searching]);
  const open = searching && !!search;

  const back = () => {
    // Opened straight on the task (a link, a reload): its section.
    if (key === 'default') navigate(`/${pathname.split('/')[1]}`);
    else navigate(-1);
  };
  const close = () => { search?.onChange(''); setSearching(false); };

  return (
    <header
      data-mobile-topbar
      className="sticky z-40 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden"
      style={{ top }}
    >
      <div data-topbar-row className="flex h-[3.25rem] items-center gap-1 px-1.5">
        {task && (
          <button type="button" onClick={back} aria-label={t('common.back')} className={ICON_BUTTON}>
            <ArrowRight size={22} className="ltr:rotate-180" aria-hidden />
          </button>
        )}
        {open ? (
          <input
            ref={box}
            type="search"
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.placeholder}
            aria-label={search.placeholder}
            inputMode="search"
            enterKeyHint="search"
            onKeyDown={(e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter') e.currentTarget.blur(); }}
            className="ms-1.5 h-10 min-w-0 flex-1 rounded-xl border-[1.5px] border-brand bg-surface px-3 text-base text-content outline-none"
          />
        ) : (
          <p className={cn('m-0 min-w-0 flex-1 truncate text-lg font-black text-content', !task && 'ps-2.5')}>{title}</p>
        )}
        {search && (open
          ? <button type="button" onClick={close} aria-label={t('mobile.search_close')} className={ICON_BUTTON}><X size={20} aria-hidden /></button>
          : <button type="button" onClick={() => setSearching(true)} aria-label={t('mobile.search')} className={ICON_BUTTON}><Search size={20} aria-hidden /></button>)}
        {clip && !open && (
          <button type="button" onClick={(e) => help.openNow(clip, e.currentTarget, 'sheet')} aria-label={t('help.clips.watch')} className={cn(ICON_BUTTON, 'text-brand')}>
            <Play size={18} className="fill-current" aria-hidden />
          </button>
        )}
        {onAssistant && !open && (
          <button type="button" onClick={onAssistant} aria-label={t('ai.launcher')} aria-haspopup="dialog" className={cn(ICON_BUTTON, 'relative text-brand')}>
            <SalemAvatar size={38} />
            <NudgeCount count={badge.count} className="top-0 end-0" />
          </button>
        )}
        {/* Salem's message for 7 seconds, under his face (seen-salem-employee-task.md, phase 4). */}
        {onAssistant && !open && <NudgePreview text={badge.preview} onOpen={badge.openFromPreview} className="absolute top-full end-2 mt-2" />}
      </div>
    </header>
  );
}
