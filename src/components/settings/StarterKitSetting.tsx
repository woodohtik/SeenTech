import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PackagePlus } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';

/**
 * «بيانات البداية» (seen-open-verticals-task.md, phase 5): the vertical's
 * starter kit -- sample fabrics and materials, services, each piece's
 * default components -- added to the shop at zero stock, never twice
 * (apply_vertical_starter). The same as the sign-up's choice, for a shop
 * that skipped it.
 */
export function StarterKitSetting({ vertical }: { vertical: string }) {
  const { t } = useTranslation();
  const { success, handleError } = useToast();
  const [names, setNames] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.from('vertical_starter_items').select('name').eq('vertical_key', vertical).order('sort')
      .then(({ data, error }) => { if (live && !error) setNames((data || []).map((r: any) => r.name)); });
    return () => { live = false; };
  }, [vertical]);
  if (!names.length) return null;

  const apply = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('apply_vertical_starter');
      if (error) throw error;
      success(t('settings.starter_added', { items: (data as any)?.items ?? 0, components: (data as any)?.components ?? 0 }));
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-3" data-testid="starter-kit">
      <div>
        <h4 className="text-base font-bold text-content">{t('settings.starter_title')}</h4>
        <p className="text-sm text-content-muted">{t('settings.starter_hint')}</p>
      </div>
      <p className="text-sm text-content">{names.join('، ')}</p>
      <button type="button" onClick={() => void apply()} disabled={saving}
        className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold inline-flex items-center gap-2 disabled:opacity-50">
        <PackagePlus size={16} aria-hidden="true" />{t('settings.starter_add')}
      </button>
    </div>
  );
}
