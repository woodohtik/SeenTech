import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import { useElementSize, type ElementSize } from '../../../lib/useElementSize';
import ThobeFigureArt from '../../measurements/ThobeFigureArt';
import { partLabelKey, ZoneShapes, type FigureStyleZones } from '../../measurements/ThobeStyleZones';
import { useCalloutEntries } from '../../measurements/StyleCallouts';
import { STYLE_ANCHORS } from '../../measurements/figureStyleZones';
import { CARD, prefsPlan } from '../../measurements/compact/compactFit';
import { DRAWN } from '../../measurements/compact/CompactDrawing';

/**
 * A piece's preferences on its page (seen-piece-measure-fit-screen-task.md,
 * phase 3; the founder's decision of 7 December stays): the thobe, drawn as
 * chosen, as tall as the room, and what is chosen on its right and its left --
 * a card for each one on its group's side at its part's height, an arrow from
 * the card to its place on the thobe. Nothing on another, nothing outside the
 * room (compactFit.prefsPlan); what a short room has no line for is behind
 * «+العدد تفضيلات», which opens the whole list.
 *
 * Pressing a part of the thobe or a card opens that part's window
 * (StylePartDialog); «عرض كل الخيارات» opens every group. The thobe itself is
 * the parts' buttons: the keyboard and a screen reader get each part as a
 * button of its own, seen when it has the focus.
 */
export function PrefsStage({ zones, onAll, box: fixed }: {
  zones: FigureStyleZones;
  onAll: () => void;
  /** A given room instead of the stage's own (tests). */
  box?: ElementSize;
}) {
  const { t, i18n } = useTranslation();
  const stage = useRef<HTMLDivElement>(null);
  const room = useElementSize(stage, fixed, true);
  const entries = useCalloutEntries(zones.values, zones.parts, zones.styleRows, zones.styleGroups);
  const w = Math.floor(room.w);
  const h = Math.floor(room.h);
  const plan = w > 0 && h > 0 ? prefsPlan(w, h, entries.map((e) => ({ key: e.group, ...STYLE_ANCHORS[e.group] })), DRAWN.thobe) : null;
  const byGroup = new Map(entries.map((e) => [e.group as string, e]));
  const view = DRAWN.thobe;
  const at = (key: string) => {
    const a = STYLE_ANCHORS[key as keyof typeof STYLE_ANCHORS];
    return { x: plan!.thobe.x + (a.x - view.x) * plan!.scale, y: plan!.thobe.y + (a.y - view.y) * plan!.scale };
  };

  return (
    <>
      <div className="@container flex shrink-0 items-center gap-2">
        <h3 className="m-0 min-w-0 flex-1 truncate text-base font-extrabold text-content" data-prefs-count={entries.length}>{t('orders.line_page.prefs_count', { count: entries.length })}</h3>
        <button type="button" onClick={onAll} aria-haspopup="dialog" data-prefs-all=""
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
          <LayoutGrid size={18} aria-hidden="true" />
          {/* A narrow column has no room for the words beside the heading: the icon, with the same name for a screen reader. */}
          <span className="@max-[380px]:sr-only">{t('measurements.style_tap.show_all')}</span>
        </button>
      </div>
      <p className="m-0 shrink-0 truncate text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>
      <div ref={stage} data-prefs-stage="" className="relative min-h-0 flex-1 overflow-hidden">
        {/* The parts for the keyboard and a screen reader: the thobe's areas take the mouse and the finger. */}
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
        {plan && (
          <div dir="ltr" className="absolute inset-0">
            <div data-measure-thobe="" className="absolute" style={{ left: plan.thobe.x, top: plan.thobe.y, width: plan.thobe.w, height: plan.thobe.h }}>
              <ThobeFigureArt viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="absolute inset-0 h-full w-full" styleValues={zones.values}>
                <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />
              </ThobeFigureArt>
            </div>
            <svg className="pointer-events-none absolute inset-0 fill-brand stroke-brand" width={w} height={h} aria-hidden="true" data-prefs-arrows="">
              {plan.cards.map((c) => {
                const a = at(c.key);
                // From the card's edge: a short level run, then a slanted one to the option's place on the thobe.
                const ex = c.side === 'R' ? c.x : c.x + plan.card;
                const ey = c.y + CARD.h / 2;
                const mx = c.side === 'R' ? ex - CARD.run : ex + CARD.run;
                return (
                  <g key={c.key} data-prefs-arrow={c.key}>
                    <path d={`M${ex},${ey}L${mx},${ey}L${a.x},${a.y}`} fill="none" strokeWidth={1.4} strokeOpacity={0.75} strokeLinejoin="round" />
                    <circle cx={a.x} cy={a.y} r={3.5} stroke="none" />
                  </g>
                );
              })}
            </svg>
            {plan.cards.map((c) => {
              const e = byGroup.get(c.key)!;
              return (
                // 44px on a finger's screen too: the cards' places are counted with that height.
                <button key={c.key} type="button" data-callout={c.key} data-callout-side={c.side} data-touch-ok="" dir={i18n.dir()} onClick={() => zones.onPick(e.part)}
                  aria-haspopup="dialog" aria-controls={zones.panelId} title={`${e.groupLabel}: ${e.label}`}
                  className="absolute flex flex-col justify-center border border-border bg-surface px-2 text-start shadow-sm hover:border-brand focus-visible:outline-2 focus-visible:outline-brand"
                  style={{ left: c.x, top: c.y, width: plan.card, height: CARD.h }}>
                  <span data-fit-small="" className="block w-full truncate text-xs leading-4 text-content-muted">{e.groupLabel}</span>
                  <span className="block w-full truncate text-sm font-bold leading-[18px] text-content">{e.label}</span>
                </button>
              );
            })}
            {plan.more && (
              <button type="button" onClick={onAll} aria-haspopup="dialog" data-prefs-more="" data-touch-ok="" dir={i18n.dir()}
                className="absolute bottom-0 truncate border border-border bg-surface px-1 text-sm font-bold text-brand hover:border-brand"
                style={{ [plan.more === 'R' ? 'right' : 'left']: 0, width: plan.card, height: CARD.h }}>
                {t('orders.fit.more_prefs', { count: plan.hidden })}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export default PrefsStage;
