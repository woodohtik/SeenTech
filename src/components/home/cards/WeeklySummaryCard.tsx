import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarRange, MessageCircle } from 'lucide-react';
import { HomeSection } from './HomeSection';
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
  const row = 'flex flex-wrap items-center justify-between gap-x-3 min-h-11 text-sm';
  return (
    <HomeSection
      testId="home-weekly"
      title={t('home.weekly.title')}
      icon={<CalendarRange size={18} className="text-brand" aria-hidden="true" />}
      action={
        <button type="button" onClick={send} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-border font-bold text-sm text-content hover:bg-surface-muted">
          <MessageCircle size={16} aria-hidden="true" />{t('home.weekly.send')}
        </button>
      }
    >
      <p className="text-sm font-bold text-content-muted">{t('home.weekly.range', { from: dateText(week.from), to: dateText(week.to) })}</p>
      <ul className="divide-y divide-border">
        <li className={row}><span className="font-bold text-content">{t('home.weekly.net_sales')}</span><span className="font-black tabular-nums"><PriceDisplay amount={week.net} /></span></li>
        {words.workshop && <>
          <li className={row}><span className="font-bold text-content">{t('home.weekly.on_time_label')}</span>
            <span className="font-black tabular-nums">{week.onTimePct === null ? '—' : `${week.onTimePct}%`}</span></li>
          <li className={row}><span className="font-bold text-content">{t('home.weekly.late_label')}</span><span className={`font-black tabular-nums ${week.late > 0 ? 'text-danger' : ''}`}>{week.late}</span></li>
          <li className={row}><span className="font-bold text-content">{t(words.term('home.weekly.best_tailor_label'))}</span>
            <span className="font-black">{week.bestTailor ? t('home.weekly.tailor_orders', { name: week.bestTailor.name, count: week.bestTailor.orders }) : '—'}</span></li>
        </>}
        <li className={row}><span className="font-bold text-content">{t('home.weekly.cash_label', { count: week.cashFlagged })}</span>
          <span className={`font-black tabular-nums ${week.cashFlagged > 0 ? 'text-danger' : ''}`}><PriceDisplay amount={week.cashTotal} /></span></li>
      </ul>
    </HomeSection>
  );
}
