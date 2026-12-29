import React from 'react';
import { useTranslation } from 'react-i18next';
import { NumberField } from '../../ui/NumberField';
import { SmartSelect } from '../../ui/SmartSelect';
import { Card, inputClass } from './ui';

/* seen-assistant-admin-task.md, phase 3 items 1-3: what Salem may do (adding an item by talking, from Excel, voice
   messages), voice's limits, and the month's budget. Saved with the rest of the settings («حفظ»); the server
   takes a switched-off tool out of what the model is given. */
export interface Controls {
  toolAddItem: boolean; toolExcelImport: boolean; voiceEnabled: boolean; voiceMaxSeconds: number; voiceModel: string | null;
  monthlyBudgetSar: number | null; budgetAction: 'alert' | 'stop';
}
export const DEFAULT_CONTROLS: Controls = {
  toolAddItem: true, toolExcelImport: true, voiceEnabled: false, voiceMaxSeconds: 120, voiceModel: null, monthlyBudgetSar: null, budgetAction: 'alert',
};
export const controlsFrom = (d: Partial<Controls> | null | undefined): Controls => ({ ...DEFAULT_CONTROLS, ...Object.fromEntries(
  Object.entries(d ?? {}).filter(([k, v]) => k in DEFAULT_CONTROLS && v !== undefined)) });

function Switch({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = React.useId();
  return (
    <div className="py-3 flex items-start justify-between gap-3 border-b border-border/60 last:border-0">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-black text-content">{label}</label>
        <p id={`${id}-hint`} className="text-sm text-content-muted font-medium">{hint}</p>
      </div>
      <input id={id} type="checkbox" role="switch" checked={checked} aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(e.target.checked)} className="size-5 mt-0.5 shrink-0 accent-brand" />
    </div>
  );
}

export default function ControlsCard({ value, onChange, models }: { value: Controls; onChange: (next: Controls) => void; models: string[] }) {
  const { t } = useTranslation();
  const k = (key: string) => t(`saas.assistant_centre.controls.${key}`);
  const set = (patch: Partial<Controls>) => onChange({ ...value, ...patch });
  const modelOptions = [{ value: '', label: k('voice_model_same') }, ...models.map((m) => ({ value: m, label: m }))];
  if (value.voiceModel && !models.includes(value.voiceModel)) modelOptions.push({ value: value.voiceModel, label: value.voiceModel });
  return (
    <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4">
      <Card title={k('title')}>
        <div>
          <Switch label={k('add_item')} hint={k('add_item_hint')} checked={value.toolAddItem} onChange={(v) => set({ toolAddItem: v })} />
          <Switch label={k('excel')} hint={k('excel_hint')} checked={value.toolExcelImport} onChange={(v) => set({ toolExcelImport: v })} />
          <Switch label={k('voice')} hint={k('voice_hint')} checked={value.voiceEnabled} onChange={(v) => set({ voiceEnabled: v })} />
        </div>
        <div className="grid grid-cols-1 main-640:grid-cols-2 gap-3">
          <label className="grid gap-1 text-sm font-bold text-content-muted">
            {k('voice_max')}
            <NumberField kind="integer" min={10} max={120} value={value.voiceMaxSeconds} onValueChange={(v) => set({ voiceMaxSeconds: v ?? 120 })} className={inputClass} dir="ltr" />
          </label>
          <div>
            <SmartSelect label={k('voice_model')} value={value.voiceModel ?? ''} onChange={(v) => set({ voiceModel: v || null })} options={modelOptions} />
          </div>
        </div>
      </Card>
      <Card title={k('budget_title')}>
        <div className="grid grid-cols-1 main-640:grid-cols-2 gap-3">
          <label className="grid gap-1 text-sm font-bold text-content-muted">
            {k('budget')}
            <NumberField kind="money" min={0} value={value.monthlyBudgetSar} placeholder={k('budget_none')}
              onValueChange={(v) => set({ monthlyBudgetSar: v && v > 0 ? v : null })} className={inputClass} dir="ltr" />
            <span className="font-medium">{k('budget_hint')}</span>
          </label>
          <div>
            <SmartSelect label={k('budget_action')} value={value.budgetAction} onChange={(v) => set({ budgetAction: v === 'stop' ? 'stop' : 'alert' })}
              options={[{ value: 'alert', label: k('budget_alert') }, { value: 'stop', label: k('budget_stop') }]} />
          </div>
        </div>
        <p className="text-sm text-content-muted font-medium">{k('budget_note')}</p>
      </Card>
    </div>
  );
}
