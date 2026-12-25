import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, EllipsisVertical, History, Info, Maximize2, Minimize2, Search, SquarePen, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { SalemAvatar } from './SalemAvatar';
import { ChatMenu } from './BubbleMenu';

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
  /** Round 2, item 6: the header becomes the search box. */
  onSearch: () => void;
  /** Offered from 1024px only. */
  canExpand: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
}

function HeadButton({ label, className, children, ref, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={ref}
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
 * «متصل» or «يكتب…» are one button that opens his profile; then the past conversations, ⋮
 * (round 2, item 7: search, a new conversation, about Salem), the wide size on a computer, and
 * × -- or, on a phone, an arrow back first.
 */
export function ChatHeader(props: ChatHeaderProps) {
  const {
    phone, typing, onClose, onOpenProfile, profileButtonRef, historyOpen, onToggleHistory, onNewConversation, newDisabled,
    canExpand, expanded, onToggleExpanded, onSearch,
  } = props;
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const icon = 'text-[var(--sc-muted)]';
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
      <span className="relative shrink-0">
        <HeadButton ref={moreRef} label={t('ai.more_menu')} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
          <EllipsisVertical size={21} aria-hidden="true" />
        </HeadButton>
        {menuOpen && (
          <ChatMenu
            label={t('ai.more_menu')}
            onClose={() => setMenuOpen(false)}
            returnFocus={moreRef}
            className="top-full mt-1 end-0 w-56"
            items={[
              { key: 'search', label: t('ai.search_chat'), icon: <Search size={18} aria-hidden="true" className={icon} />, onSelect: onSearch },
              { key: 'new', label: t('ai.new_conversation'), icon: <SquarePen size={18} aria-hidden="true" className={icon} />, onSelect: onNewConversation, disabled: newDisabled },
              { key: 'about', label: t('ai.profile_open'), icon: <Info size={18} aria-hidden="true" className={icon} />, onSelect: onOpenProfile },
            ]}
          />
        )}
      </span>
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
