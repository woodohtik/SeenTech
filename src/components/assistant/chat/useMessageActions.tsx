/**
 * A bubble's reply and menu (seen-salem-chat-round2-task.md, items 3 and 4): on a phone, swipe to reply
 * and a half-second press for the menu (text selection off, so the press is the menu's); on a computer,
 * the right click or the small arrow in the bubble's corner, shown on hover or focus. Only on your
 * messages and Salem's finished replies -- the caller passes enabled=false for the welcome and a reply
 * still being written.
 */
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { isRtlLang } from '../../../lib/direction';
import { BubbleMenu, type ChatMenuItem } from './BubbleMenu';
import { useBubbleGestures } from './useBubbleGestures';

export interface ReplyTarget { role: 'user' | 'assistant'; text: string }
export const QUOTE_MAX = 300;

export function useMessageActions({ enabled, side, text, onReply, extraItems }: {
  enabled: boolean; side: 'me' | 'salem'; text: () => string; onReply?: (target: ReplyTarget) => void;
  /** More lines for the menu: the reply's rating (seen-salem-employee-task.md, phase 1). */
  extraItems?: ChatMenuItem[];
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<null | { up: boolean }>(null);
  const cornerRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const reply = () => onReply?.({ role: side === 'me' ? 'user' : 'assistant', text: text().slice(0, QUOTE_MAX) });
  const show = () => {
    const box = bubbleRef.current?.getBoundingClientRect();
    const log = bubbleRef.current?.closest('[role="log"]')?.getBoundingClientRect();
    setOpen({ up: Boolean(box && log && log.height > 0 && box.bottom + 112 > log.bottom) });
  };
  const gestures = useBubbleGestures({ rtl: isRtlLang(i18n.language), enabled: enabled && Boolean(onReply), onReply: reply, onMenu: show });
  const active = enabled && Boolean(onReply);

  if (!active) return { bubbleRef, bubbleProps: {}, corner: null, menu: null };
  return {
    bubbleRef,
    bubbleProps: {
      ...gestures.handlers,
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); show(); },
      style: gestures.offset ? { transform: `translateX(${gestures.offset}px)` } : undefined,
      'data-actions': '',
    },
    corner: (
      <button
        ref={cornerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={Boolean(open)}
        aria-label={t('ai.msg_menu')}
        onClick={show}
        className="absolute top-0 end-0 w-8 h-7 inline-flex items-start justify-end pt-0.5 pe-0.5 !rounded-se-[7.5px] text-[var(--sc-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--sc-accent)] [@media(hover:none)]:hidden"
      >
        <ChevronDown size={18} aria-hidden="true" />
      </button>
    ),
    menu: open ? (
      <BubbleMenu
        side={side}
        up={open.up}
        onReply={reply}
        onCopy={() => { void navigator.clipboard?.writeText(text()).catch(() => {}); }}
        extraItems={extraItems}
        onClose={() => setOpen(null)}
        returnFocus={cornerRef}
      />
    ) : null,
  };
}
