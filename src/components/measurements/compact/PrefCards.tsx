import React from 'react';
import { useTranslation } from 'react-i18next';
import { partLabelKey, type FigureStyleZones } from '../ThobeStyleZones';
import type { CalloutEntry } from '../StyleCallouts';
import { CARD, type PrefCard, type Pt } from './compactFit';

/**
 * A piece's chosen preferences around its thobe
 * (seen-piece-measure-fit-screen-task.md, phase 3): the same cards and the
 * same arrows wherever the thobe is -- in the side column and the phone's
 * «التفضيلات» tab (PrefsStage), and around the measurements' own thobe in
 * «رسومي» on a computer (CompactFigure). Their places are counted
 * (compactFit.prefsPlan, aroundFit.aroundPlan); these only draw them, in a
 * stage laid out left to right.
 */

/** The arrow's head: its length along the arrow, and half its width. */
const HEAD = { long: 8, half: 4 };

/**
 * An arrow for each card: from a coloured dot on the preference's place on
 * the thobe, slanted, then level into the card, its head on the card's edge.
 */
export function PrefArrows({ cards, width, height }: { cards: readonly PrefCard[]; width: number; height: number }) {
  return (
    <svg className="pointer-events-none absolute inset-0 fill-brand stroke-brand" width={width} height={height} aria-hidden="true" data-prefs-arrows="">
      {cards.map((c) => {
        // The head points at the card: to the right for the right column, to the left for the left one.
        const to = c.side === 'R' ? 1 : -1;
        const neck = c.tip.x - to * HEAD.long;
        return (
          <g key={c.key} data-prefs-arrow={c.key}>
            <path data-arrow-line="" d={`M${c.at.x},${c.at.y}L${c.bend.x},${c.bend.y}L${neck},${c.tip.y}`} fill="none" strokeWidth={1.6} strokeOpacity={0.6} strokeLinejoin="round" />
            <path data-arrow-head="" d={`M${c.tip.x},${c.tip.y}L${neck},${c.tip.y - HEAD.half}L${neck},${c.tip.y + HEAD.half}Z`} stroke="none" />
            <circle data-arrow-dot="" cx={c.at.x} cy={c.at.y} r={4.5} className="stroke-surface" strokeWidth={1.5} />
          </g>
        );
      })}
    </svg>
  );
}

/** The cards, and «+العدد تفضيلات» for those a short stage has no line for. Pressing a card opens its part's window. */
export function PrefCards({ cards, width, entries, zones, hidden, more, onAll }: {
  cards: readonly PrefCard[];
  /** A card's width. */
  width: number;
  entries: readonly CalloutEntry[];
  zones: Pick<FigureStyleZones, 'onPick' | 'panelId'>;
  hidden: number;
  /** Where «+العدد تفضيلات» goes; null when every chosen preference has its card. */
  more: Pt | null;
  onAll: () => void;
}) {
  const { t, i18n } = useTranslation();
  const byGroup = new Map(entries.map((e) => [e.group as string, e]));
  return (
    <>
      {cards.map((c) => {
        const e = byGroup.get(c.key);
        if (!e) return null;
        return (
          // 44px on a finger's screen too: the cards' places are counted with that height.
          <button key={c.key} type="button" data-callout={c.key} data-callout-side={c.side} data-touch-ok="" dir={i18n.dir()} onClick={() => zones.onPick(e.part)}
            aria-haspopup="dialog" aria-controls={zones.panelId} title={`${e.groupLabel}: ${e.label}`}
            className="absolute flex flex-col justify-center border border-[#B9D9E7] bg-surface px-2 text-start shadow-sm hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
            style={{ left: c.x, top: c.y, width, height: CARD.h }}>
            <span data-fit-small="" className="block w-full truncate text-xs leading-4 text-content-muted">{e.groupLabel}</span>
            <span className="block w-full truncate text-sm font-bold leading-[18px] text-content">{e.label}</span>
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
