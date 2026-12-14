import React from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../Sheet';
import { chipClass, type Chip } from './ChipFilterBar';

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** How many the list shows with these filters: «عرض النتائج (N)». */
  results: number;
  onClear: () => void;
  children: React.ReactNode;
}

/**
 * seen-mobile-first-task.md, phase 2: a list's other filters, as chips or fields, in a sheet; «مسح» and
 * «عرض النتائج (N)» fixed under them. The filters apply as they are chosen: the button only closes.
 */
export function FilterSheet({ open, onClose, title, results, onClear, children }: FilterSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={(
        <>
          <button type="button" onClick={onClear} className="h-12 w-24 shrink-0 rounded-xl bg-brand/10 text-[0.9375rem] font-black text-brand">{t('mobile.clear')}</button>
          <button type="button" onClick={onClose} className="h-12 flex-1 rounded-xl bg-brand text-[0.9375rem] font-black text-white">{t('mobile.show_results', { count: results })}</button>
        </>
      )}
    >
      <div className="space-y-4 pt-1">{children}</div>
    </Sheet>
  );
}

/** One filter in the sheet: its name, and its choices as chips that wrap. */
export function FilterRow<K extends string>({ label, chips, value, onChange }: { label: string; chips: Chip<K>[]; value: K; onChange: (key: K) => void }) {
  const id = React.useId();
  return (
    <div>
      <p id={id} className="mb-2 text-[0.8125rem] font-black text-content-muted">{label}</p>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <button key={chip.key} type="button" role="radio" aria-checked={chip.key === value} onClick={() => onChange(chip.key)} className={chipClass(chip.key === value)}>
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A filter that is a field (a date, a name): its name above it. */
export function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[0.8125rem] font-black text-content-muted">{label}</span>
      {children}
    </label>
  );
}
