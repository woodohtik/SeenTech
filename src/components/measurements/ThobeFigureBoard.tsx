import React, { useMemo } from 'react';
import type { TemplateField } from '../../constants/measurementTemplate';
import ThobeFigureArt from './ThobeFigureArt';
import FigureDims from './FigureDims';
import FigureChip, { type FigureChipProps } from './FigureChip';
import { THOBE_VIEW, thobeFieldGeometry } from './figureGeometry';
import { chipSize, placeChips } from './figureLayout';

/**
 * The thobe with every measurement's box on its part (seen-figure-template-thobe-redesign-task.md,
 * phases 2 and 4): the drawing, the measuring lines, and the boxes placed by
 * figureLayout.placeChips (none on another; a box moved off its part gets a
 * dotted lead back to it). Laid out left to right (the places are the
 * drawing's), each box reading in the page's direction; the boxes in the
 * template's order in the page, so Tab and Enter go 1, 2, 3 ... whatever the
 * place. The figure view uses it to type in; read only, it is the paper
 * (the customer's details, the printed sheet).
 */
export interface BoardField {
  field: TemplateField;
  label: string;
  value: string;
  filled: boolean;
  hasNote?: boolean;
  missing?: boolean;
}

/** Priority in placeChips: the basic ones keep their places, a shop's own moves first. */
const priorityOf = (f: TemplateField) => (f.kind === 'builtin' ? (f.tier === 'basic' ? 0 : 1) : f.kind === 'library' ? 2 : 3);

export default function ThobeFigureBoard({ width, fields, activeKey = null, readOnly = false, emptyText, idPrefix, onPick, chipProps }: {
  /** The drawing's width in px (640 to 800 on a screen); its height follows 880:1000. */
  width: number;
  /** The measurements on the drawing, in the template's order. */
  fields: readonly BoardField[];
  activeKey?: string | null;
  readOnly?: boolean;
  /** Read only, an empty box: «—» (default), or '' on a blank paper to write in. */
  emptyText?: string;
  idPrefix: string;
  onPick?: (key: string) => void;
  chipProps?: (key: string) => Pick<FigureChipProps, 'inputRef' | 'onFocus' | 'onChange' | 'onBlur' | 'onKeyDown'>;
}) {
  const height = (width * THOBE_VIEW.h) / THOBE_VIEW.w;
  const scale = width / THOBE_VIEW.w;
  const placed = useMemo(() => placeChips(fields.flatMap((b) => {
    const g = thobeFieldGeometry(b.field);
    if (!g) return [];
    const size = chipSize(b.label);
    return [{ key: b.field.key, x: g.at.x * scale, y: g.at.y * scale, w: size.w, h: size.h, priority: priorityOf(b.field) }];
  }), { w: width, h: height }), [fields, scale, width, height]);
  const placeOf = new Map(placed.map((c) => [c.key, c]));

  return (
    <div className="relative mx-auto" dir="ltr" style={{ width, height }} data-figure-layout="wide">
      <ThobeFigureArt className="absolute inset-0 h-full w-full" dimmed={!!activeKey && !readOnly}>
        <FigureDims
          activeKey={activeKey}
          readOnly={readOnly}
          onPick={onPick}
          items={fields.flatMap((b) => {
            const g = thobeFieldGeometry(b.field);
            const c = placeOf.get(b.field.key);
            if (!g) return [];
            return [{ key: b.field.key, geometry: g, filled: b.filled, movedTo: c?.lead ? { x: c.x / scale, y: c.y / scale } : null }];
          })}
        />
      </ThobeFigureArt>
      {fields.map((b) => {
        const c = placeOf.get(b.field.key);
        if (!c) return null;
        return (
          <FigureChip
            key={b.field.key}
            fieldKey={b.field.key}
            inputId={`${idPrefix}-${b.field.key}`}
            slot={b.field.slot}
            label={b.label}
            x={c.x} y={c.y} w={c.w} h={c.h}
            value={b.value}
            filled={b.filled}
            required={b.field.required}
            missing={b.missing}
            hasNote={b.hasNote}
            readOnly={readOnly}
            emptyText={emptyText}
            {...(chipProps?.(b.field.key) ?? {})}
          />
        );
      })}
    </div>
  );
}
