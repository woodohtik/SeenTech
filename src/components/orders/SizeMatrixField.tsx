import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Grid3x3 } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { matrixMeters, matrixTotal, sizesFor, withSizes, type SizeCell, type SizeSystem } from '../../utils/sizeMatrix';

export interface SizeSettings { system: SizeSystem; custom: string[]; metersPerSize: Record<string, number> }
export const DEFAULT_SIZE_SETTINGS: SizeSettings = { system: 'letters', custom: [], metersPerSize: {} };

/** The shop's size system and metres per size (size_settings), else letters. */
export function useSizeSettings(tenantId: string | null | undefined, enabled = true): { settings: SizeSettings; reload: () => void } {
  const [settings, setSettings] = useState<SizeSettings>(DEFAULT_SIZE_SETTINGS);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!tenantId || !enabled) return;
    let live = true;
    supabase.from('size_settings').select('system, custom_sizes, meters_per_size').eq('tenant_id', tenantId).maybeSingle()
      .then(({ data, error }) => {
        if (!live || error || !data) return;
        setSettings({ system: (data.system || 'letters') as SizeSystem, custom: (data.custom_sizes || []) as string[], metersPerSize: (data.meters_per_size || {}) as Record<string, number> });
      });
    return () => { live = false; };
  }, [tenantId, enabled, tick]);
  return { settings, reload: () => setTick((n) => n + 1) };
}

/**
 * A specialty line's size matrix (seen-open-verticals-task.md, wave 3,
 * item 3): how many of each size and the metres one piece of it takes. The
 * total becomes the line's pieces, and qty x metres its cloth.
 */
export function SizeMatrixField({ index, value, settings, onChange }: {
  index: number;
  value: SizeCell[] | null | undefined;
  settings: SizeSettings;
  onChange: (matrix: SizeCell[], total: number, meters: number) => void;
}) {
  const { t } = useTranslation();
  const sizes = sizesFor({ system: settings.system, custom: settings.custom });
  const cells = withSizes(sizes, value, settings.metersPerSize);
  const [showMeters, setShowMeters] = useState(false);
  const set = (i: number, patch: Partial<SizeCell>) => {
    const next = cells.map((c, j) => (j === i ? { ...c, ...patch } : c));
    onChange(next, matrixTotal(next), matrixMeters(next));
  };
  const total = matrixTotal(cells);
  const meters = matrixMeters(cells);
  const cell = 'w-full h-12 px-1 rounded-xl border border-border bg-surface text-center font-bold text-content tabular-nums';

  return (
    <div className="main-720:col-span-4 mt-2 p-4 rounded-2xl border border-brand/20 bg-brand/5 space-y-3" data-testid="size-matrix">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-black text-content flex items-center gap-2"><Grid3x3 size={16} className="text-brand" aria-hidden="true" />{t('orders.sizes.title')}</h5>
        <label className="flex items-center gap-2 min-h-11 text-sm font-bold text-content cursor-pointer">
          <input type="checkbox" checked={showMeters} onChange={(e) => setShowMeters(e.target.checked)} className="w-5 h-5 accent-brand" />
          {t('orders.sizes.meters_each')}
        </label>
      </div>
      <div className="grid grid-cols-4 main-640:grid-cols-6 main-900:grid-cols-8 gap-2">
        {cells.map((c, i) => (
          <div key={c.size} className="space-y-1">
            <label htmlFor={`size-${index}-${c.size}`} className="block text-center text-sm font-black text-content" dir="ltr">{c.size}</label>
            <input id={`size-${index}-${c.size}`} type="number" inputMode="numeric" min={0} dir="ltr" value={c.qty || ''} placeholder="0"
              onChange={(e) => set(i, { qty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className={cell} />
            {showMeters && (
              <input aria-label={t('orders.sizes.meters_of', { size: c.size })} type="number" inputMode="decimal" min={0} step={0.05} dir="ltr" value={c.meters || ''} placeholder="0"
                onChange={(e) => set(i, { meters: Math.max(0, Number(e.target.value) || 0) })} className={`${cell} text-sm`} />
            )}
          </div>
        ))}
      </div>
      <p className="text-sm font-bold text-content" data-testid="size-matrix-total">
        {t('orders.sizes.total', { count: total })}
        {meters > 0 && <span className="text-content-muted"> · {t('orders.sizes.cloth', { meters })}</span>}
      </p>
    </div>
  );
}
