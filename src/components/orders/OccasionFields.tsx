import React from 'react';
import { useTranslation } from 'react-i18next';
import { DatePicker, todayYmd } from '../ui/DatePicker';

/**
 * A women's tailoring order's occasion (seen-open-verticals-task.md, wave 1,
 * item 3): the date of the wedding / Eid / graduation the dress is for, and
 * «مستعجل». The list can then put the nearest occasion first.
 */
export function OccasionFields({ occasionDate, isUrgent, onChange, compact }: {
  occasionDate: string;
  isUrgent: boolean;
  onChange: (next: { occasionDate?: string; isUrgent?: boolean }) => void;
  /** Two cells of the new order's top strip (its names one short line, like the delivery date's). */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const name = compact ? 'block truncate text-sm font-bold leading-5 text-content-muted' : 'block text-base font-bold text-content leading-6';
  const cell = compact ? 'min-w-0 space-y-1' : 'space-y-2';
  return (
    <div className={compact ? 'contents' : 'grid grid-cols-1 main-720:grid-cols-2 gap-4'} data-testid="occasion-fields">
      <div className={cell}>
        <label htmlFor="order-occasion-date" className={name}>{t('orders.occasion_date')}</label>
        <DatePicker id="order-occasion-date" value={occasionDate} onChange={(v) => onChange({ occasionDate: v })} minDate={todayYmd()} placeholder={t('orders.occasion_date_placeholder')} />
      </div>
      <div className={cell}>
        <span className={name}>{t('orders.urgent')}</span>
        <label className="flex items-center gap-3 h-12 px-4 rounded-[var(--radius-md)] border border-border bg-surface cursor-pointer">
          <input type="checkbox" checked={isUrgent} onChange={(e) => onChange({ isUrgent: e.target.checked })} className="w-5 h-5 accent-brand" />
          <span className="truncate text-sm font-bold text-content">{t('orders.urgent_label')}</span>
        </label>
      </div>
    </div>
  );
}
