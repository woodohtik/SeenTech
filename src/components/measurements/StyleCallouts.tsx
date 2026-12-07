import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { isUnsetStyleValue, STYLE_PARTS, styleEntries, type StyleEntry, type StyleGroupKey, type StyleGroupRow, type StyleOptionRow } from '../../constants/styleOptions';
import { StyleDrawing } from './styleDrawings';
import { partOfGroup, STYLE_ANCHORS, type StylePartKey } from './figureStyleZones';
import { CALLOUT, calloutsHeight, gutterLine, stackCallouts } from './styleCalloutLayout';
import type { FigureStyleZones } from './ThobeStyleZones';

/**
 * The chosen options around the thobe (seen-thobe-tap-style-prefs-task.md,
 * the founder's decision of 7 December):
 *
 *   * with room on both sides of the drawing (styleCalloutLayout.calloutsFit):
 *     a small card for each one -- its drawing, its group, its name -- on the
 *     side its group belongs to, and an arrow from its place on the thobe
 *     (StyleCalloutStage around the drawing, CalloutLeads inside it);
 *   * without: one line under the thobe, 44px, and «الكل» for the rest
 *     (StylePrefsStrip).
 *
 * Pressing a card or a chip opens its part's window. What has no choice has
 * no card and no arrow.
 */
export interface CalloutEntry extends StyleEntry { part: StylePartKey }

/** The groups with a choice, among the parts offered (no names: what a screen needs to know there is something to show). */
export function chosenStyleGroups(zones: Pick<FigureStyleZones, 'values' | 'parts'>): StyleGroupKey[] {
  const v = zones.values as Record<string, unknown>;
  return STYLE_PARTS.filter((p) => zones.parts.includes(p.key as StylePartKey))
    .flatMap((p) => p.groups.filter((g) => typeof v[g] === 'string' && v[g] !== '' && !isUnsetStyleValue(g, v[g])));
}

