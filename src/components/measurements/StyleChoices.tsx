import React from 'react';
import { useDirection } from '../../lib/direction';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { styleEntries, type StyleGroupKey, type StyleOptionRow } from '../../constants/styleOptions';
import { StyleDrawing } from './styleDrawings';

/**
 * The tailoring options chosen on an order line or a customer
 * (seen-measurement-templates-task.md, phase 5): each with its drawing, its
 * group and its name -- the shop's own by theirs, an old value by itself.
 * With `onPick`, each one is a button (the customer page: it opens the
 * window of its part of the thobe).
 */
const CHIP = 'flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2 py-1 text-sm font-bold text-content';

export default function StyleChoices({ values, only, styleRows, className, onPick }: {
  values: object | null | undefined;
  only?: readonly StyleGroupKey[];
  /** Given rows instead of the shop's (tests). */
  styleRows?: readonly StyleOptionRow[];
  className?: string;
  onPick?: (group: StyleGroupKey) => void;
}) {
  const { t } = useDirection();
  const { groups } = useStyleOptions(styleRows);
  const entries = styleEntries(values, groups, t, only);
  if (!entries.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className ?? ''}`}>
      {entries.map((e) => {
        const body = (
          <>
            <StyleDrawing group={e.group} option={e.option} size={32} className="shrink-0 text-brand" />
            <span><span className="text-content-muted">{e.groupLabel}:</span> {e.label}</span>
          </>
        );
        return onPick ? (
          <li key={e.group}>
            <button type="button" data-style-choice={e.group} onClick={() => onPick(e.group)} aria-haspopup="dialog"
              className={`${CHIP} min-h-11 text-start hover:border-brand`}>
              {body}
            </button>
          </li>
        ) : <li key={e.group} className={CHIP}>{body}</li>;
      })}
    </ul>
  );
}
