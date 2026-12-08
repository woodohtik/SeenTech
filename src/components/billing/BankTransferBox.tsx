import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Check, Copy } from 'lucide-react';
import { BUSINESS_INFO } from '../../constants/businessInfo';
import { openWhatsApp } from '../../utils/whatsapp';
import type { BankTransferSettings } from '../../services/bankTransferService';

/**
 * The account a shop transfers its subscription to (moved out of
 * BillingSettings.tsx). The details are the ones the platform admin saved; when
 * none are saved the box says so and points to support -- it never shows an
 * account of its own (seen-trust-compliance-task.md, phase 1 item 5).
 */
export default function BankTransferBox({ bank }: { bank: BankTransferSettings | null }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  if (!bank) {
    return (
      <div role="alert" className="p-4 bg-[var(--seen-warning-bg)] rounded-2xl border border-warning/40 text-sm font-black text-content leading-relaxed">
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

  return (
    <div className="p-4 bg-surface-muted rounded-2xl border border-border space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-black text-content flex items-center gap-1.5">
          <Building2 size={16} className="text-brand" />
          <span>{t('billing.modal_bank_approved')}</span>
        </p>
        <button
          type="button"
          onClick={copy}
          className="px-3 py-1 bg-brand/10 hover:bg-brand/20 text-brand rounded-lg text-sm font-black flex items-center gap-1 transition-all cursor-pointer"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? t('billing.modal_iban_copied') : t('billing.modal_copy_iban')}</span>
        </button>
      </div>

      <div className="space-y-1 text-content-muted font-bold text-sm">
        <p>{t('billing.modal_bank_name_label')} <span className="text-content font-mono font-bold">{bank.bankName}</span></p>
        <p>{t('billing.modal_bank_holder_label')} <span className="text-content font-bold">{bank.accountHolder}</span></p>
        <p>{t('billing.modal_iban_label')} <span className="text-brand font-mono dir-ltr select-all font-black">{bank.iban}</span></p>
      </div>
    </div>
  );
}
