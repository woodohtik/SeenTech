import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, MessageCircle } from 'lucide-react';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows, type ReadingRow } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingNumber } from '../../readings/ReadingNumber';
import { CashSplitBadges } from '../../readings/CashDifferenceBadge';
import { PriceDisplay } from '../../PriceDisplay';
import { formatCurrency } from '../../../lib/utils';
import { openWhatsApp } from '../../../utils/whatsapp';
import { dateText } from '../../../lib/dateText';
import { useVerticalConfig } from '../../../hooks/useVerticalConfig';
import { verticalTermKey } from '../../../hooks/useVerticalTerms';
import { isOrdersModuleOn } from '../../../services/verticalService';
import { weeklyText, type Weekly } from '../weeklySummary';

/**
 * «ملخص الأسبوع» (section 6, phase 6b): last Saturday to Friday. «أرسله
 * بالواتساب» opens WhatsApp with the text ready and the owner picks whom to
 * send it to -- nothing is sent on its own (WhatsApp auto-send is off).
 * In the shop's words: no workshop (a fabric shop), no on time, late nor
 * best tailor; a furniture workshop's best is a «فني».
 */
export function WeeklySummaryCard({ week }: { week: Weekly }) {
  const { t, i18n } = useTranslation();
  const { modules, capabilities } = useVerticalConfig();
  const words = { workshop: isOrdersModuleOn(modules), term: (k: string) => verticalTermKey(k, capabilities, (x) => i18n.exists(x)) };
  const send = () => openWhatsApp({ message: weeklyText(t, week, (n) => `${formatCurrency(n)} ${t('home.weekly.sar')}`, words), kind: 'internal' });
  const rows: ReadingRow[] = [
    { key: 'net', label: t('home.weekly.net_sales'), value: <PriceDisplay amount={week.net} /> },
    ...(words.workshop ? [
      { key: 'on-time', label: t('home.weekly.on_time_label'), value: <ReadingNumber>{week.onTimePct === null ? '—' : `${week.onTimePct}%`}</ReadingNumber> },
      { key: 'late', label: t('home.weekly.late_label'), value: week.late > 0 ? <ReadingBadge tone="danger">{week.late}</ReadingBadge> : <ReadingNumber>0</ReadingNumber> },
      { key: 'best', label: t(words.term('home.weekly.best_tailor_label')),
        value: week.bestTailor ? t('home.weekly.tailor_orders', { name: week.bestTailor.name, count: week.bestTailor.orders }) : '—' },
    ] : []),
    { key: 'cash', label: t('home.weekly.cash_label'), value: <CashSplitBadges short={week.cashShort} over={week.cashOver} flagged={week.cashFlagged} /> },
  ];
  return (
    <ReadingCard testId="home-weekly" title={t('home.weekly.title')} icon={<CalendarRange aria-hidden="true" />}
      hint={t('home.weekly.range', { from: dateText(week.from), to: dateText(week.to) })}
      action={
        <button type="button" onClick={send} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-content hover:border-brand/50">
          <MessageCircle size={16} aria-hidden="true" />{t('home.weekly.send')}
        </button>
      }>
      <ReadingRows rows={rows} />
    </ReadingCard>
  );
}
