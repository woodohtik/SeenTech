import { MessageCircle, ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatSaudiPhone } from '../utils/phoneUtils';

/** The Z report's "send on WhatsApp" step (moved from ZReport.tsx). */
export function ZReportWhatsAppModal({ isRtl, recipientPhone, setRecipientPhone, onContinue, onCancel }: {
  isRtl: boolean; recipientPhone: string; setRecipientPhone: (v: string) => void; onContinue: () => void; onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-md flex items-center justify-center p-4 z-50 print:hidden animate-fade-in" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="bg-surface border border-border rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 bg-success/10 text-success rounded-full flex items-center justify-center animate-bounce">
            <MessageCircle size={24} />
          </div>
          <h3 className="text-lg font-black text-content">{t('z_report.pdf_ready', 'تم تجهيز كشف إغلاق الوردية PDF!')}</h3>
          <p className="text-sm font-bold text-content-muted leading-relaxed">
            {t('z_report.whatsapp_save_instruction', 'تم حفظ التقرير بنجاح على جهازك. يرجى كتابة رقم واتساب المستلم بالأسفل (المندوب أو المدير أو المالك) ومن ثم إرساله.')}
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-black text-content-muted">{t('z_report.recipient_phone', 'رقم جوال المستلم (مثال: 0501234567)')}</label>
          <input
            type="text"
            placeholder={t('z_report.recipient_phone_placeholder', 'أدخل رقم الجوال هنا')}
            value={recipientPhone}
            onChange={(e) => setRecipientPhone(e.target.value)}
            onBlur={(e) => setRecipientPhone(formatSaudiPhone(e.target.value))}
            className="w-full px-4 py-3 border border-border rounded-2xl text-sm font-bold text-content focus:outline-none focus:border-success bg-surface-muted focus:bg-surface transition-all"
          />
        </div>

        <div className="flex gap-2 font-black">
          <button
            onClick={onContinue}
            className="flex-1 py-3 bg-success hover:bg-success/90 text-white rounded-xl text-sm font-black shadow-md shadow-success/15 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>{t('z_report.continue_to_whatsapp', 'متابعة إلى واتساب')}</span>
            <ArrowLeft size={14} className="rotate-180" />
          </button>
          <button
            onClick={onCancel}
            className="px-4 py-3 bg-surface-muted hover:bg-border text-content-muted rounded-xl text-sm font-black transition-colors cursor-pointer"
          >
            {t('common.cancel', 'إلغاء')}
          </button>
        </div>
      </div>
    </div>
  );
}