/** The chosen options that can be pointed at: each with its part, among the parts offered. */
export function useCalloutEntries(values: object | null | undefined, parts: readonly StylePartKey[], styleRows?: readonly StyleOptionRow[], styleGroups?: readonly StyleGroupRow[]): CalloutEntry[] {
  const { t } = useTranslation();
  const { groups } = useStyleOptions(styleRows, styleGroups);
  const key = groups.map((g) => String((values as Record<string, unknown> | null | undefined)?.[g.key] ?? '')).join('|');
  const offered = parts.join(',');
  return useMemo(() => styleEntries(values, groups, t).flatMap((e) => {
    const part = partOfGroup(e.group);
    return part && offered.split(',').includes(part) ? [{ ...e, part }] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- values is read through key (the order form's line is changed in place)
  }), [groups, key, offered, t]);
}

/** Inside ThobeFigureArt (canvas coordinates): a dot on each chosen option's place and its line to the drawing's edge. Under the boxes and the marks; takes no press. */
export function CalloutLeads({ groups, scale }: { groups: readonly StyleGroupKey[]; scale: number }) {
  return (
    <g data-callout-leads="" className="fill-brand stroke-brand" style={{ pointerEvents: 'none' }}>
      {groups.map((g) => {
        const a = STYLE_ANCHORS[g];
        return (
          <g key={g} data-lead={g}>
            <line x1={a.x} y1={a.y} x2={a.side === 'L' ? 0 : 880} y2={a.y} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeOpacity={0.75} />
            <circle cx={a.x} cy={a.y} r={3.5 / scale} stroke="none" />
          </g>
        );
      })}
    </g>
  );
}

/** The drawing (children, `figureWidth` px wide, laid out left to right) with the cards' columns on both sides. */
export function StyleCalloutStage({ zones, figureWidth, gutter = CALLOUT.gutter, children }: {
  zones: FigureStyleZones;
  figureWidth: number;
  /** The room between the drawing and a column (wider beside the small thobe). */
  gutter?: number;
  children: React.ReactNode;
}) {
  const { i18n } = useTranslation();
  const { onPick, panelId } = zones;
  const entries = useCalloutEntries(zones.values, zones.parts, zones.styleRows, zones.styleGroups);
  const scale = figureWidth / 880;
  const sides = { L: entries.filter((e) => STYLE_ANCHORS[e.group].side === 'L'), R: entries.filter((e) => STYLE_ANCHORS[e.group].side === 'R') };
  const height = Math.max((figureWidth * 1000) / 880, calloutsHeight(sides.L.length), calloutsHeight(sides.R.length));

  const column = (side: 'L' | 'R') => {
    const byKey = new Map(sides[side].map((e) => [e.group as string, e]));
    const placed = stackCallouts(sides[side].map((e) => ({ key: e.group, y: STYLE_ANCHORS[e.group].y * scale })), height);
    const cards = (
      <div key={`cards-${side}`} data-callout-side={side} className="relative min-w-[150px] max-w-[220px] flex-1" style={{ height }}>
        {placed.map((c) => {
          const e = byKey.get(c.key)!;
          return (
            <button key={c.key} type="button" data-callout={c.key} dir={i18n.dir()} onClick={() => onPick(e.part)}
              aria-haspopup="dialog" aria-controls={panelId} title={`${e.groupLabel}: ${e.label}`}
              className="absolute inset-x-0 flex items-center gap-2 rounded-xl border border-border bg-surface px-2 text-start shadow-sm transition-colors hover:border-brand focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2 motion-reduce:transition-none"
              style={{ top: c.top, height: CALLOUT.cardH }}>
              <StyleDrawing group={e.group} option={e.option} size={30} className="shrink-0 text-brand" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm text-content-muted">{e.groupLabel}</span>
                <span className="block truncate text-sm font-bold text-content">{e.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
    const lines = (
      <svg key={`lines-${side}`} width={gutter} height={height} className="shrink-0 fill-brand stroke-brand" aria-hidden="true" data-callout-lines={side}>
        {placed.map((c) => {
          const d = gutterLine(side, STYLE_ANCHORS[c.key as StyleGroupKey].y * scale, c.top + CALLOUT.cardH / 2, gutter);
          return (
            <g key={c.key}>
              <path d={d.line} fill="none" strokeWidth={1.5} strokeOpacity={0.75} strokeLinejoin="round" />
              <path d={d.head} stroke="none" />
            </g>
          );
        })}
      </svg>
    );
    return side === 'L' ? [cards, lines] : [lines, cards];
  };

  return (
    <div dir="ltr" data-style-callouts="beside" className="flex items-start justify-center">
      {column('L')}
      <div className="shrink-0">{children}</div>
      {column('R')}
    </div>
  );
}

/** No room beside the thobe: the chosen options in one line under it, and «الكل» for the rest. */
export function StylePrefsStrip({ zones, className, hint = true, expandable = true }: {
  zones: FigureStyleZones;
  className?: string;
  /** With nothing chosen, the line says what to do; false where the screen already says it. */
  hint?: boolean;
  /** false: always one line, no «الكل» of its own (the piece page, which never grows: its «الكل» opens a window). */
  expandable?: boolean;
}) {
  const { t } = useTranslation();
  const { onPick, panelId } = zones;
  const entries = useCalloutEntries(zones.values, zones.parts, zones.styleRows, zones.styleGroups);
  const [all, setAll] = useState(false);
  const [over, setOver] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const count = entries.length;
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    // One line: a chip that does not fit whole goes to a second line, which is not shown.
    const check = () => setOver(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count, all]);

  if (count === 0) {
    if (!hint) return null;
    return <p data-style-strip="" className={cn('m-0 flex min-h-11 items-center justify-center text-center text-sm font-bold text-brand', className)}>{t('measurements.style_tap.hint')}</p>;
  }
  return (
    <div data-style-strip="" className={cn('flex min-h-11 items-start gap-2', className)}>
      <span className="flex min-h-11 shrink-0 items-center text-sm font-bold text-content-muted">{t('measurements.style_tap.chosen', { count })}</span>
      <div ref={row} data-style-strip-row="" className={cn('flex min-w-0 flex-1 flex-wrap gap-2', !all && 'max-h-11 overflow-hidden')}>
        {entries.map((e) => (
          <button key={e.group} type="button" data-strip-chip={e.group} onClick={() => onPick(e.part)} aria-haspopup="dialog" aria-controls={panelId}
            className="inline-flex min-h-11 max-w-full items-center gap-1.5 whitespace-nowrap rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
            <StyleDrawing group={e.group} option={e.option} size={24} className="shrink-0 text-brand" />
            <span><span className="font-normal text-content-muted">{e.groupLabel}:</span> {e.label}</span>
          </button>
        ))}
      </div>
      {expandable && (over || all) && (
        <button type="button" onClick={() => setAll((a) => !a)} aria-expanded={all}
          className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-bold text-brand hover:bg-brand/10">
          {all ? t('measurements.style_tap.less') : t('measurements.style_tap.all')}
        </button>
      )}
    </div>
  );
}
