import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useElementSize } from '../../../lib/useElementSize';

/**
 * The order's lines as buttons in one line (seen-order-measure-inline-task.md, phase 2 ج): a piece's name and, under
 * it, «الكمية × السعر»; the chosen one is marked, its card is over the payment and its preferences on the thobe.
 * After them «+ تفصيل جديد» and (children) «+ خدمة». What the line has no room for is a list, «+2» -- the line never
 * scrolls -- and the chosen piece is always in the line. In a line with no room for a piece beside its name
 * «+ تفصيل جديد» is a «+». A piece with a field missing has a red mark. The chosen piece has its bin inside its button
 * (seen-order-inline-customer-task.md, item 2), wider by it, while the order has more than one line.
 */
export interface PieceTab { name: string; quantity: number; price: number; bad?: boolean }

const TAB = 96;
const GAP = 8;
const MORE = 48;
/** The bin's room in the chosen piece's button. */
const BIN = 32;

/** The indexes in the line: all when they fit (or before it is measured), else as many as fit beside «+N», the chosen one among them (`extra`: its bin). */
export function piecesInLine(count: number, room: number, selected: number, extra = 0): number[] {
  const all = Array.from({ length: count }, (_, i) => i);
  if (room <= 0 || count * TAB + (count - 1) * GAP + extra <= room) return all;
  const fit = Math.max(1, Math.floor((room - MORE - extra) / (TAB + GAP)));
  const first = all.slice(0, fit);
  return first.includes(selected) ? first : [...all.slice(0, fit - 1), selected];
}

const ADD = 'flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-brand/5 px-3 text-sm font-black text-brand hover:bg-brand/10';

export function OrderPieceTabs({ pieces, selected, onSelect, onRemove, canRemove, onAdd, addLabel, stack, children, room: fixed }: {
  pieces: readonly PieceTab[];
  selected: number;
  onSelect: (index: number) => void;
  /** The chosen piece's bin; left out where pieces are only chosen (the phone's «التفضيلات»). */
  onRemove?: (index: number) => void;
  /** More than one line: the only one has no bin. */
  canRemove?: boolean;
  /** «+ تفصيل جديد»; left out where pieces are only chosen (the phone's «التفضيلات»). */
  onAdd?: () => void;
  addLabel?: string;
  /** A narrow page: what adds a line is under the pieces, which take the whole line. */
  stack?: boolean;
  /** «+ خدمة». */
  children?: React.ReactNode;
  /** The pieces' own room (tests). */
  room?: number;
}) {
  const { t } = useTranslation();
  const line = useRef<HTMLDivElement>(null);
  const adds = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const size = useElementSize(line, undefined, true);
  const addSize = useElementSize(adds, undefined, true);
  // Its width with its name is kept: what the «+» leaves free must not bring the name back.
  const [named, setNamed] = useState(0);
  const least = TAB + (pieces.length > 1 ? GAP + MORE : 0);
  const plus = !stack && named > 0 && size.w > 0 && size.w - named - GAP < least;
  useEffect(() => {
    // The services' list, open in the line, is not the buttons' width.
    if (!plus && !adds.current?.querySelector('[data-service-pick]')) setNamed(addSize.w);
  }, [plus, addSize.w]);
  const full = !stack && size.w > 0 && size.w - addSize.w - GAP < TAB;
  const room = fixed ?? (size.w > 0 ? Math.max(1, size.w - (!stack && addSize.w > 0 ? addSize.w + GAP : 0)) : 0);
  const bin = !!onRemove && !!canRemove;
  const shown = piecesInLine(pieces.length, room, selected, bin ? BIN : 0);
  const rest = pieces.map((_, i) => i).filter((i) => !shown.includes(i));
  const restBad = rest.some((i) => pieces[i].bad);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (e: MouseEvent) => { if (!list.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const inside = (p: PieceTab) => (
    <>
      <span className="block truncate text-sm font-extrabold leading-5">{p.name}</span>
      <bdi dir="ltr" className="block truncate text-sm font-medium leading-5 tabular-nums text-content-muted">{`${p.quantity} × ${Math.round(p.price * 100) / 100}`}</bdi>
      {p.bad && <span className="sr-only">{t('orders.fit.piece_bad')}</span>}
    </>
  );
  const dot = <span aria-hidden="true" className="absolute end-1.5 top-1.5 size-2 rounded-full bg-danger" />;

  return (
    <div ref={line} data-order-piece-tabs="" className={cn('flex min-w-0 gap-2', stack ? 'w-full shrink-0 flex-col items-stretch' : 'flex-1 items-center')}>
      <div role="group" aria-label={t('orders.fit.tab_pieces')} className={cn('flex min-w-0 items-center gap-2', full && 'hidden')}>
        {shown.map((i) => {
          const withBin = bin && i === selected;
          return (
            <div key={i} data-order-piece-tab="" className="relative shrink-0">
              <button type="button" data-order-piece={i} data-piece-bad={pieces[i].bad ? '' : undefined} aria-pressed={i === selected}
                onClick={() => onSelect(i)} title={pieces[i].name} style={{ width: withBin ? TAB + BIN : TAB }}
                className={cn('relative block min-h-12 rounded-xl border px-2.5 text-start', withBin && 'pe-9',
                  i === selected ? 'border-brand bg-brand/10 text-brand' : 'border-border bg-surface text-content hover:border-brand', pieces[i].bad && 'border-danger')}>
                {inside(pieces[i])}
                {pieces[i].bad && dot}
              </button>
              {withBin && (
                <button type="button" onClick={() => onRemove!(i)} aria-label={t('orders.fit.remove_piece', { name: pieces[i].name })} title={t('orders.fit.remove_piece', { name: pieces[i].name })}
                  data-touch-ok data-order-piece-remove="" className="absolute end-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-content-muted hover:bg-danger/10 hover:text-danger">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
        {rest.length > 0 && (
          <div ref={list} className="relative shrink-0"
            // The list's own Esc: the page leaves on an Esc nobody took (TailoringOrderForm).
            onKeyDown={(e) => { if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); } }}>
            <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={t('orders.fit.more_pieces', { count: rest.length })}
              onClick={() => setOpen((o) => !o)} data-piece-bad={restBad ? '' : undefined} data-order-pieces-more=""
              className={cn('relative grid size-12 place-items-center rounded-xl border bg-surface text-sm font-extrabold text-content hover:border-brand', restBad ? 'border-danger' : 'border-border')}>
              <span dir="ltr">+{rest.length}</span>
              {restBad && dot}
            </button>
            {open && (
              <div role="menu" aria-label={t('orders.fit.more_pieces', { count: rest.length })}
                className="absolute end-0 top-full z-40 mt-1 w-44 rounded-2xl border border-border bg-surface p-1 shadow-[0_12px_32px_rgba(14,42,66,0.18)]">
                {rest.map((i) => (
                  <button key={i} type="button" role="menuitem" onClick={() => { setOpen(false); onSelect(i); }}
                    className="relative block min-h-12 w-full rounded-xl px-3 py-1 text-start text-content hover:bg-brand/10">
                    {inside(pieces[i])}
                    {pieces[i].bad && dot}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div ref={adds} data-order-adds="" className="flex shrink-0 items-center gap-2 empty:hidden">
        {onAdd && (
          <button type="button" onClick={onAdd} data-order-add-piece="" title={plus ? addLabel : undefined} className={cn(ADD, plus && 'min-w-12 justify-center')}>
            <Plus size={plus ? 18 : 14} aria-hidden="true" /> <span className={plus ? 'sr-only' : undefined}>{addLabel}</span>
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

export default OrderPieceTabs;
