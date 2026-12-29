/**
 * The chat's menus (seen-salem-chat-round2-task.md, items 4 and 7). A real menu: the first item takes
 * focus, the arrow keys go round, Escape closes it and focus goes back to where it came from (and the
 * panel behind does not close); a press outside closes it.
 *  - BubbleMenu: «رد» and «نسخ», nothing else, on the bubble's own side, below it -- or above when the
 *    bubble is near the bottom of the chat.
 *  - the header's ⋮ uses ChatMenu with its own items.
 */
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Reply } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface ChatMenuItem { key: string; label: string; icon: React.ReactNode; onSelect: () => void; disabled?: boolean }

export function ChatMenu({ label, items, onClose, returnFocus, className }: {
  label: string; items: ChatMenuItem[]; onClose: () => void; returnFocus?: React.RefObject<HTMLElement | null>; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const buttons = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);
  const close = (back = true) => { onClose(); if (back) returnFocus?.current?.focus(); };

  useEffect(() => { buttons()[0]?.focus(); }, []);
  useEffect(() => {
    const outside = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const list = buttons();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => { e.preventDefault(); list[(i + list.length) % list.length]?.focus(); };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close(false);
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
      data-chat-menu=""
      className={cn('absolute z-30 py-1.5 rounded-[10px] bg-[var(--sc-in)] shadow-[0_2px_5px_rgba(11,20,26,.26),0_2px_10px_rgba(11,20,26,.16)]', className)}
    >
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          role="menuitem"
          tabIndex={-1}
          disabled={it.disabled}
          onClick={() => { close(); it.onSelect(); }}
          className="w-full min-h-11 flex items-center gap-3 px-4 text-start text-[15px] text-[var(--sc-ink)] hover:bg-[var(--sc-hover)] focus-visible:bg-[var(--sc-hover)] focus-visible:outline-none disabled:opacity-50"
        >
          {it.icon}<span>{it.label}</span>
        </button>
      ))}
    </div>
  );
}

export interface BubbleMenuProps {
  side: 'me' | 'salem';
  up?: boolean;
  onReply: () => void;
  onCopy: () => void;
  /** After reply and copy: «رد مفيد» and «رد مو مفيد» on Salem's replies. */
  extraItems?: ChatMenuItem[];
  onClose: () => void;
  returnFocus?: React.RefObject<HTMLElement | null>;
}

export function BubbleMenu({ side, up, onReply, onCopy, extraItems = [], onClose, returnFocus }: BubbleMenuProps) {
  const { t } = useTranslation();
  const icon = 'text-[var(--sc-muted)]';
  return (
    <ChatMenu
      label={t('ai.msg_menu')}
      onClose={onClose}
      returnFocus={returnFocus}
      className={cn('w-44', up ? 'bottom-full mb-1' : 'top-full mt-1', side === 'me' ? 'end-0' : 'start-0')}
      items={[
        { key: 'reply', label: t('ai.msg_reply'), icon: <Reply size={18} aria-hidden="true" className={icon} />, onSelect: onReply },
        { key: 'copy', label: t('ai.msg_copy'), icon: <Copy size={18} aria-hidden="true" className={icon} />, onSelect: onCopy },
        ...extraItems,
      ]}
    />
  );
}
