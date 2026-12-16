import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { isUnsetStyleValue, optionsWithStored, STYLE_PARTS, styleEntries, type StyleEntry, type StyleGroupKey, type StyleGroupRow, type StyleOption, type StyleOptionRow } from '../../constants/styleOptions';
import { StyleDrawing } from './styleDrawings';
import { partOfGroup, STYLE_ANCHORS, type StylePartKey } from './figureStyleZones';
import { CALLOUT, calloutsHeight, stackCallouts } from './styleCalloutLayout';
import type { FigureStyleZones } from './ThobeStyleZones';

/**
 * The chosen options around the thobe (seen-thobe-tap-style-prefs-task.md,
 * the founder's decision of 7 December):
 *
 *   * with room on both sides of the drawing (styleCalloutLayout.calloutsFit):
 *     a small card for each one -- its drawing, its group, its name -- on the
 *     side its group belongs to, at its part's height (StyleCalloutStage);
 *   * without: one line under the thobe, 44px, and «الكل» for the rest
 *     (StylePrefsStrip).
 *
 * Nothing joins a card to the thobe: no line, no dot, no arrow
 * (seen-figure-measures-on-thobe-task.md, decision 4) -- the thobe is drawn as
 * chosen. «رسومي» and the «التفضيلات» tab show every preference instead,
 * chosen or not, each a button with its own list (usePrefButtons, PrefCards).
 *
 * Pressing a card or a chip opens its part's window. What has no choice has
 * no card here.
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

/** A preference beside the thobe: its group, what is chosen of it (null: nothing yet), and what it offers. */
export interface PrefButton { group: StyleGroupKey; groupLabel: string; part: StylePartKey; entry: CalloutEntry | null; options: readonly StyleOption[] }

/** Every preference of the parts offered, chosen or not. One the shop hid is there only while a value of it is chosen. */
export function usePrefButtons(values: object | null | undefined, parts: readonly StylePartKey[], styleRows?: readonly StyleOptionRow[], styleGroups?: readonly StyleGroupRow[]): PrefButton[] {
  const { t } = useTranslation();
  const { groups } = useStyleOptions(styleRows, styleGroups);
  const entries = useCalloutEntries(values, parts, styleRows, styleGroups);
  const offered = parts.join(',');
  return useMemo(() => groups.flatMap((g) => {
    const part = partOfGroup(g.key);
    const entry = entries.find((e) => e.group === g.key) ?? null;
    if (!part || !offered.split(',').includes(part) || (g.hidden && !entry)) return [];
    return [{ group: g.key, groupLabel: t(g.labelKey), part, entry, options: optionsWithStored(g, entry?.value) }];
  }), [groups, entries, offered, t]);
}

/** The drawing (children, `figureWidth` px wide, laid out left to right) with the cards' columns on both sides. */
export function StyleCalloutStage({ zones, figureWidth, children }: {
  zones: FigureStyleZones;
  figureWidth: number;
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
    return (
      <div data-callout-side={side} className="relative min-w-[150px] max-w-[220px] flex-1" style={{ height }}>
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
  };

  return (
    <div dir="ltr" data-style-callouts="beside" className="flex items-start justify-center" style={{ gap: CALLOUT.gutter }}>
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
