import React from 'react';
import { cn } from '../lib/utils';
import { useDirection } from '../lib/direction';
import { useStyleOptions } from '../hooks/useStyleOptions';
import { isUnsetStyleValue, type StyleGroup, type StyleOption, type StyleOptionRow } from '../constants/styleOptions';
import { StyleDrawing } from './measurements/styleDrawings';

interface VisualMeasurementsProps {
  /** The customer's or the order line's style fields (collarType, closureType ...). */
  values: object;
  onChange: (field: string, value: any) => void;
  readOnly?: boolean;
  /** The customer's link: the shop's options it received (nothing is read there). */
  styleRows?: readonly StyleOptionRow[];
}

// One look for every choice in the form, compact (three to a row on a phone):
// the cards with a tick and the filled buttons were two styles side by side
// (seen-merchant-trial-test-2026-11-26.md, phase 4).
const OPTION_BASE = "flex flex-col items-center justify-center gap-1 min-h-11 px-2 py-2.5 rounded-xl border-2 font-bold text-sm text-center leading-tight transition-all";
const OPTION_ON = "border-brand bg-brand text-white shadow-md shadow-brand/20";
const OPTION_OFF = "border-border bg-surface text-content-muted hover:border-brand/30";

/**
 * The tailoring options (seen-measurement-templates-task.md, phase 5): every
 * group of the task's table, from data -- the shop's order, its hidden ones
 * left out, its own with their picture -- each option with its drawing.
 * A stored value no longer offered (hidden, or from before) still shows,
 * chosen, by its name.
 */
export default function VisualMeasurements({ values, onChange, readOnly, styleRows }: VisualMeasurementsProps) {
  const { t, dir } = useDirection();
  const { groups } = useStyleOptions(styleRows);
  const current = values as Record<string, unknown>;

  const optionsOf = (g: StyleGroup): StyleOption[] => {
    const value = current[g.key];
    if (typeof value !== 'string' || !value || isUnsetStyleValue(g.key, value) || g.options.some((o) => o.id === value)) return g.options;
    const known = g.all.find((o) => o.id === value);
    return [...g.options, known ?? { id: value, kind: 'custom', label: value, imageUrl: null, hidden: true }];
  };

  return (
    <div className="p-4 md:p-6 bg-surface rounded-2xl border border-border shadow-sm" dir={dir}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
        {groups.map((g) => {
          const titleId = `style-group-${g.key}`;
          return (
            <div key={g.key} role="group" aria-labelledby={titleId} className="space-y-4">
              <h3 id={titleId} className="text-sm font-black text-content flex items-center gap-2">
                <div className="w-1.5 h-4 bg-brand rounded-full" />
                {t(g.labelKey)}
              </h3>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {optionsOf(g).map((opt) => {
                  const isSelected = current[g.key] === opt.id;
                  const label = opt.label ?? t(opt.labelKey!);
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      disabled={readOnly}
                      aria-pressed={isSelected}
                      aria-label={label}
                      onClick={() => onChange(g.key, opt.id)}
                      className={cn(OPTION_BASE, isSelected ? OPTION_ON : OPTION_OFF)}
                    >
                      <StyleDrawing group={g.key} option={opt} size={28} />
                      <span aria-hidden="true" className="break-words">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
