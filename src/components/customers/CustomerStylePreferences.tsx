import React from 'react';
import { useDirection } from '../../lib/direction';
import { stylePrefsOf } from '../../utils/customerStylePrefs';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { styleOptionLabel, type StyleGroupKey } from '../../constants/styleOptions';

/**
 * The profile's "design preferences" (seen-merchant-trial-test-2026-11-26.md,
 * phase 2 item 3): read from the same place the order form fills from -- the
 * customer's saved style fields -- not the old `styles` (neck shape, sleeve),
 * which said "no pocket" while the chart above showed a visible one.
 * Collar, cuff, pocket, chest and shoulder are in the style cards above;
 * these are the rest. Names from the shop's options
 * (seen-measurement-templates-task.md, phase 5): an old value by itself.
 */
export const PREFERENCE_GROUPS: readonly StyleGroupKey[] = ['cuttingType', 'collarPadding', 'closureType', 'closureVisibility'];

export function CustomerStylePreferences({ measurements }: { measurements: Record<string, unknown> | null | undefined }) {
  const { t } = useDirection();
  const { groups } = useStyleOptions();
  const prefs = stylePrefsOf(measurements) as Record<string, string | undefined>;
  return (
    <div className="grid grid-cols-1 main-640:grid-cols-2 main-900:grid-cols-4 gap-3 main-640:gap-4">
      {PREFERENCE_GROUPS.map((key) => {
        const group = groups.find((g) => g.key === key)!;
        const value = prefs[key];
        return (
          <div key={key} className="bg-surface-muted p-4 rounded-xl main-640:rounded-2xl border border-border">
            <span className="text-sm text-content-muted font-bold block mb-1">{t(group.labelKey)}</span>
            <span className="text-sm font-bold text-content">
              {value ? styleOptionLabel(key, value, groups, t) : t('orders.not_specified')}
            </span>
          </div>
        );
      })}
    </div>
  );
}
