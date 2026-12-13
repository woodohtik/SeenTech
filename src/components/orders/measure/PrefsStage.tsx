import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import { useElementSize, type ElementSize } from '../../../lib/useElementSize';
import ThobeFigureArt from '../../measurements/ThobeFigureArt';
import { ZoneShapes, type FigureStyleZones } from '../../measurements/ThobeStyleZones';
import { useCalloutEntries } from '../../measurements/StyleCallouts';
import { STYLE_ANCHORS } from '../../measurements/figureStyleZones';
import { CARD, prefsPlan } from '../../measurements/compact/compactFit';
import { DRAWN } from '../../measurements/compact/CompactDrawing';
import { PartButtons, PrefArrows, PrefCards } from '../../measurements/compact/PrefCards';

/**
 * A piece's preferences on its page (seen-piece-measure-fit-screen-task.md,
 * phase 3; the founder's decision of 7 December stays): the thobe, drawn as
 * chosen, as tall as the room, and what is chosen on its right and its left --
 * a card for each one on its group's side at its part's height, an arrow from
 * its place on the thobe with its head on the card (the update of 8 December,
 * item ب-10). Nothing on another, nothing outside the
 * room (compactFit.prefsPlan); what a short room has no line for is behind
 * «+العدد تفضيلات», which opens the whole list.
 *
 * Pressing a part of the thobe or a card opens that part's window
 * (StylePartDialog); «عرض كل الخيارات» opens every group. The thobe itself is
 * the parts' buttons: the keyboard and a screen reader get each part as a
 * button of its own, seen when it has the focus.
 */
export function PrefsStage({ zones, onAll, title, actions, box: fixed }: {
  zones: FigureStyleZones;
  onAll: () => void;
  /** The heading in place of «تفضيلات هذي القطعة (العدد)» (the customer's page), and buttons before «عرض كل الخيارات». */
  title?: string;
  actions?: React.ReactNode;
  /** A given room instead of the stage's own (tests). */
  box?: ElementSize;
}) {
  const { t } = useTranslation();
  const stage = useRef<HTMLDivElement>(null);
  const room = useElementSize(stage, fixed, true);
  const entries = useCalloutEntries(zones.values, zones.parts, zones.styleRows, zones.styleGroups);
  const w = Math.floor(room.w);
  const h = Math.floor(room.h);
  const plan = w > 0 && h > 0 ? prefsPlan(w, h, entries.map((e) => ({ key: e.group, ...STYLE_ANCHORS[e.group] })), DRAWN.thobe) : null;
  const view = DRAWN.thobe;

  return (
    <>
      <div className="@container flex shrink-0 items-center gap-2">
        <h3 className="m-0 min-w-0 flex-1 truncate text-base font-extrabold text-content" data-prefs-count={entries.length}>{title ?? t('orders.line_page.prefs_count', { count: entries.length })}</h3>
        {actions}
        <button type="button" onClick={onAll} aria-haspopup="dialog" data-prefs-all=""
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand">
          <LayoutGrid size={18} aria-hidden="true" />
          {/* A narrow column has no room for the words beside the heading: the icon, with the same name for a screen reader. */}
          <span className="@max-[380px]:sr-only">{t('measurements.style_tap.show_all')}</span>
        </button>
      </div>
      <p className="m-0 shrink-0 truncate text-sm font-bold text-brand">{t('measurements.style_tap.hint')}</p>
      <div ref={stage} data-prefs-stage="" className="relative min-h-0 flex-1 overflow-hidden">
        <PartButtons zones={zones} />
        {plan && (
          <div dir="ltr" className="absolute inset-0">
            <div data-measure-thobe="" className="absolute" style={{ left: plan.thobe.x, top: plan.thobe.y, width: plan.thobe.w, height: plan.thobe.h }}>
              <ThobeFigureArt viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="absolute inset-0 h-full w-full" styleValues={zones.values}>
                <ZoneShapes parts={zones.parts} active={zones.active} onPick={zones.onPick} />
              </ThobeFigureArt>
            </div>
            <PrefArrows cards={plan.cards} width={w} height={h} />
            <PrefCards cards={plan.cards} width={plan.card} entries={entries} zones={zones} hidden={plan.hidden} onAll={onAll}
              more={plan.more ? { x: plan.more === 'R' ? w - plan.card : 0, y: h - CARD.h } : null} />
          </div>
        )}
      </div>
    </>
  );
}

export default PrefsStage;
