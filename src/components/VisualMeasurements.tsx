import React from 'react';
import { cn } from '../lib/utils';
import { useDirection } from '../lib/direction';
import { useStyleOptions } from '../hooks/useStyleOptions';
import { isUnsetStyleValue, STYLE_PARTS, type StyleGroup, type StyleGroupKey, type StyleGroupRow, type StyleOption, type StyleOptionRow } from '../constants/styleOptions';
import { StyleDrawing } from './measurements/styleDrawings';

interface VisualMeasurementsProps {
  /** The customer's or the order line's style fields (collarType, closureType ...). */
  values: object;
  onChange: (field: string, value: any) => void;
  readOnly?: boolean;
  /** The customer's link: the shop's options it received (nothing is read there). */
  styleRows?: readonly StyleOptionRow[];
  /** The customer's link: the groups the shop hid, received with the options. */
  styleGroups?: readonly StyleGroupRow[];
  /**
   * The stored values of the line or customer being edited: a group the shop
   * hid that has one here still shows, marked «مخفية» -- editing an old order
   * doesn't hide its value. A new order or customer passes none (the form's
   * pre-filled defaults are not stored values).
   */
  saved?: object | null;
  /** Drawn above the groups -- and left out with them when no group is offered. */
  heading?: React.ReactNode;
  /**
   * The customer page (seen-customer-page-style-prefs-home-tab-task.md, phase
   * 2): the groups under the five parts of the thobe, each with its heading,
   * laid out by the box's own width (it sits in a narrow column). The default
   * is the one grid of the order page and the customer's link.
   */
  layout?: 'grid' | 'parts';
  /** Pressing the chosen option takes it back (the customer's preferences are optional). */
  clearable?: boolean;
  /** Only these groups (one part of the thobe, seen-thobe-tap-style-prefs-task.md); every group when absent. */
  only?: readonly StyleGroupKey[];
}

// One look for every choice in the form, compact (three to a row on a phone):
// the cards with a tick and the filled buttons were two styles side by side
// (seen-merchant-trial-test-2026-11-26.md, phase 4).
const OPTION_BASE = "flex flex-col items-center justify-center gap-1.5 min-h-[104px] min-w-0 px-2 py-2.5 rounded-xl border-2 font-bold text-sm text-center leading-tight transition-all";
const OPTION_ON = "border-brand bg-brand text-white shadow-md shadow-brand/20";
const OPTION_OFF = "border-border bg-surface text-content hover:border-brand/30";

/**
 * The tailoring options (seen-measurement-templates-task.md, phase 5): every
 * group of the task's table, from data -- the shop's order, its hidden ones
 * left out, its own with their picture -- each option with its drawing.
 * A stored value no longer offered (hidden, or from before) still shows,
 * chosen, by its name.
 */
export default function VisualMeasurements({ values, onChange, readOnly, styleRows, styleGroups, saved, heading, layout = 'grid', clearable, only }: VisualMeasurementsProps) {
  const { t, dir } = useDirection();
  const { groups } = useStyleOptions(styleRows, styleGroups);
  const current = values as Record<string, unknown>;
  const stored = (saved || {}) as Record<string, unknown>;
  const hasStored = (key: string) => typeof stored[key] === 'string' && stored[key] !== '' && !isUnsetStyleValue(key, stored[key]);
  // The groups the shop offers, and a hidden one only where a value is stored
  // (seen-splash-pickers-style-groups-google-signup-task.md, phase 4).
  const shown = groups.filter((g) => (!g.hidden || hasStored(g.key)) && (!only || only.includes(g.key)));
  if (shown.length === 0) return null;

  const optionsOf = (g: StyleGroup): StyleOption[] => {
    const value = current[g.key];
    if (typeof value !== 'string' || !value || isUnsetStyleValue(g.key, value) || g.options.some((o) => o.id === value)) return g.options;
    const known = g.all.find((o) => o.id === value);
    return [...g.options, known ?? { id: value, kind: 'custom', label: value, imageUrl: null, hidden: true }];
  };

  const parts = layout === 'parts';
  const renderGroup = (g: StyleGroup) => {
    const titleId = `style-group-${g.key}`;
    const Title = parts ? 'h4' : 'h3';
    return (
      <div key={g.key} role="group" aria-labelledby={titleId} className={parts ? '@container/grp space-y-4 min-w-0' : 'space-y-4'}>
        <Title id={titleId} className="text-sm font-black text-content flex items-center gap-2">
          <div className="w-1.5 h-4 bg-brand rounded-full" />
          {t(g.labelKey)}
          {g.hidden && (
            <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-surface-muted text-content-muted border border-border">{t('measurements.style_group_hidden')}</span>
          )}
        </Title>
        <div className={parts ? 'grid grid-cols-3 @min-[20rem]/grp:grid-cols-4 gap-2' : 'grid grid-cols-3 sm:grid-cols-4 gap-2'}>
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
                onClick={() => onChange(g.key, clearable && isSelected ? '' : opt.id)}
                className={cn(OPTION_BASE, isSelected ? OPTION_ON : OPTION_OFF)}
              >
                <StyleDrawing group={g.key} option={opt} size={56} />
                <span aria-hidden="true" className="break-words">{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // One part's groups (the panel beside the thobe): one under another, no box of their own.
  const box = only ? (
    <div className="space-y-6" dir={dir}>{shown.map(renderGroup)}</div>
  ) : parts ? (
    // Five parts, each a row of its groups: by the box's width, one, two or three groups to a row.
    <div className="@container space-y-6" dir={dir}>
      {STYLE_PARTS.map((p) => {
        const inPart = p.groups.map((key) => shown.find((g) => g.key === key)).filter((g): g is StyleGroup => !!g);
        if (inPart.length === 0) return null;
        const partId = `style-part-${p.key}`;
        return (
          <section key={p.key} aria-labelledby={partId} className="space-y-4">
            <h3 id={partId} className="text-base font-bold text-content leading-6">{t(p.labelKey)}</h3>
            <div className="grid grid-cols-1 @min-[34rem]:grid-cols-2 @min-[62rem]:grid-cols-3 gap-6 @min-[34rem]:gap-8">
              {inPart.map(renderGroup)}
            </div>
          </section>
        );
      })}
    </div>
  ) : (
    // @container: three groups to a row when the box is 992px or wider (seen-order-page-no-scroll-task.md).
    <div className="@container p-4 md:p-6 bg-surface rounded-2xl border border-border shadow-sm" dir={dir}>
      <div className="grid grid-cols-1 md:grid-cols-2 @min-[62rem]:grid-cols-3 gap-6 md:gap-8">
        {shown.map(renderGroup)}
      </div>
    </div>
  );
  return heading ? <>{heading}{box}</> : box;
}
