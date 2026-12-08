import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShoppingCart } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { forgetTenantRow } from '../../lib/tenantRow';
import { announceVerticalConfigChanged, useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useStaff } from '../../contexts/StaffContext';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { isPosOn } from '../sales/salesSections';

/**
 * «بيع المنتجات الجاهزة (نقطة البيع)» (seen-remove-pos-mens-tailoring-task.md,
 * phase 5 item 1): a men's tailoring shop works without the selling screen,
 * and its owner turns it on here if the shop sells ready-made goods.
 *
 * The owner only. The database decides (set_pos_module: the owner, not an
 * employee on the owner's device), writes the shop's modules and the line in
 * the operations log; this only asks it and has the screens read the shop again.
 * Turning it off hides the screen: no sale, invoice or report is deleted.
 */
export function PosModuleSetting({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { modules, isLegacyVertical, loading } = useVerticalConfig();
  const { success, handleError } = useToast();
  const { confirm } = useConfirm();
  const [saving, setSaving] = useState(false);

  // Men's tailoring only: every other activity keeps its selling screen as it is.
  if (currentStaff?.role !== 'owner' || !isLegacyVertical || loading || modules.length === 0) return null;
  const on = isPosOn(modules);

  const change = async () => {
    if (saving) return;
    const next = !on;
    if (!next && !(await confirm({ title: t('settings_page.pos_module.turn_off'), description: t('settings_page.pos_module.confirm_off'), confirmLabel: t('settings_page.pos_module.turn_off') }))) return;
    setSaving(true);
    try {
      const { error } = await supabase.rpc('set_pos_module', { p_on: next });
      if (error) throw error;
      forgetTenantRow(tenantId);
      announceVerticalConfigChanged();
      success(t(next ? 'settings_page.pos_module.saved_on' : 'settings_page.pos_module.saved_off'));
    } catch (e) {
      handleError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3" data-pos-module={on ? 'on' : 'off'}>
      <div className="px-1">
        <h4 className="flex items-center gap-2 text-base font-bold text-content">
          <ShoppingCart size={18} aria-hidden="true" className="shrink-0 text-brand" />
          {t('settings_page.pos_module.title')}
        </h4>
        <p className="mt-1 text-sm text-content-muted">{t(on ? 'settings_page.pos_module.desc_on' : 'settings_page.pos_module.desc_off')}</p>
      </div>
      <button type="button" disabled={saving} onClick={() => { void change(); }}
        className={on
          ? 'min-h-11 rounded-[var(--radius-md)] border border-border bg-surface px-4 text-sm font-bold text-content hover:border-brand disabled:opacity-60'
          : 'min-h-11 rounded-[var(--radius-md)] border border-brand bg-brand px-4 text-sm font-bold text-white hover:bg-brand/90 disabled:opacity-60'}>
        {t(on ? 'settings_page.pos_module.turn_off' : 'settings_page.pos_module.turn_on')}
      </button>
    </div>
  );
}

export default PosModuleSetting;
