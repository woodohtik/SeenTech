import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { StickyNote } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { FIELD_NOTE_MAX } from '../../../constants/measurementFields';

/**
 * A measurement's note on a piece's page (seen-piece-measure-fit-screen-task.md,
 * question 1): an icon beside the field in place of a line under it. Coloured
 * with a dot when the measurement has a note, and its text shown on hover;
 * pressing it opens a small box above the field (NotePopover).
 */
export function NoteButton({ name, note, onOpen, className }: {
  name: string;
  note: string;
  onOpen: (anchor: HTMLElement) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" data-note-button="" data-has-note={note ? '' : undefined}
      aria-label={t('measurements.field_note_label', { name })} aria-haspopup="dialog" title={note || t('measurements.field_note_label', { name })}
      // The field keeps the focus until the box opens (a measurement's box on the drawing stays open under the press).
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => onOpen(e.currentTarget)}
      className={cn('relative grid size-11 shrink-0 place-items-center rounded-[10px] hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand',
        note ? 'text-brand' : 'text-content-muted', className)}>
      <StickyNote size={18} aria-hidden="true" />
      {note && <span aria-hidden="true" className="absolute end-2 top-2 size-[7px] rounded-full bg-brand" />}
    </button>
  );
}

const WIDTH = 260;
const HEIGHT = 168;

/** The note's box: above the field it was opened from, under it when there is no room above. Closed by «تم», Esc or a press outside. */
export function NotePopover({ anchor, name, value, onChange, onClose }: {
  anchor: HTMLElement;
  name: string;
  value: string;
  onChange: (text: string) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left + r.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - 8));
    const above = r.top - HEIGHT - 6;
    const top = above >= 8 ? above : Math.max(8, Math.min(r.bottom + 6, window.innerHeight - HEIGHT - 8));
    setAt({ left, top });
  }, [anchor]);
  useEffect(() => { if (at) text.current?.focus(); }, [at]);

  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const outside = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) close.current(); };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, []);

  if (!at) return null;
  return createPortal(
    <div ref={box} role="dialog" aria-label={t('measurements.note_title', { name })} data-note-popover="" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      className="fixed z-[120] flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 text-start shadow-[var(--seen-shadow-float)]"
      style={{ left: at.left, top: at.top, width: WIDTH }}
      onKeyDown={(e) => {
        // Esc closes the box only; the page under it stays (it goes back on Esc with nothing open).
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
      }}>
      <p className="m-0 truncate text-sm font-bold text-content">{t('measurements.note_title', { name })}</p>
      <textarea ref={text} dir="auto" maxLength={FIELD_NOTE_MAX} value={value} onChange={(e) => onChange(e.target.value)}
        aria-label={t('measurements.field_note_label', { name })} placeholder={t('measurements.field_note_optional')}
        className="h-[70px] w-full resize-none rounded-[10px] border border-[var(--seen-neutral-500)] bg-surface p-2 text-base text-content outline-none placeholder:text-content-muted/70 focus:border-brand" />
      <button type="button" onClick={onClose} className="min-h-11 self-end rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand/90">
        {t('measurements.style_tap.done')}
      </button>
    </div>,
    document.body,
  );
}
