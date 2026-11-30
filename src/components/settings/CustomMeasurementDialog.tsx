import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogFrame } from '../ui/DialogFrame';
import type { CustomInput } from './measurementTemplateEditor';

/**
 * «مقاس جديد» (seen-measurement-templates-task.md, phase 2, item 4): the
 * shop's own measurement -- its Arabic name (required), English and Urdu
 * (for the printed sheet), its column, basic or advanced, its upper bound.
 */
export default function CustomMeasurementDialog({ onClose, onAdd, error }: {
  onClose: () => void;
  onAdd: (input: CustomInput) => void;
  error: string | null;
}) {
  const { t } = useTranslation();
  const [input, setInput] = useState<CustomInput>({ ar: '', en: '', ur: '', column: 'end', tier: 'basic', maxCm: 100 });
  const field = 'h-12 w-full rounded-[8px] border border-border bg-surface px-3 text-base text-content outline-none focus:border-brand';
  return (
    <DialogFrame onClose={onClose} labelledBy="custom-measurement-title" panelClassName="w-full max-w-md rounded-2xl bg-surface p-5 space-y-4">
      <h2 id="custom-measurement-title" className="text-lg font-bold text-content">{t('settings_page.measurement_templates.new_title')}</h2>
      <form
        className="space-y-3"
        onSubmit={(e) => { e.preventDefault(); onAdd(input); }}
      >
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.name_ar')} <span aria-hidden="true" className="text-danger">*</span></span>
          <input required maxLength={40} dir="rtl" className={field} value={input.ar} onChange={(e) => setInput({ ...input, ar: e.target.value })} />
        </label>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.name_en')}</span>
          <input maxLength={40} dir="ltr" className={field} value={input.en} onChange={(e) => setInput({ ...input, en: e.target.value })} />
        </label>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.name_ur')}</span>
          <input maxLength={40} dir="rtl" className={field} value={input.ur} onChange={(e) => setInput({ ...input, ur: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1 text-sm font-medium text-content">
            <span>{t('settings_page.measurement_templates.column')}</span>
            <select className={field} value={input.column} onChange={(e) => setInput({ ...input, column: e.target.value as CustomInput['column'] })}>
              <option value="start">{t('settings_page.measurement_templates.column_start')}</option>
              <option value="end">{t('settings_page.measurement_templates.column_end')}</option>
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium text-content">
            <span>{t('settings_page.measurement_templates.tier')}</span>
            <select className={field} value={input.tier} onChange={(e) => setInput({ ...input, tier: e.target.value as CustomInput['tier'] })}>
              <option value="basic">{t('settings_page.measurement_templates.basic')}</option>
              <option value="advanced">{t('settings_page.measurement_templates.advanced')}</option>
            </select>
          </label>
        </div>
        <label className="block space-y-1 text-sm font-medium text-content">
          <span>{t('settings_page.measurement_templates.max_cm')}</span>
          <input type="number" min={1} max={300} inputMode="numeric" dir="ltr" className={field} value={input.maxCm}
            onChange={(e) => setInput({ ...input, maxCm: Number(e.target.value) })} />
        </label>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="submit" className="h-12 flex-1 rounded-[8px] bg-brand px-4 text-base font-semibold text-white">{t('settings_page.measurement_templates.add')}</button>
          <button type="button" onClick={onClose} className="h-12 rounded-[8px] border border-border px-4 text-base font-semibold text-content">{t('common.cancel')}</button>
        </div>
      </form>
    </DialogFrame>
  );
}
