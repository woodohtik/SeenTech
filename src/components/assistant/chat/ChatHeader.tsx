import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, History, Maximize2, Minimize2, SquarePen, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { SalemAvatar } from './SalemAvatar';

export interface ChatHeaderProps {
  /** A phone: an arrow back in place of ×, and no wide size. */
  phone: boolean;
  typing: boolean;
  onClose: () => void;
  onOpenProfile: () => void;
  profileButtonRef: React.RefObject<HTMLButtonElement | null>;
  historyOpen: boolean;
  onToggleHistory: () => void;
  onNewConversation: () => void;
  newDisabled: boolean;
  /** Offered from 1024px only. */
  canExpand: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
}

function HeadButton({ label, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'shrink-0 w-10 h-10 inline-flex items-center justify-center !rounded-full text-white hover:bg-white/10',
        'focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50 disabled:pointer-events-none',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Salem's header (item 2): 56px in Seen's dark blue. Salem's picture (40px), his name and
 * «متصل» or «يكتب…» are one button that opens his profile; then the past conversations, a
 * new one, the wide size on a computer, and × -- or, on a phone, an arrow back first.
 */
export function ChatHeader(props: ChatHeaderProps) {
  const {
    phone, typing, onClose, onOpenProfile, profileButtonRef, historyOpen, onToggleHistory, onNewConversation, newDisabled,
    canExpand, expanded, onToggleExpanded,
  } = props;
  const { t } = useTranslation();
  return (
    <header className="shrink-0 h-14 flex items-center gap-1 ps-2 pe-1 bg-[var(--sc-head)] text-white">
      {phone && (
        <HeadButton label={t('ai.back')} onClick={onClose}>
          <ArrowRight size={22} className="ltr:-scale-x-100" aria-hidden="true" />
        </HeadButton>
      )}
      <button
        ref={profileButtonRef}
        type="button"
        onClick={onOpenProfile}
        aria-label={t('ai.profile_open')}
        className="flex-1 min-w-0 h-12 flex items-center gap-[10px] !rounded-[10px] px-1 text-start hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
      >
        <SalemAvatar size={40} ring />
        <span className="min-w-0 flex flex-col">
          <span className="text-[17px] leading-[22px] font-semibold truncate">{t('ai.name')}</span>
          <span className="text-sm leading-[17px] text-white/85 truncate">
            {typing ? t('ai.thinking') : t('ai.status_idle')}
          </span>
        </span>
      </button>
      <HeadButton
        label={t('ai.history')}
        aria-pressed={historyOpen}
        onClick={onToggleHistory}
        className={cn(historyOpen && 'bg-white/15')}
      >
        <History size={21} aria-hidden="true" />
      </HeadButton>
      <HeadButton label={t('ai.new_conversation')} onClick={onNewConversation} disabled={newDisabled}>
        <SquarePen size={20} aria-hidden="true" />
      </HeadButton>
      {!phone && canExpand && (
        <HeadButton label={t(expanded ? 'ai.collapse' : 'ai.expand')} aria-pressed={expanded} onClick={onToggleExpanded}>
          {expanded ? <Minimize2 size={20} aria-hidden="true" /> : <Maximize2 size={20} aria-hidden="true" />}
        </HeadButton>
      )}
      {!phone && (
        <HeadButton label={t('ai.close')} onClick={onClose}>
          <X size={22} aria-hidden="true" />
        </HeadButton>
      )}
    </header>
  );
}
