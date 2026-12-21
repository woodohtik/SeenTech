import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { useCurtainHems } from '../orders/CurtainCalculator';
import { NumberField } from '../ui/NumberField';

/**
 * The curtain calculator's hems, set by the shop (seen-open-verticals-task.md,
 * wave 2, item 3): top, bottom and each side, in cm.
 */
export function CurtainHemsSetting({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { success, handleError } = useToast();
  const hems = useCurtainHems(tenantId);
  const [draft, setDraft] = useState({ top: '', bottom: '', side: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => { setDraft({ top: String(hems.top), bottom: String(hems.bottom), side: String(hems.side) }); }, [hems]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('curtain_settings').upsert({
        tenant_id: tenantId, top_hem_cm: Number(draft.top) || 0, bottom_hem_cm: Number(draft.bottom) || 0, side_hem_cm: Number(draft.side) || 0,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'tenant_id' });
      if (error) throw error;
      success(t('settings.curtain_hems_saved'));
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-3" data-testid="curtain-hems">
      <div>
        <h4 className="text-base font-bold text-content">{t('settings.curtain_hems_title')}</h4>
        <p className="text-sm text-content-muted">{t('settings.curtain_hems_hint')}</p>
      </div>
      <div className="grid grid-cols-1 main-640:grid-cols-3 gap-3">
        {(['top', 'bottom', 'side'] as const).map((k) => (
          <div key={k} className="flex items-center gap-3 min-h-12 px-4 rounded-xl border border-border bg-surface">
            <label htmlFor={`hem-${k}`} className="flex-1 text-sm font-bold text-content">{t(`settings.curtain_hem_${k}`)}</label>
            <NumberField id={`hem-${k}`} kind="quantity" max={100} value={draft[k] === '' ? null : Number(draft[k])}
              onValueChange={(n) => setDraft((d) => ({ ...d, [k]: n === null ? '' : String(n) }))}
              className="w-20 h-10 px-2 rounded-lg border border-border bg-surface text-center font-bold text-content tabular-nums" />
            <span className="text-sm text-content-muted">{t('settings.cm')}</span>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => void save()} disabled={saving}
        className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('settings.curtain_hems_save')}</button>
    </div>
  );
}
