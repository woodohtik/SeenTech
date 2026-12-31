import React from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { PriceDisplay } from '../PriceDisplay';
import { REFUND_GUARANTEE_DAYS } from '../../legal/refundTerms';

type Lang = 'ar' | 'en' | 'ur';
const langOf = (language: string): Lang => (language === 'en' || language === 'ur' ? language : 'ar');

const TERM: Record<Lang, { year: string; month: string }> = {
  ar: { year: 'سنة', month: 'شهر' },
  en: { year: 'year', month: 'month' },
  ur: { year: 'سال', month: 'مہینہ' },
};

/** A plan's term in words: a year unless the plan says a month, as approve_subscription_request counts it. */
export const planTermText = (period: string | null | undefined, lang: Lang): string => TERM[lang][period === 'month' ? 'month' : 'year'];

/** The term after a price: «999 ﷼ / سنة». A price is never shown without what it pays for. */
export function PlanTerm({ period }: { period: string | null | undefined }) {
  const { i18n } = useTranslation();
  return <span className="text-sm font-bold text-content-muted"> / {planTermText(period, langOf(i18n.language))}</span>;
}

// The Arabic line is the founder's, word for word (the final texts' section 6):
// «بتأكيد الطلب تلتزم بدفع {المبلغ} عن {المدة}. الاشتراك لا يتجدد تلقائياً. لك ضمان استرجاع 30 يوماً. سياسة الاسترجاع».
const LINE: Record<Lang, { before: string; forTerm: string; after: string; policy: string }> = {
  ar: { before: 'بتأكيد الطلب تلتزم بدفع ', forTerm: ' عن ', after: `. الاشتراك لا يتجدد تلقائياً. لك ضمان استرجاع ${REFUND_GUARANTEE_DAYS} يوماً. `, policy: 'سياسة الاسترجاع' },
  en: { before: 'By confirming the request you commit to paying ', forTerm: ' for one ', after: `. The subscription does not renew automatically. You have a ${REFUND_GUARANTEE_DAYS}-day refund guarantee. `, policy: 'Refund policy' },
  ur: { before: 'درخواست کی تصدیق سے آپ ', forTerm: ' ادا کرنے کے پابند ہیں، مدت: ایک ', after: `۔ سبسکرپشن خود بخود تجدید نہیں ہوتی۔ آپ کو ${REFUND_GUARANTEE_DAYS} دن کی رقم واپسی کی ضمانت حاصل ہے۔ `, policy: 'رقم واپسی کی پالیسی' },
};

/** The line above a confirm button, for the transfer request and for the online payment. */
export function CommitmentLine({ amount, period }: { amount: number; period: string | null | undefined }) {
  const { i18n } = useTranslation();
  const lang = langOf(i18n.language);
  const line = LINE[lang];
  return (
    <p data-testid="subscription-commitment" className="text-sm font-bold leading-relaxed text-content">
      {line.before}<PriceDisplay amount={amount} />{line.forTerm}{planTermText(period, lang)}{line.after}
      <a href={lang === 'ar' ? '/refund' : `/refund?lang=${lang}`} target="_blank" rel="noopener noreferrer" className="font-black text-brand underline">{line.policy}</a>
    </p>
  );
}

/**
 * The end of the subscription request (moved out of BillingSettings.tsx, with
 * the line of decision 7 December 2026 added above the buttons): what the owner
 * commits to by confirming -- the amount and the term -- that nothing renews by
 * itself, the refund guarantee, and the policy's link.
 */
export default function SubscriptionConfirmFooter({ amount, period, submitting, disabled, onCancel }: {
  amount: number; period: string | null | undefined; submitting: boolean; disabled: boolean; onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <div className="p-4 bg-brand/10 border border-brand/20 rounded-2xl text-sm font-bold text-brand leading-relaxed">
        {t('billing.modal_submit_tip')}
      </div>

      {amount > 0 && <CommitmentLine amount={amount} period={period} />}

      <div className="flex items-center gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 py-3.5 bg-surface-muted hover:bg-border text-content font-bold rounded-xl text-sm transition-all cursor-pointer"
        >
          {t('billing.modal_cancel')}
        </button>
        <button
          type="submit"
          disabled={disabled}
          className="flex-1 py-3.5 bg-brand hover:bg-brand/90 disabled:opacity-50 text-white font-black rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-brand/20 transition-all cursor-pointer"
        >
          {submitting ? (
            <RefreshCw size={16} className="animate-spin" />
          ) : (
            <>
              <CheckCircle2 size={16} />
              <span>{t('billing.modal_submit')}</span>
            </>
          )}
        </button>
      </div>
    </>
  );
}
