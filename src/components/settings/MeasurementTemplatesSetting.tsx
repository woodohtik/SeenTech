import { cn } from '../../lib/utils';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { measurementTemplateQueryKey, useMeasurementTemplate, type MeasurementViewSettings } from '../../hooks/useMeasurementTemplate';
import { MEASUREMENT_LIBRARY, TEMPLATE_VIEWS, resolveMeasurementTemplate, type TemplateView } from '../../constants/measurementTemplate';
import type { Measurements } from '../../types';
import MeasurementSelector from '../measurements/MeasurementSelector';
import MeasurementTemplateRow, { itemLabel } from './MeasurementTemplateRow';
import CustomMeasurementDialog from './CustomMeasurementDialog';
import MeasurementSheetButtons from '../measurements/MeasurementSheetButtons';
import { useMeasurementUnit } from '../../hooks/useMeasurementUnit';
import {
  addCustomItem, addLibraryItem, archiveItem, draftFrom, draftToRows, moveItemTo, resetPlan, updateItem,
  type CustomInput, type DraftItem,
} from './measurementTemplateEditor';

/**
 * «قوالب المقاسات» (seen-measurement-templates-task.md, phase 2): the shop's
 * measurements in its order -- shown or hidden, basic or advanced, required,
 * shown to the customer, the column -- the library's and its own, the three
 * views (the default and the shown ones) and the printed sheet's second
 * language. A live preview of the three views beside the list. Saved with
 * settings.edit; «رجّع الافتراضي» never touches a customer's values.
 */
const VIEW_LABEL: Record<TemplateView, string> = {
  data: 'measurements.view_data', figure: 'measurements.view_figure', data_drawing: 'measurements.view_data_drawing',
};

