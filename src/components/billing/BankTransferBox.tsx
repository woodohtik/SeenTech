import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUSINESS_INFO } from '../../constants/businessInfo';
import { openWhatsApp } from '../../utils/whatsapp';
import type { BankTransferSettings } from '../../services/bankTransferService';

/**
 * The account a shop transfers its subscription to. The details are the ones
 * the platform admin saved; when none are saved the box says so and points to
 * support -- it never shows an account of its own
 * (seen-trust-compliance-task.md, phase 1 item 5).
 */
export default function BankTransferBox({ bank }: { bank: BankTransferSettings | null }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  if (!bank) {
    return (
      <div role="alert" className="rounded-lg border border-warning/40 bg-[var(--seen-warning-bg)] p-4 text-lg font-medium text-content">
        {t('billing.bank_unavailable', 'بيانات التحويل غير متاحة الآن، تواصل مع الدعم')}{' '}
        <button type="button" dir="ltr" className="cursor-pointer text-brand underline"
          onClick={() => { openWhatsApp({ phone: BUSINESS_INFO.supportPhone, message: '', kind: 'internal' }); }}>{BUSINESS_INFO.supportPhone}</button>
      </div>
    );
  }

  const copy = () => {
    void navigator.clipboard?.writeText(bank.iban);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  const dt = 'text-content-muted';
  const dd = 'm-0 min-w-0 font-medium text-content [overflow-wrap:anywhere]';
  return (
    <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-6 gap-y-2 text-lg">
      <dt className={dt}>{t('billing.pay.bank_name')}</dt><dd className={dd}>{bank.bankName}</dd>
      <dt className={dt}>{t('billing.pay.bank_holder')}</dt><dd className={dd}>{bank.accountHolder}</dd>
      <dt className={dt}>{t('billing.pay.iban')}</dt>
      <dd className={`${dd} flex flex-wrap items-baseline gap-x-4`}>
        <span dir="ltr" className="select-all">{bank.iban}</span>
        <button type="button" onClick={copy} className="min-h-11 cursor-pointer font-semibold text-brand hover:underline"><span aria-live="polite">{copied ? t('billing.pay.copied') : t('billing.pay.copy')}</span></button>
      </dd>
    </dl>
  );
}
