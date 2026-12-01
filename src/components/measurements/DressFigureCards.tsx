import React from 'react';
import type { TemplateField } from '../../constants/measurementTemplate';
import DressArt from './DressArt';
import { stackCards } from './figureLayout';

/**
 * The dress's figure view on a wide screen (seen-measurement-templates-task.md,
 * phase 4b): the drawing in the middle, the cards on either side, each level
 * with its part and a thin line to it (figureLayout.stackCards). Moved as it
 * was out of MeasurementFigureForm: the thobe now writes on the drawing
 * itself (seen-figure-template-thobe-redesign-task.md); the dress keeps this
 * until its own task (question 2).
 */
const CARD_W = 208;
const CARD_H = 104;
const LINE_GAP = 28;

export default function DressFigureCards({ width, onFigure, atOf, activeKey, card }: {
  width: number;
  onFigure: readonly TemplateField[];
  atOf: (f: TemplateField) => { x: number; y: number } | null;
  activeKey: string | null;
  card: (f: TemplateField, style: React.CSSProperties, extraClass: string) => React.ReactNode;
}) {
  const view = { w: 100, h: 100 };
  const dw = Math.max(240, Math.min(380, width - 2 * (CARD_W + LINE_GAP)));
  const dh = (dw * view.h) / view.w;
  const scale = dw / view.w;
  const sideOf = (f: TemplateField) => (atOf(f)!.x < view.w / 2 ? 'left' : 'right');
  const placedOn = (side: 'left' | 'right') =>
    stackCards(onFigure.filter((f) => sideOf(f) === side).map((f) => ({ key: f.key, target: atOf(f)!.y * scale })), CARD_H, 8);
  const left = placedOn('left');
  const right = placedOn('right');
  const topOf = new Map([...left, ...right].map((p) => [p.key, p.top]));
  const height = Math.max(dh, ...[...left, ...right].map((p) => p.top + CARD_H));
  const drawingX = CARD_W + LINE_GAP;
  const total = drawingX * 2 + dw;
  return (
    // Placed by the drawing's own left and right; each card reads in the page's direction.
    <div className="relative mx-auto" style={{ width: total, height }} dir="ltr" data-figure-layout="wide">
      <div className="absolute" style={{ left: drawingX, top: 0, width: dw, height: dh }}>
        <svg viewBox="0 0 100 100" width={dw} height={dh} className="text-content-muted" aria-hidden="true"><DressArt /></svg>
      </div>
      <svg className="pointer-events-none absolute inset-0" width={total} height={height} aria-hidden="true">
        {onFigure.map((f) => {
          const at = atOf(f)!;
          const isLeft = sideOf(f) === 'left';
          const y = (topOf.get(f.key) ?? 0) + CARD_H / 2;
          return (
            <g key={f.key}>
              <line x1={isLeft ? CARD_W : drawingX + dw + LINE_GAP} y1={y} x2={drawingX + at.x * scale} y2={at.y * scale}
                stroke={activeKey === f.key ? '#0F6E96' : '#94a3b8'} strokeWidth={activeKey === f.key ? 1.5 : 1} />
              <circle cx={drawingX + at.x * scale} cy={at.y * scale} r={3} fill={activeKey === f.key ? '#0F6E96' : '#64748b'} />
            </g>
          );
        })}
      </svg>
      {/* The DOM keeps the template's order (Tab and Enter), whatever the side. */}
      {onFigure.map((f) => card(f, {
        position: 'absolute', left: sideOf(f) === 'left' ? 0 : drawingX + dw + LINE_GAP, top: topOf.get(f.key) ?? 0,
        width: CARD_W, height: CARD_H,
      }, 'overflow-visible'))}
    </div>
  );
}
