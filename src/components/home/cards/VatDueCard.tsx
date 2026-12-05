import React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { VatReturnDue } from '../../../utils/vatReturnDeadline';

/**
 * «الضريبة» (section 3.3, item 3): the estimated VAT due for the coming
 * return's quarter (worked out as the reports' tax tab does) and its
 * deadline -- red within 10 days, as on that tab.
 */
export function VatDueCard({ vat }: { vat: { due: VatReturnDue; netVatDue: number; enabled: boolean } }) {
  const { t } = useTranslation();
  const soon = vat.due.daysLeft <= 10;
  return (
    <HomeSection testId="home-vat-due" title={t('home.vat_due')} icon={<CalendarClock size={18} className={soon ? 'text-danger' : 'text-brand'} aria-hidden="true" />}>
      {vat.enabled ? <p className="text-xl font-black text-content"><PriceDisplay amount={vat.netVatDue} /></p> : <p className="text-sm font-bold text-content-muted">{t('home.vat_off')}</p>}
      <p className={`text-sm font-bold ${soon ? 'text-danger' : 'text-content-muted'}`}>
        {t('home.vat_period', { quarter: vat.due.quarter, year: vat.due.year, date: dateText(vat.due.deadline), count: vat.due.daysLeft })}
      </p>
    </HomeSection>
  );
}
