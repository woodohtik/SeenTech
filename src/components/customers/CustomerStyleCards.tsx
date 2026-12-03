import React from 'react';
import { Info } from 'lucide-react';
import { useDirection } from '../../lib/direction';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { isUnsetStyleValue, styleOptionLabel, type StyleOptionRow } from '../../constants/styleOptions';
import { StyleDrawing } from '../measurements/styleDrawings';
import { PREFERENCE_GROUPS } from './CustomerStylePreferences';

/**
 * The customer's chosen collar, cuff, pocket, chest, shoulder and the new
 * groups (seen-measurement-templates-task.md, phase 5): a card each, with the
 * option's drawing (or the shop's picture) and its name; the cut, padding and
 * closure are in the preferences row below.
 */
export function CustomerStyleCards({ measurements, styleRows }: {
  measurements: object | null | undefined;
  /** Given rows instead of the shop's (tests). */
  styleRows?: readonly StyleOptionRow[];
}) {
  const { t } = useDirection();
  const { groups } = useStyleOptions(styleRows);
  const values = (measurements || {}) as Record<string, unknown>;
  return (
    <ul className="grid grid-cols-2 main-720:grid-cols-3 main-900:grid-cols-5 gap-3 main-640:gap-4">
      {groups.filter((g) => !PREFERENCE_GROUPS.includes(g.key)).map((g) => {
        const value = typeof values[g.key] === 'string' && values[g.key] && !isUnsetStyleValue(g.key, values[g.key]) ? String(values[g.key]) : '';
        const option = g.all.find((o) => o.id === value) ?? { id: value, imageUrl: null };
        return (
          <li key={g.key} className="bg-surface p-3 main-640:p-4 rounded-2xl main-640:rounded-3xl border border-border flex flex-col items-center text-center shadow-sm">
            <div className="w-16 h-16 main-640:w-[72px] main-640:h-[72px] bg-brand/5 text-brand rounded-xl main-640:rounded-2xl flex items-center justify-center mb-2 main-640:mb-3 shadow-inner">
              {value ? <StyleDrawing group={g.key} option={option} size={48} /> : <Info size={20} className="opacity-20 main-640:w-6 main-640:h-6" />}
            </div>
            <p className="text-sm text-brand/60 font-black mb-1">{t(g.labelKey)}</p>
            <p className="text-sm font-black text-content w-full break-words">
              {value ? styleOptionLabel(g.key, value, groups, t) : t('orders.not_specified')}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
