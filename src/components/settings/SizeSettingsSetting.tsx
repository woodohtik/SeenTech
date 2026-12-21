import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { useSizeSettings } from '../orders/SizeMatrixField';
import { sizesFor, type SizeSystem } from '../../utils/sizeMatrix';
import { NumberField } from '../ui/NumberField';

/**
 * The shop's sizes (seen-open-verticals-task.md, wave 3, item 3): letters,
 * numbers or its own list, and the metres a piece of each size takes -- the
 * size matrix's defaults on an order line.
 */
export function SizeSettingsSetting({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { success, handleError } = useToast();
  const { settings, reload } = useSizeSettings(tenantId);
  const [system, setSystem] = useState<SizeSystem>('letters');
  const [custom, setCustom] = useState('');
  const [meters, setMeters] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setSystem(settings.system);
    setCustom(settings.custom.join('، '));
    setMeters(Object.fromEntries(Object.entries(settings.metersPerSize).map(([k, v]) => [k, String(v)])));
  }, [settings]);
  const customList = custom.split(/[,،\s]+/).map((s) => s.trim()).filter(Boolean);
  const sizes = sizesFor({ system, custom: customList });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const metersPerSize = Object.fromEntries(sizes.filter((s) => Number(meters[s]) > 0).map((s) => [s, Number(meters[s])]));
      const { error } = await supabase.from('size_settings').upsert({
        tenant_id: tenantId, system, custom_sizes: system === 'custom' ? customList : [], meters_per_size: metersPerSize, updated_at: new Date().toISOString(),
      }, { onConflict: 'tenant_id' });
      if (error) throw error;
      success(t('settings.sizes_saved'));
      reload();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-3" data-testid="size-settings">
      <div>
        <h4 className="text-base font-bold text-content">{t('settings.sizes_title')}</h4>
        <p className="text-sm text-content-muted">{t('settings.sizes_hint')}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('settings.sizes_system')}>
        {(['letters', 'numbers', 'custom'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={system === s} onClick={() => setSystem(s)}
            className={cn('min-h-11 px-4 rounded-xl border-2 text-sm font-bold', system === s ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content')}>
            {t(`settings.sizes_system_${s}`)}
          </button>
        ))}
      </div>
      {system === 'custom' && (
        <div className="space-y-1">
          <label htmlFor="sizes-custom" className="block text-sm font-bold text-content">{t('settings.sizes_custom')}</label>
          <input id="sizes-custom" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="4، 6، 8، 10، 12"
            className="w-full h-12 px-3 rounded-xl border border-border bg-surface text-content" />
        </div>
      )}
      <div>
        <p className="text-sm font-bold text-content mb-2">{t('settings.sizes_meters')}</p>
        <div className="grid grid-cols-3 main-640:grid-cols-6 gap-2">
          {sizes.map((s) => (
            <div key={s} className="space-y-1">
              <label htmlFor={`sz-m-${s}`} className="block text-center text-sm font-black text-content" dir="ltr">{s}</label>
              <NumberField id={`sz-m-${s}`} kind="quantity" decimals={2} value={(meters[s] ?? '') === '' ? null : Number(meters[s])}
                onValueChange={(n) => setMeters((m) => ({ ...m, [s]: n === null ? '' : String(n) }))}
                className="w-full h-12 px-1 rounded-xl border border-border bg-surface text-center font-bold text-content tabular-nums" />
            </div>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => void save()} disabled={saving}
        className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('settings.sizes_save')}</button>
    </div>
  );
}
