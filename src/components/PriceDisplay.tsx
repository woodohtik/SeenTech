import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatCurrency, cn } from '../lib/utils';
import { CurrencySymbol } from './CurrencySymbol';

import { isRtlLang } from '../lib/direction';

interface PriceDisplayProps {
  amount: number;
  className?: string;
  symbolClassName?: string;
  showSymbol?: boolean;
}

/**
 * PriceDisplay renders a formatted price with the Saudi riyal sign, in every
 * language (seen-live-audit-round3-2026-12-03-task.md N3: Urdu and English
 * used to print «SAR»). In a right-to-left language the sign sits after the
 * number, as in Arabic; in English it comes first.
 */
export const PriceDisplay: React.FC<PriceDisplayProps> = ({ 
  amount, 
  className, 
  symbolClassName,
  showSymbol = true 
}) => {
  const { i18n } = useTranslation();
  const rtl = isRtlLang(i18n.language);
  const sign = showSymbol ? <CurrencySymbol className={cn("h-[1.1em] w-auto shrink-0", symbolClassName)} /> : null;

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} dir={rtl ? "rtl" : "ltr"}>
      {!rtl && sign}
      <span className="font-semibold tabular-nums leading-none">
        {formatCurrency(amount)}
      </span>
      {rtl && sign}
    </span>
  );
};
