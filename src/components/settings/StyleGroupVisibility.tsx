import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { cn } from '../../lib/utils';
import type { StyleGroup } from '../../constants/styleOptions';

/**
 * «إظهار هذه المجموعة في الطلبات» (seen-splash-pickers-style-groups-google-signup-task.md,
 * phase 4): the shop hides a whole tailoring group -- not offered on a new
 * order, customer, the customer's link or a blank sheet -- and shows it
 * again. Saved at once, like the rest of the screen; an order or customer
 * that has a value in it keeps it.
 */
export function StyleGroupVisibility({ tenantId, group, canEdit, onSaved }: {
  tenantId: string;
  group: StyleGroup;
  canEdit: boolean;
  onSaved: () => unknown;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = !group.hidden;

  const setShown = async (next: boolean) => {
    setBusy(true);
    setFailed(false);
    const { error } = await supabase.from('tenant_style_groups')
      .upsert({ tenant_id: tenantId, group_key: group.key, hidden: !next }, { onConflict: 'tenant_id,group_key' });
    setBusy(false);
    if (error) { setFailed(true); return; }
    await onSaved();
  };

  return (
    <div className="space-y-2">
      <div className="flex min-h-12 items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/40 px-4 py-2">
        <span id={`style-group-shown-${group.key}`} className="text-base font-semibold text-content">{t('settings_page.style_options.group_shown')}</span>
        <button
          type="button"
          role="switch"
          aria-checked={shown}
          aria-labelledby={`style-group-shown-${group.key}`}
          disabled={!canEdit || busy}
          onClick={() => setShown(!shown)}
          // The 24px track in a 44px target.
          className="relative flex h-11 w-14 shrink-0 items-center justify-center disabled:opacity-50"
        >
          <span className={cn('flex h-6 w-12 items-center rounded-full px-1 transition-colors', shown ? 'justify-end bg-brand' : 'justify-start bg-border')}>
            <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
          </span>
        </button>
      </div>
      {group.hidden && <p className="text-sm font-medium text-content-muted">{t('settings_page.style_options.group_hidden_note')}</p>}
      {failed && <p role="alert" className="text-sm font-medium text-danger">{t('settings_page.style_options.save_failed')}</p>}
    </div>
  );
}
