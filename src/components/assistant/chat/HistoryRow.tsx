/**
 * One conversation in the list (seen-salem-chat-round2-task.md, phase 4): Salem's picture, the title and the
 * time, and under them the last message -- «أنت: …» for yours, the tool's title for a reply that is only
 * data. On a phone, swiping toward the reading start (right in Arabic) by half the button's width shows a
 * red «حذف» behind the row; less springs back. The trash button stays for the computer, the keyboard and
 * screen readers (the red one is the finger's copy of it).
 */
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoaderCircle, Trash2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { IconButton } from '../parts';
import { TOOLS } from '../catalog';
import type { ConversationSummary } from '../types';
import { SalemAvatar } from './SalemAvatar';

const ACTION = 88;

export function HistoryRow({ item, current, when, busy, disabled, onOpen, onDelete }: {
  item: ConversationSummary; current: boolean; when: string; busy: boolean; disabled: boolean; onOpen: () => void; onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const rtl = isRtlLang(i18n.language);
  const [offset, setOffset] = useState(0);
  const start = useRef<{ x: number; y: number; base: number; id: number; sideways: boolean } | null>(null);
  const sign = rtl ? 1 : -1;
  const last = item.lastMessage;
  const lastText = !last ? '' : last.role === 'user'
    ? t('ai.history_you', { text: last.text })
    : last.text || (last.tool && TOOLS[last.tool] ? t(TOOLS[last.tool].titleKey) : '');

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY, base: offset, id: e.pointerId, sideways: false };
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x;
    if (!s.sideways && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - s.y)) s.sideways = true;
    // Toward the reading start only, at most the button's width: right in Arabic, left in English.
    if (s.sideways) setOffset(sign * Math.max(0, Math.min(ACTION, sign * (s.base + dx))));
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    setOffset((o) => (Math.abs(o) >= ACTION / 2 ? ACTION * sign : 0));
  };

  return (
    <li className={cn('relative overflow-hidden border-b border-[var(--sc-line,var(--border))]', current && 'bg-[var(--sc-profile,var(--surface-muted))]')}>
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => { setOffset(0); onDelete(); }}
        className="absolute inset-y-0 end-0 w-[88px] bg-[var(--sc-danger,#D12C3F)] text-white text-[15px] font-semibold"
      >
        {t('ai.history_swipe_delete')}
      </button>
      <div
        data-swipe-row=""
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        className={cn('relative flex items-center gap-1 bg-[var(--sc-tile,var(--surface))] touch-pan-y', current && 'bg-[var(--sc-profile,var(--surface-muted))]', !start.current && 'transition-transform duration-200 motion-reduce:transition-none')}
      >
        <button
          type="button"
          onClick={() => { if (offset) setOffset(0); else onOpen(); }}
          disabled={disabled}
          aria-current={current ? 'true' : undefined}
          className="flex-1 min-w-0 min-h-[72px] flex items-center gap-3 ps-1 py-2 text-start hover:bg-[var(--sc-hover)] disabled:opacity-60"
        >
          <SalemAvatar size={48} />
          <span className="flex-1 min-w-0 flex flex-col gap-0.5">
            <span className="flex items-baseline gap-2">
              <span className="flex-1 min-w-0 text-[16px] truncate">{item.title}</span>
              <span className="shrink-0 text-sm text-[var(--sc-muted,var(--content-muted))] tabular-nums">{when}</span>
            </span>
            {lastText && <span className="text-sm text-[var(--sc-muted,var(--content-muted))] truncate">{lastText}</span>}
          </span>
          {busy && <LoaderCircle size={20} className="shrink-0 animate-spin motion-reduce:animate-none text-content-muted" aria-hidden="true" />}
        </button>
        <IconButton
          size={44}
          label={t('ai.history_delete_named', { title: item.title })}
          onClick={onDelete}
          disabled={disabled}
          className="hover:text-danger [@media(hover:none)]:sr-only focus-visible:not-sr-only"
        >
          <Trash2 size={20} aria-hidden="true" />
        </IconButton>
      </div>
    </li>
  );
}
