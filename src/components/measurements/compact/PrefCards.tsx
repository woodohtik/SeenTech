import React, { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { partLabelKey, type FigureStyleZones } from '../ThobeStyleZones';
import type { PrefButton } from '../StyleCallouts';
import type { StyleGroupKey } from '../../../constants/styleOptions';
import { hasStyleDrawing, StyleDrawing } from '../styleDrawings';
import { cn } from '../../../lib/utils';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { CARD, prefShape, type PrefCard, type Pt } from './compactFit';
import { PrefPopover, PrefSheet } from './PrefMenu';

/**
 * A piece's preferences around its thobe: the same buttons wherever the thobe
 * is -- in the side column and the phone's «التفضيلات» tab (PrefsStage), and
 * around the measurements' own thobe in «رسومي» on a computer (CompactFigure).
 * Their places are counted (compactFit.prefsPlan, aroundFit.aroundPlan); these
 * only draw them, in a stage laid out left to right.
 *
 * seen-figure-measures-on-thobe-task.md: every preference offered is a button,
 * chosen or not -- its name with the choice, or with «اختر» -- and pressing it
 * opens its own list (PrefMenu), one at a time. No arrow, dot or line joins it
 * to the thobe, which is drawn as chosen.
 *
 * seen-pref-shape-cards-task.md: the chosen option's drawing is in its button
 * beside its name, on the thobe's side of it, the ▾ on the other. A shop's own
 * option shows its picture; with none, the button is words alone.
 */

/**
 * The buttons, and «+العدد تفضيلات» for those a short stage has no line for.
 * A button is laid out left to right whatever the language (its place is
 * counted so), its words in the language's own direction. Without `onChoose`
 * (who may only look) a button shows and opens nothing.
 */
export function PrefCards({ cards, width, prefs, onChoose, hidden, more, onAll }: {
  cards: readonly PrefCard[];
  /** A button's width. */
  width: number;
  prefs: readonly PrefButton[];
  onChoose?: (group: StyleGroupKey, value: string) => void;
  hidden: number;
  /** Where «+العدد تفضيلات» goes; null when every preference has its button. */
  more: Pt | null;
  onAll: () => void;
}) {
  const { t, i18n } = useTranslation();
  const listId = useId();
  const phone = useMediaQuery('(max-width: 639px)', false);
  const [open, setOpen] = useState<{ group: StyleGroupKey; anchor: HTMLElement } | null>(null);
  const byGroup = new Map(prefs.map((p) => [p.group as string, p]));
  const opened = (onChoose && open && byGroup.get(open.group)) || null;
  const close = useCallback((back: boolean) => {
    setOpen(null);
    if (back) open?.anchor.focus();
  }, [open]);
  const choose = (value: string) => {
    if (open) onChoose?.(open.group, value);
    close(true);
  };
  return (
    <>
      {cards.map((c) => {
        const p = byGroup.get(c.key);
        if (!p) return null;
        const e = p.entry;
        const name = e ? e.label : t('measurements.style_tap.choose');
        // No box around nothing: a shop's own option with no picture, or an old value, is shown by its name alone.
        const shape = e && (e.option.imageUrl || hasStyleDrawing(e.group, e.option.id)) ? prefShape(width) : null;
        const drawing = e && shape && (
          <span data-pref-shape="" aria-hidden="true" className="grid shrink-0 place-items-center overflow-hidden rounded-[9px] bg-brand/10 text-brand" style={{ width: shape.box, height: shape.box }}>
            <StyleDrawing group={e.group} option={e.option} size={shape.art} />
          </span>
        );
        const expanded = opened?.group === p.group;
        const down = <ChevronDown data-pref-arrow-down="" aria-hidden="true" size={width < CARD.min ? 12 : 14} className={cn('shrink-0', expanded || e ? 'text-brand' : 'text-content-muted')} />;
        return (
          // 44px on a finger's screen too: the buttons' places are counted with that height.
          <button key={c.key} type="button" data-callout={c.key} data-callout-side={c.side} data-chosen={e ? '' : undefined} data-touch-ok="" dir="ltr"
            onClick={(ev) => { const anchor = ev.currentTarget; if (onChoose) setOpen((o) => (o?.group === p.group ? null : { group: p.group, anchor })); }}
            {...(onChoose ? { 'aria-haspopup': 'listbox' as const, 'aria-expanded': expanded, 'aria-controls': expanded ? `${listId}-${p.group}` : undefined } : { 'aria-disabled': true })}
            title={`${p.groupLabel}: ${name}`}
            className={cn('absolute flex items-center border focus-visible:outline-2 focus-visible:outline-brand', width < CARD.min ? 'gap-0.5' : 'gap-1',
              expanded ? 'border-brand bg-surface ring-2 ring-brand/25' : e ? 'border-[#B9D9E7] bg-surface shadow-sm' : 'border-dashed border-border bg-surface-muted/40',
              onChoose ? 'hover:border-brand' : 'cursor-default',
              // Less around the drawing: a narrow button keeps its room for the words.
              !drawing ? 'px-1.5' : c.side === 'R' ? 'pl-[3px] pr-1' : 'pl-1 pr-[3px]')}
            style={{ left: c.x, top: c.y, width, height: CARD.h }}>
            {c.side === 'R' ? drawing : down}
            <span dir={i18n.dir()} className="flex min-w-0 flex-1 flex-col justify-center text-start">
              <span data-fit-small="" className="block w-full truncate text-xs leading-4 text-content-muted">{p.groupLabel}</span>
              <span className={cn('block w-full truncate text-sm leading-[18px]', e ? 'font-bold text-content' : 'font-semibold text-content-muted')}>{name}</span>
            </span>
            {c.side === 'R' ? down : drawing}
          </button>
        );
      })}
      {more && (
        <button type="button" onClick={onAll} aria-haspopup="dialog" data-prefs-more="" data-touch-ok="" dir={i18n.dir()}
          className="absolute truncate border border-border bg-surface px-1 text-sm font-bold text-brand hover:border-brand"
          style={{ left: more.x, top: more.y, width, height: CARD.h }}>
          {t('orders.fit.more_prefs', { count: hidden })}
        </button>
      )}
      {onChoose && phone && <PrefSheet pref={opened} open={!!opened} id={`${listId}-${open?.group ?? ''}`} onChoose={choose} onClose={() => close(false)} />}
      {opened && open && !phone && <PrefPopover key={opened.group} pref={opened} id={`${listId}-${opened.group}`} anchor={open.anchor} onChoose={choose} onClose={close} />}
    </>
  );
}

/**
 * The thobe's parts for the keyboard and a screen reader: the drawing's areas
 * take the mouse and the finger, so each part is a button of its own here,
 * seen when it has the focus. A part's window gives the focus back to its
 * button (useStylePart: `markRef`).
 */
export function PartButtons({ zones }: { zones: FigureStyleZones }) {
  const { t } = useTranslation();
  return (
    <div data-prefs-parts="" className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:inset-x-0 focus-within:top-0 focus-within:z-20 focus-within:flex focus-within:flex-wrap focus-within:gap-1 focus-within:bg-surface">
      {zones.parts.map((part) => {
        const n = zones.counts[part] ?? 0;
        const title = t('measurements.style_tap.part_title', { part: t(partLabelKey(part)) });
        return (
          <button key={part} type="button" data-part={part} ref={(el) => zones.markRef?.(part, el)} onClick={() => zones.onPick(part)}
            aria-haspopup="dialog" aria-expanded={zones.active === part} aria-controls={zones.panelId}
            className="min-h-11 rounded-xl border border-brand bg-surface px-3 text-sm font-bold text-brand">
            {n ? `${title}، ${t('measurements.style_tap.mark_count', { count: n })}` : title}
          </button>
        );
      })}
    </div>
  );
}
