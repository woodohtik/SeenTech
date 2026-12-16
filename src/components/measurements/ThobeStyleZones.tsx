import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Scissors } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { isUnsetStyleValue, STYLE_PARTS, type StyleGroupKey, type StyleGroupRow, type StyleOptionRow } from '../../constants/styleOptions';
import { STYLE_ZONES, type StylePartKey } from './figureStyleZones';

/**
 * The thobe's parts to press (seen-thobe-tap-style-prefs-task.md, phase 1).
 * ZoneShapes go inside ThobeFigureArt, under the measuring lines: clear,
 * tinted on hover and when open -- for the mouse and the finger. ZoneMarks
 * are real buttons over the drawing (44x44, each with its part's name and
 * how many of its options are chosen): the keyboard's and the screen
 * reader's way in. A part whose groups the shop hid has neither. Pressing
 * one opens the part's window (StylePartDialog).
 */

export interface StylePartsState {
  /** The parts offered, in STYLE_PARTS's order. */
  parts: StylePartKey[];
  /** How many of each part's groups have a value chosen. */
  counts: Record<string, number>;
}

/** The parts the shop offers (a group it hid still counts where a value is stored) and what is chosen in each. */
export function useStyleParts(values: object, opts: { styleRows?: readonly StyleOptionRow[]; styleGroups?: readonly StyleGroupRow[]; saved?: object | null } = {}): StylePartsState {
  const { groups } = useStyleOptions(opts.styleRows, opts.styleGroups);
  // Keyed on the chosen values, not the object: the order form's line is
  // react-hook-form's own, changed in place by setValue.
  const key = STYLE_PARTS.flatMap((p) => p.groups.map((g) => String((values as Record<string, unknown>)[g] ?? ''))).join('|');
  return useMemo(() => {
    const v = values as Record<string, unknown>;
    const stored = (opts.saved || {}) as Record<string, unknown>;
    const chosen = (src: Record<string, unknown>, key: string) => typeof src[key] === 'string' && src[key] !== '' && !isUnsetStyleValue(key, src[key]);
    const offered = new Set(groups.filter((g) => !g.hidden || chosen(stored, g.key)).map((g) => g.key as string));
    const parts: StylePartKey[] = [];
    const counts: Record<string, number> = {};
    for (const p of STYLE_PARTS) {
      if (!p.groups.some((g) => offered.has(g))) continue;
      parts.push(p.key as StylePartKey);
      counts[p.key] = p.groups.filter((g) => chosen(v, g)).length;
    }
    return { parts, counts };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- values is read through key
  }, [groups, key, opts.saved]);
}

export const partLabelKey = (part: string) => STYLE_PARTS.find((p) => p.key === part)?.labelKey ?? part;

/** The areas, drawn inside ThobeFigureArt (canvas coordinates). */
export function ZoneShapes({ parts, active, onPick }: { parts: readonly StylePartKey[]; active: StylePartKey | null; onPick: (part: StylePartKey) => void }) {
  return (
    <g data-style-zones="">
      {STYLE_ZONES.filter((z) => parts.includes(z.part)).map((z) => (
        <g
          key={z.part}
          data-zone={z.part}
          onClick={() => onPick(z.part)}
          className={cn(
            'cursor-pointer fill-brand stroke-brand [stroke-width:3] transition-[fill-opacity,stroke-opacity] duration-150 motion-reduce:transition-none',
            active === z.part ? '[fill-opacity:0.18] [stroke-opacity:0.9]' : '[fill-opacity:0] [stroke-opacity:0] hover:[fill-opacity:0.1] hover:[stroke-opacity:0.35]',
          )}
          style={{ pointerEvents: 'all', strokeLinejoin: 'round' }}
        >
          {z.shapes.map((s, i) => s.kind === 'rect'
            ? <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} />
            : <path key={i} d={s.d} />)}
        </g>
      ))}
    </g>
  );
}

/** The marks, over a drawing `width` px wide (its box is position: relative, laid out left to right). */
export function ZoneMarks({ parts, active, counts, width, panelId, onPick, markRef, positions }: {
  parts: readonly StylePartKey[];
  active: StylePartKey | null;
  counts: Record<string, number>;
  width: number;
  panelId: string;
  onPick: (part: StylePartKey) => void;
  markRef?: (part: StylePartKey, el: HTMLButtonElement | null) => void;
  /** Where each mark goes instead (px), when it was spread with other buttons (the phone's numbers). */
  positions?: Partial<Record<StylePartKey, { x: number; y: number }>>;
}) {
  const { t } = useTranslation();
  const scale = width / 880;
  return (
    <>
      {STYLE_ZONES.filter((z) => parts.includes(z.part)).map((z) => {
        const n = counts[z.part] ?? 0;
        const title = t('measurements.style_tap.part_title', { part: t(partLabelKey(z.part)) });
        const on = active === z.part;
        return (
          <button
            key={z.part}
            type="button"
            ref={(el) => markRef?.(z.part, el)}
            data-mark={z.part}
            onClick={() => onPick(z.part)}
            aria-label={n ? `${title}، ${t('measurements.style_tap.mark_count', { count: n })}` : title}
            aria-haspopup="dialog"
            aria-expanded={on}
            aria-controls={panelId}
            className="group absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 grid place-items-center rounded-full focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
            style={{ left: positions?.[z.part]?.x ?? z.mark.x * scale, top: positions?.[z.part]?.y ?? z.mark.y * scale }}
          >
            <span aria-hidden="true" className={cn(
              'w-[30px] h-[30px] rounded-full border-2 border-brand grid place-items-center shadow-sm transition-colors motion-reduce:transition-none',
              on ? 'bg-brand text-white' : 'bg-surface text-brand group-hover:bg-brand/10',
            )}>
              <Scissors size={16} />
            </span>
            {n > 0 && (
              <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-content text-surface text-sm font-black leading-5 text-center">{n}</span>
            )}
          </button>
        );
      })}
    </>
  );
}

/**
 * The parts on a measurement drawing (the customer page, phase 3): what is
 * chosen (drawn), the parts offered and their counts, the open one, and what
 * pressing one does. Passed through MeasurementSelector to the thobe views.
 */
export interface FigureStyleZones extends StylePartsState {
  values: object;
  active: StylePartKey | null;
  /** The id of the window a mark opens (aria-controls). */
  panelId: string;
  onPick: (part: StylePartKey) => void;
  markRef?: (part: StylePartKey, el: HTMLButtonElement | null) => void;
  /** Given rows instead of the shop's (the customer's link, tests): the chosen options' names and drawings. */
  styleRows?: readonly StyleOptionRow[];
  styleGroups?: readonly StyleGroupRow[];
  /** Takes an option of one group from its button's list ('' : none); left out: the buttons only show (read only). */
  onChoose?: (group: StyleGroupKey, value: string) => void;
}
