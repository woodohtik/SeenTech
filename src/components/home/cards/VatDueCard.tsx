import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { ReadingKpi } from '../../readings/ReadingKpi';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { VatReturnDue } from '../../../utils/vatReturnDeadline';

/**
 * «الضريبة المستحقة» (section 3.3, item 3): the estimated VAT due for the
 * coming return's quarter (worked out as the reports' tax tab does) and its
 * deadline -- red within 10 days, as on that tab. A number card
 * (seen-readings-design-task.md); «تقديري», once in the title, is its line.
 */
export function VatDueCard({ vat }: { vat: { due: VatReturnDue; netVatDue: number; enabled: boolean } }) {
  const { t } = useTranslation();
  const soon = vat.due.daysLeft <= 10;
  return (
    <ReadingKpi testId="home-vat-due" title={t('home.vat_due')} icon={<CalendarClock aria-hidden="true" />} tone={soon ? 'danger' : 'brand'}
      value={vat.enabled ? <PriceDisplay amount={vat.netVatDue} /> : <span className="text-base font-bold text-content-muted">{t('home.vat_off')}</span>}
      detail={<span className={soon ? 'text-danger' : undefined}>
        {t('home.vat_due_hint')} · {t('home.vat_period', { quarter: vat.due.quarter, year: vat.due.year, date: dateText(vat.due.deadline), count: vat.due.daysLeft })}
      </span>} />
  );
}