export default function MeasurementTemplatesSetting({ tenantId, canEdit }: { tenantId: string; canEdit: boolean }) {
  const unit = useMeasurementUnit(tenantId);
  const { t, i18n } = useTranslation();
  const { success, handleError } = useToast();
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();
  const { capabilities } = useVerticalConfig();
  const setKey = capabilities.body_measurements === 'womens' ? 'womens' : 'thobe';
  // Changing the template needs settings.edit (the table's RLS says the same).
  const readOnly = !canEdit;
  const { template, settings, loading } = useMeasurementTemplate(setKey);

  const [items, setItems] = useState<DraftItem[] | null>(null);
  const [views, setViews] = useState<MeasurementViewSettings | null>(null);
  useEffect(() => { if (!loading && items === null) setItems(draftFrom(template)); }, [loading, items, template]);
  useEffect(() => { if (!loading && views === null) setViews(settings); }, [loading, views, settings]);

  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [announce, setAnnounce] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<Measurements>({});

  const previewTemplate = useMemo(() => resolveMeasurementTemplate(draftToRows(items || [], tenantId, setKey), setKey), [items, tenantId, setKey]);
  if (!capabilities.body_measurements) return <p className="text-sm text-content-muted">{t('settings_page.measurement_templates.none')}</p>;
  if (!items || !views) return <div className="h-24 animate-pulse rounded-2xl bg-surface-muted" aria-busy="true" />;

  const shownItems = items.filter((i) => !i.archived);
  const numberOf = (key: string) => previewTemplate.find((f) => f.key === key)?.slot ?? 0;
  const nameOf = (i: DraftItem) => itemLabel(i, t, i18n.language, setKey);
  const move = (index: number, step: -1 | 1) => {
    const from = items.indexOf(shownItems[index]);
    const to = items.indexOf(shownItems[index + step]);
    if (to < 0) return;
    const next = moveItemTo(items, from, to);
    setItems(next);
    setAnnounce(t('settings_page.measurement_templates.moved', { name: nameOf(shownItems[index]), place: index + step + 1 }));
  };
  const drop = (index: number) => {
    if (dragFrom === null) return;
    setItems(moveItemTo(items, items.indexOf(shownItems[dragFrom]), items.indexOf(shownItems[index])));
    setDragFrom(null);
  };
  const library = setKey === 'thobe' ? MEASUREMENT_LIBRARY.filter((m) => !shownItems.some((i) => i.key === m.key)) : [];
  const addCustom = (input: CustomInput) => {
    const r = addCustomItem(items, input);
    if (!r.ok) { setAddError(t(r.error === 'name' ? 'settings_page.measurement_templates.name_required' : 'settings_page.measurement_templates.limit')); return; }
    setItems(r.items); setAdding(false); setAddError(null);
  };
  const toggleView = (v: TemplateView, on: boolean) => {
    const enabled = on ? [...new Set([...views.enabledViews, v])] : views.enabledViews.filter((x) => x !== v);
    if (!enabled.length) return; // at least one view stays
    const ordered = TEMPLATE_VIEWS.filter((x) => enabled.includes(x));
    setViews({ ...views, enabledViews: ordered, defaultView: ordered.includes(views.defaultView) ? views.defaultView : ordered[0] });
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: measurementTemplateQueryKey(tenantId, setKey) });
  const save = async () => {
    setSaving(true);
    try {
      const { error } = await supabase.from('tenant_measurement_fields').upsert(draftToRows(items, tenantId, setKey), { onConflict: 'tenant_id,set_key,field_key' });
      if (error) throw error;
      const { error: viewsError } = await supabase.from('tenant_measurement_settings').upsert({
        tenant_id: tenantId, default_view: views.defaultView, enabled_views: views.enabledViews, sheet_language: views.sheetLanguage, updated_at: new Date().toISOString(),
      });
      if (viewsError) throw viewsError;
      await refresh();
      success(t('settings_page.measurement_templates.saved'));
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };
  const reset = async () => {
    if (!(await confirm({ description: t('settings_page.measurement_templates.reset_confirm') }))) return;
    const plan = resetPlan(items);
    try {
      if (plan.deleteKeys.length) {
        const { error } = await supabase.from('tenant_measurement_fields').delete().eq('tenant_id', tenantId).eq('set_key', setKey).in('field_key', plan.deleteKeys);
        if (error) throw error;
      }
      if (plan.archiveKeys.length) {
        const { error } = await supabase.from('tenant_measurement_fields').update({ archived: true }).eq('tenant_id', tenantId).eq('set_key', setKey).in('field_key', plan.archiveKeys);
        if (error) throw error;
      }
      await refresh();
      setItems(null);
      success(t('settings_page.measurement_templates.reset_done'));
    } catch (e) { handleError(e); }
  };

  return (
    <div className="@container space-y-6">
      {/* A blank sheet in the shop's order and names (seen-measurement-templates-task.md, phase 6). */}
      <MeasurementSheetButtons kind="blank" unit={unit} />
      <div className="grid grid-cols-1 gap-6 @min-[1024px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="mt-list" data-layout-column className="space-y-3">
          <h3 id="mt-list" className="text-base font-bold text-content">{t('settings_page.measurement_templates.list_title')}</h3>
          <p className="text-sm text-content-muted">{t('settings_page.measurement_templates.list_help')}</p>
          <p aria-live="polite" className="sr-only">{announce}</p>
          <ol className="space-y-2">
            {shownItems.map((item, index) => (
              <MeasurementTemplateRow
                key={item.key} item={item} index={index} count={shownItems.length} number={numberOf(item.key)} setKey={setKey} readOnly={readOnly}
                onMove={move} onChange={(key, patch) => setItems(updateItem(items, key, patch))} onRemove={(key) => setItems(archiveItem(items, key))}
                onDragStart={setDragFrom} onDrop={drop}
              />
            ))}
          </ol>
          {!readOnly && (
            <div className="space-y-3">
              {library.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-content">{t('settings_page.measurement_templates.library_title')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {library.map((m) => (
                      <button key={m.key} type="button" onClick={() => setItems(addLibraryItem(items, m.key))}
                        className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border px-3 text-sm text-content hover:border-brand">
                        <Plus size={14} aria-hidden="true" /> {t(m.key === 'hips' ? 'measurements.part_label.hips' : `measurements.library.${m.key}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button type="button" onClick={() => { setAdding(true); setAddError(null); }}
                className="inline-flex h-12 items-center gap-2 rounded-[8px] border border-brand px-4 text-base font-semibold text-brand">
                <Plus size={18} aria-hidden="true" /> {t('settings_page.measurement_templates.new')}
              </button>
            </div>
          )}
        </section>
        <section aria-labelledby="mt-preview" data-layout-column className="space-y-3">
          <h3 id="mt-preview" className="text-base font-bold text-content">{t('settings_page.measurement_templates.preview')}</h3>
          <MeasurementSelector set={setKey} template={previewTemplate} views={views.enabledViews} values={preview} onChange={setPreview}
            measurementUnit="cm" showNotes={false} />
        </section>
      </div>

      <section aria-labelledby="mt-views" className="space-y-3 rounded-2xl border border-border p-4">
        <h3 id="mt-views" className="text-base font-bold text-content">{t('settings_page.measurement_templates.views_title')}</h3>
        {/* One row per view: shown, and the default (seen-measurements-default-view-fields-style-on-order-task.md, phase 1). */}
        <div role="radiogroup" aria-label={t('settings_page.measurement_templates.default_view')} className="divide-y divide-border rounded-xl border border-border">
          {TEMPLATE_VIEWS.map((v) => {
            const on = views.enabledViews.includes(v);
            return (
              <div key={v} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-3">
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-content">
                  <input type="checkbox" className="size-5 accent-[var(--brand)]" disabled={readOnly || (views.enabledViews.length === 1 && on)}
                    checked={on} onChange={(e) => toggleView(v, e.target.checked)} />
                  {t(VIEW_LABEL[v])}
                </label>
                <label className={cn('inline-flex min-h-11 items-center gap-2 text-sm', on ? 'text-content' : 'text-content-muted')}>
                  <input type="radio" name="mt-default-view" className="size-5 accent-[var(--brand)]" disabled={readOnly || !on}
                    checked={views.defaultView === v} onChange={() => setViews({ ...views, defaultView: v })} />
                  {t('measurements.default_view_mark')}
                </label>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 text-sm text-content">
            {t('settings_page.measurement_templates.sheet_language')}
            <select disabled={readOnly} value={views.sheetLanguage} onChange={(e) => setViews({ ...views, sheetLanguage: e.target.value as 'en' | 'ur' })}
              className="h-11 rounded-[8px] border border-border bg-surface px-2 text-sm">
              <option value="en">English</option>
              <option value="ur">اردو</option>
            </select>
          </label>
        </div>
      </section>

      {!readOnly && (
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={saving} onClick={() => void save()}
            className="h-12 rounded-[8px] bg-brand px-6 text-base font-semibold text-white disabled:opacity-60">{t('settings_page.measurement_templates.save')}</button>
          <button type="button" onClick={() => void reset()}
            className="inline-flex h-12 items-center gap-2 rounded-[8px] border border-border px-4 text-base font-semibold text-content">
            <RotateCcw size={16} aria-hidden="true" /> {t('settings_page.measurement_templates.reset')}
          </button>
        </div>
      )}
      {adding && <CustomMeasurementDialog onClose={() => setAdding(false)} onAdd={addCustom} error={addError} />}
    </div>
  );
}
