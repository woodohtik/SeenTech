import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useGarmentFabricDefaults } from '../../hooks/useGarmentFabricDefaults';
import { localizedOptions } from '../../utils/verticalLabels';

/**
 * The fabric a garment takes, set by the shop (seen-open-verticals-task.md,
 * wave 1, women's tailoring item 2): the order form fills it in per piece and
 * the staff member can change it on the order. One row per garment type.
 */
export function GarmentFabricDefaultsSetting({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const { success, handleError } = useToast();
  const { orderItemFields } = useVerticalConfig();
  const { defaults, reload } = useGarmentFabricDefaults(tenantId);
  const garments = useMemo(() => {
    const f = orderItemFields.find((x) => x.field_key === 'garment_type');
    return f ? localizedOptions(f, i18n.language) : [];
  }, [orderItemFields, i18n.language]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(Object.fromEntries(defaults.map((d) => [d.garment_type, String(d.meters)])));
  }, [defaults]);

  if (garments.length === 0) return null;

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const set = garments.filter((g) => Number(draft[g.value]) > 0)
        .map((g) => ({ tenant_id: tenantId, garment_type: g.value, meters: Number(draft[g.value]), updated_at: new Date().toISOString() }));
      const cleared = garments.filter((g) => !(Number(draft[g.value]) > 0)).map((g) => g.value);
      if (set.length) {
        const { error } = await supabase.from('garment_fabric_defaults').upsert(set, { onConflict: 'tenant_id,garment_type' });
        if (error) throw error;
      }
      if (cleared.length) {
        const { error } = await supabase.from('garment_fabric_defaults').delete().eq('tenant_id', tenantId).in('garment_type', cleared);
        if (error) throw error;
      }
      success(t('settings.garment_fabric_saved'));
      await reload();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-3" data-testid="garment-fabric-defaults">
      <div>
        <h4 className="text-base font-bold text-content">{t('settings.garment_fabric_title')}</h4>
        <p className="text-sm text-content-muted">{t('settings.garment_fabric_hint')}</p>
      </div>
      <div className="grid grid-cols-1 main-640:grid-cols-2 main-1024:grid-cols-3 gap-3">
        {garments.map((g) => (
          <div key={g.value} className="flex items-center gap-3 min-h-12 px-4 rounded-xl border border-border bg-surface">
            <label htmlFor={`gfd-${g.value}`} className="flex-1 min-w-0 text-sm font-bold text-content truncate">{g.label}</label>
            <input id={`gfd-${g.value}`} type="number" inputMode="decimal" min={0} max={100} step={0.25} dir="ltr"
              value={draft[g.value] ?? ''} placeholder="0"
              onChange={(e) => setDraft((d) => ({ ...d, [g.value]: e.target.value }))}
              className="w-20 h-10 px-2 rounded-lg border border-border bg-surface text-center font-bold text-content tabular-nums" />
            <span className="text-sm text-content-muted">{t('settings.garment_fabric_unit')}</span>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => void save()} disabled={saving}
        className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('settings.garment_fabric_save')}</button>
    </div>
  );
}
