import React from 'react';
import type { FigureGeometry, Pt } from './figureGeometry';

/**
 * The measuring lines on the thobe (seen-figure-template-thobe-redesign-task.md,
 * design: «خط القياس»): drawn inside ThobeFigureArt on its 880x1000 canvas.
 * Each a thin line with two end ticks, like a technical drawing's dimension;
 * the collar's arc only while one of the two neck widths is active; a dotted
 * lead from a box beside its part (the cuff), or from a box moved off its
 * point. Empty, filled, active (blue, 2.6, a 14% band), the rest fading to
 * 35% while one is active; read only, all one colour. A wide transparent
 * stroke on each line picks its measurement.
 */
export interface DimItem {
  key: string;
  geometry: FigureGeometry;
  filled: boolean;
  /** Where its box ended up when moved off its place (figureLayout.placeChips), on the 880x1000 canvas. */
  movedTo?: Pt | null;
}

const EMPTY = 'var(--seen-neutral-500, #82888F)';
const FILLED = 'var(--seen-neutral-600, #686E74)';
const BLUE = 'var(--seen-blue-600, #0F6E96)';
const READ = 'var(--seen-neutral-500, #82888F)';

const tickPath = (a: Pt, b: Pt) => {
  const dx = b.x - a.x; const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 7; const ny = (dx / len) * 7;
  const at = (p: Pt) => `M${p.x - nx},${p.y - ny}L${p.x + nx},${p.y + ny}`;
  return `${at(a)}${at(b)}`;
};

export default function FigureDims({ items, activeKey, readOnly = false, showLeads = true, onPick }: {
  items: readonly DimItem[];
  activeKey: string | null;
  readOnly?: boolean;
  /** Off on a phone: the numbers sit on their parts. */
  showLeads?: boolean;
  onPick?: (key: string) => void;
}) {
  const anyActive = !!activeKey && !readOnly;
  return (
    <g data-figure-dims="" fill="none" strokeLinecap="round">
      {items.map(({ key, geometry: g, filled, movedTo }) => {
        const on = !readOnly && activeKey === key;
        const color = readOnly ? READ : on ? BLUE : filled ? FILLED : EMPTY;
        const style: React.CSSProperties = {
          stroke: color, strokeWidth: on ? 2.6 : 1.4,
          opacity: anyActive && !on ? 0.35 : 1,
        };
        const line = g.line ? `M${g.line[0].x},${g.line[0].y}L${g.line[1].x},${g.line[1].y}` : null;
        const point = g.point ?? null;
        const pick = onPick && !readOnly ? () => onPick(key) : undefined;
        return (
          <g key={key} data-dim={key} data-dim-on={on || undefined} style={style}
            className="transition-[stroke,opacity] duration-150 motion-reduce:transition-none">
            {on && line && <path d={line} style={{ stroke: BLUE, strokeWidth: 16, opacity: 0.14 }} />}
            {on && g.arc && <path d={g.arc} style={{ stroke: BLUE, strokeWidth: 16, opacity: 0.14 }} />}
            {line && <path d={line} />}
            {line && <path d={tickPath(g.line![0], g.line![1])} />}
            {g.arc && on && <path d={g.arc} />}
            {point && <circle cx={point.x} cy={point.y} r={on ? 5 : 3.5} style={{ fill: color, stroke: 'none' }} />}
            {showLeads && g.lead && <path d={`M${g.lead[0].x},${g.lead[0].y}L${g.lead[1].x},${g.lead[1].y}`} strokeDasharray="2 5" />}
            {showLeads && movedTo && (point || g.line) && (
              <path d={`M${(point ?? midpoint(g.line!)).x},${(point ?? midpoint(g.line!)).y}L${movedTo.x},${movedTo.y}`} strokeDasharray="2 5" />
            )}
            {pick && (line || g.arc || point) && (
              // A wide, clear stroke over the line: pressing it picks the measurement.
              <path d={line ?? g.arc ?? `M${point!.x - 1},${point!.y}L${point!.x + 1},${point!.y}`} onClick={pick}
                style={{ stroke: 'transparent', strokeWidth: 18, pointerEvents: 'stroke', cursor: 'pointer', opacity: 1 }} />
            )}
          </g>
        );
      })}
    </g>
  );
}

const midpoint = (l: [Pt, Pt]): Pt => ({ x: (l[0].x + l[1].x) / 2, y: (l[0].y + l[1].y) / 2 });
