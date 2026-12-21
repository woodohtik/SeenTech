import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { Sheet } from '../../mobile/Sheet';
import type { PrefButton } from '../StyleCallouts';
import { hasStyleDrawing, StyleDrawing } from '../styleDrawings';
import { MENU, menuPlace } from './prefMenuPlace';

/**
 * A preference's options, opened by its button beside the thobe (seen-figure-measures-on-thobe-task.md, item 5):
 * each with its drawing or the shop's picture, the chosen one marked, «بدون تحديد» last. A choice is saved at once
 * and closes it. Under the button on a computer and a tablet (PrefPopover, on <body> so the drawing's box does not
 * cut it), a sheet from the bottom on a phone (PrefSheet).
 *
 * Not SmartSelect: its button is a form's field (one line, no drawing on the thobe's side, no «اختر» of its own
 * look), an option's icon is 16px, past ten options it becomes a search box, and it is no sheet on a phone.
 */
interface ListProps {
  pref: PrefButton;
  id: string;
  onChoose: (value: string) => void;
}

/** The options, and the keys between them. The focus is the chosen option's when it opens, else the first's. */
function PrefOptions({ pref, id, onChoose, roomy = false }: ListProps & { roomy?: boolean }) {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  const value = pref.entry?.value ?? '';
  const start = pref.options.some((o) => o.id === value) ? value : pref.options[0]?.id ?? '';
  useEffect(() => { list.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }); }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const all = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (at + 1) % all.length, ArrowUp: (at <= 0 ? all.length : at) - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[to]?.focus();
  };
  const row = (option: string, name: string, drawing: React.ReactNode) => {
    const on = !!option && option === value;
    return (
      <button key={option} type="button" role="option" aria-selected={on} tabIndex={option === start ? 0 : -1} data-pref-option={option} onClick={() => onChoose(option)}
        className={cn('flex w-full items-center gap-2.5 rounded-[10px] px-2 text-start text-sm font-bold outline-none hover:bg-brand/10 focus-visible:bg-brand/10',
          roomy ? 'min-h-12 text-base' : 'min-h-11', on ? 'text-brand' : option ? 'text-content' : 'text-content-muted')}>
        {drawing}
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{name}</span>
        {on && <Check size={18} aria-hidden="true" className="shrink-0 text-brand" />}
      </button>
    );
  };
  return (
    <div ref={list} id={id} role="listbox" aria-label={pref.groupLabel} data-pref-list={pref.group} onKeyDown={onKeyDown} className="min-h-0 overflow-y-auto overscroll-contain">
      {pref.options.map((o) => row(o.id, o.label ?? t(o.labelKey!), (o.imageUrl || hasStyleDrawing(pref.group, o.id)) && (
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-[9px] bg-brand/10 text-brand">
          <StyleDrawing group={pref.group} option={o} size={30} />
        </span>
      )))}
      <div aria-hidden="true" className="mx-1 my-1 h-px bg-border" />
      {row('', t('measurements.style_tap.unset'), null)}
    </div>
  );
}

/** The list under its button (or over it). Closed by a choice, Esc, Tab, a press outside, a scroll or a new window size. */
export function PrefPopover({ anchor, onClose, ...list }: ListProps & { anchor: HTMLElement; /** `back`: the focus goes to the button. */ onClose: (back: boolean) => void }) {
  const { i18n } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<ReturnType<typeof menuPlace> | null>(null);
  const width = Math.max(MENU.w, anchor.offsetWidth);
  useLayoutEffect(() => {
    // Its own height first (drawn unseen), then its place.
    setAt(menuPlace(anchor.getBoundingClientRect(), { w: width, h: box.current?.offsetHeight ?? 0 }, { w: window.innerWidth, h: window.innerHeight }));
  }, [anchor, width]);

  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const outside = (e: Event) => {
      const target = e.target as Node;
      // A press on the button itself is the button's (it closes the list).
      if (!box.current?.contains(target) && !(e.type === 'pointerdown' && anchor.contains(target))) close.current(false);
    };
    const resized = () => close.current(false);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', outside, true);
    window.addEventListener('resize', resized);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', resized);
    };
  }, [anchor]);

  return createPortal(
    <div ref={box} data-pref-menu={list.pref.group} dir={i18n.dir()}
      className="fixed z-[120] flex flex-col rounded-xl border border-border bg-surface p-1.5 text-start shadow-[var(--seen-shadow-float)]"
      style={at ? { left: at.left, top: at.top, width, maxHeight: at.maxHeight } : { left: 0, top: 0, width, visibility: 'hidden' }}
      onKeyDown={(e) => {
        // Esc closes the list only: the page under it goes back on Esc with nothing open. Tab goes on from the button.
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
        if (e.key === 'Tab') { anchor.focus(); onClose(false); }
      }}>
      <p aria-hidden="true" className="m-0 shrink-0 px-2 pb-1 pt-0.5 text-sm font-bold text-content-muted">{list.pref.groupLabel}</p>
      {/* Drawn again once it is placed: what cannot be seen takes no focus. */}
      <PrefOptions key={at ? 'placed' : 'measured'} {...list} />
    </div>,
    document.body,
  );
}

/** The same list on a phone: a sheet from the bottom. It stays in the page, closed, so it goes down as it came up. */
export function PrefSheet({ pref, open, onClose, ...list }: Omit<ListProps, 'pref'> & { pref: PrefButton | null; open: boolean; onClose: () => void }) {
  const [last, setLast] = useState(pref);
  if (pref && pref !== last) setLast(pref);
  const shown = pref ?? last;
  return (
    <Sheet open={open && !!shown} onClose={onClose} title={shown?.groupLabel}>
      {shown && <PrefOptions pref={shown} {...list} roomy />}
    </Sheet>
  );
}
