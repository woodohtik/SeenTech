import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { measurementLabelKey } from '../../constants/measurementFields';
import type { DraftItem } from './measurementTemplateEditor';

/**
 * One measurement in «قوالب المقاسات» (seen-measurement-templates-task.md,
 * phase 2): its place (drag, or ↑ ↓ for touch and keyboard, 48px), whether
 * it is entered, basic or advanced, required, shown to the customer, and
 * its column. A built-in one is hidden, never removed; a library or own one
 * is removed (archived: its stored values keep their name).
 */
export interface MeasurementTemplateRowProps {
  item: DraftItem;
  index: number;
  count: number;
  number: number;
  setKey: 'thobe' | 'womens';
  readOnly: boolean;
  onMove: (index: number, step: -1 | 1) => void;
  onChange: (key: string, patch: Partial<DraftItem>) => void;
  onRemove: (key: string) => void;
  onDragStart: (index: number) => void;
  onDrop: (index: number) => void;
}

export function itemLabel(item: DraftItem, t: (k: string) => string, lang: string, setKey: 'thobe' | 'womens') {
  if (item.labels) return (lang.startsWith('en') && item.labels.en) || (lang.startsWith('ur') && item.labels.ur) || item.labels.ar;
  if (item.kind === 'library' && item.key !== 'hips') return t(`measurements.library.${item.key}`);
  return t(measurementLabelKey(item.key, setKey));
}

export default function MeasurementTemplateRow({
  item, index, count, number, setKey, readOnly, onMove, onChange, onRemove, onDragStart, onDrop,
}: MeasurementTemplateRowProps) {
  const { t, i18n } = useTranslation();
  const name = itemLabel(item, t, i18n.language, setKey);
  const toggle = (label: string, field: 'hidden' | 'required' | 'customerVisible', checked: boolean, invert = false) => (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm text-content">
      <input
        type="checkbox"
        className="size-5 accent-[var(--brand)]"
        checked={invert ? !checked : checked}
        disabled={readOnly}
        onChange={(e) => onChange(item.key, { [field]: invert ? !e.target.checked : e.target.checked })}
      />
      {label}
    </label>
  );
  return (
    <li
      data-template-row={item.key}
      draggable={!readOnly}
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => { if (!readOnly) e.preventDefault(); }}
      onDrop={() => onDrop(index)}
      className={cn('flex flex-col gap-2 rounded-[8px] border border-border bg-surface p-3', item.hidden && 'opacity-70')}
    >
      <div className="flex items-center gap-2">
        {!readOnly && <GripVertical size={18} aria-hidden="true" className="shrink-0 cursor-grab text-content-muted" />}
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#EBEDEF] text-sm font-bold tabular-nums text-content">
          {item.hidden ? '—' : number}
        </span>
        <span className="min-w-0 flex-1 break-words text-base font-medium text-content">{name}</span>
        {item.kind !== 'builtin' && (
          <span className="shrink-0 rounded-full bg-surface-muted px-2 text-sm text-content-muted">
            {t(item.kind === 'library' ? 'settings_page.measurement_templates.from_library' : 'settings_page.measurement_templates.own')}
          </span>
        )}
        {!readOnly && (
          <>
            <button type="button" disabled={index === 0} onClick={() => onMove(index, -1)}
              aria-label={t('settings_page.measurement_templates.move_up', { name })}
              className="flex size-12 shrink-0 items-center justify-center rounded-[8px] border border-border disabled:opacity-40"><ArrowUp size={18} aria-hidden="true" /></button>
            <button type="button" disabled={index === count - 1} onClick={() => onMove(index, 1)}
              aria-label={t('settings_page.measurement_templates.move_down', { name })}
              className="flex size-12 shrink-0 items-center justify-center rounded-[8px] border border-border disabled:opacity-40"><ArrowDown size={18} aria-hidden="true" /></button>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 ps-9">
        {toggle(t('settings_page.measurement_templates.shown'), 'hidden', item.hidden, true)}
        {toggle(t('settings_page.measurement_templates.required'), 'required', item.required)}
        {toggle(t('settings_page.measurement_templates.customer_visible'), 'customerVisible', item.customerVisible)}
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-content">
          {t('settings_page.measurement_templates.tier')}
          <select disabled={readOnly} value={item.tier} onChange={(e) => onChange(item.key, { tier: e.target.value as DraftItem['tier'] })}
            className="h-11 rounded-[8px] border border-border bg-surface px-2 text-sm">
            <option value="basic">{t('settings_page.measurement_templates.basic')}</option>
            <option value="advanced">{t('settings_page.measurement_templates.advanced')}</option>
          </select>
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm text-content">
          {t('settings_page.measurement_templates.column')}
          <select disabled={readOnly} value={item.column} onChange={(e) => onChange(item.key, { column: e.target.value as DraftItem['column'] })}
            className="h-11 rounded-[8px] border border-border bg-surface px-2 text-sm">
            <option value="start">{t('settings_page.measurement_templates.column_start')}</option>
            <option value="end">{t('settings_page.measurement_templates.column_end')}</option>
          </select>
        </label>
        {!readOnly && item.kind !== 'builtin' && (
          <button type="button" onClick={() => onRemove(item.key)}
            className="inline-flex min-h-11 items-center gap-1 rounded-[8px] px-2 text-sm text-danger hover:bg-danger/10">
            <Trash2 size={16} aria-hidden="true" /> {t('settings_page.measurement_templates.remove')}
          </button>
        )}
      </div>
    </li>
  );
}
