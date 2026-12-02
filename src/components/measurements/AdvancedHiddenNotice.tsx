import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { readTenantRow } from '../../lib/tenantRow';

/** Shops that existed before the advanced measurements were turned off. */
const HIDDEN_ON = '2026-12-03T00:00:00+03:00';
export const ADVANCED_NOTICE_KEY = 'seen.measurements.advancedHiddenNotice';

/**
 * Once, for whoever may edit the settings of a shop that existed before
 * (seen-measurements-default-view-fields-style-on-order-task.md, phase 3
 * item 4): the advanced measurements were turned off, and where to turn on
 * what the shop needs. Gone for good once closed (on this device).
 */
export function AdvancedHiddenNotice({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(ADVANCED_NOTICE_KEY) === '1'; } catch { return false; }
  });
  const [existing, setExisting] = useState(false);
  useEffect(() => {
    if (dismissed) return;
    let live = true;
    readTenantRow(tenantId).then(({ data }) => {
      if (live && data?.created_at && new Date(data.created_at) < new Date(HIDDEN_ON)) setExisting(true);
    }).catch(() => {});
    return () => { live = false; };
  }, [tenantId, dismissed]);
  if (dismissed || !existing || !hasPermission('settings.edit')) return null;

  const close = () => {
    setDismissed(true);
    try { localStorage.setItem(ADVANCED_NOTICE_KEY, '1'); } catch { /* this visit only */ }
  };
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/60 p-3 text-sm text-content">
      <div className="flex flex-1 flex-wrap items-center gap-x-2">
        <p className="m-0">{t('measurements.advanced_hidden_notice')}</p>
        {/* A tap target of its own (44 tall), not a word inside the sentence. */}
        <Link to="/settings?tab=measurements" className="inline-flex min-h-11 items-center font-bold text-brand underline">{t('measurements.advanced_hidden_link')}</Link>
      </div>
      <button type="button" onClick={close} aria-label={t('common.close')}
        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-content-muted hover:bg-surface hover:text-content">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
