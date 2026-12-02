import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useToast } from '../../contexts/ToastContext';
import { measurementTemplateQueryKey } from '../../lib/measurementTemplateLoad';
import type { TemplateView } from '../../constants/measurementTemplate';
import type { MeasurementViewSettings } from '../../hooks/useMeasurementTemplate';

/**
 * «اجعله الافتراضي» beside the measurement views
 * (seen-measurements-default-view-fields-style-on-order-task.md, phase 1):
 * the view on screen becomes the shop's default, for every device. Only for
 * whoever may edit the settings (question 2), and only on a view that is not
 * the default already. The caller shows it only in the shop's own screens.
 */
export function MakeDefaultView({ view, label, tenantId, setKey, settings }: {
  view: TemplateView;
  /** The view's name, for the message. */
  label: string;
  tenantId: string;
  setKey: string;
  settings: MeasurementViewSettings;
}) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const { success, error } = useToast();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  if (view === settings.defaultView || !hasPermission('settings.edit')) return null;

  const makeDefault = async () => {
    setSaving(true);
    try {
      const { error: e } = await supabase.from('tenant_measurement_settings').upsert({
        tenant_id: tenantId, default_view: view, enabled_views: settings.enabledViews,
        sheet_language: settings.sheetLanguage, updated_at: new Date().toISOString(),
      });
      if (e) throw e;
      await queryClient.invalidateQueries({ queryKey: measurementTemplateQueryKey(tenantId, setKey) });
      success(t('measurements.default_view_saved', { name: label }));
    } catch {
      // The default stays as it was.
      error(t('measurements.default_view_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <button type="button" onClick={makeDefault} disabled={saving}
      className="h-11 rounded-[8px] border border-border bg-surface px-4 text-sm font-bold text-brand hover:bg-surface-muted disabled:opacity-60">
      {t('measurements.make_default_view')}
    </button>
  );
}
