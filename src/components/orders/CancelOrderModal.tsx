import { useState } from 'react';
import { isRtlLang } from '../../lib/direction';
import type { TFunction, i18n } from 'i18next';
import type { Order } from '../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface CancelOrderModalProps {
  i18n: i18n;
  t: TFunction<"translation", undefined>;
  cancelTarget: Order;
  cancelReason: string;
  setCancelReason: React.Dispatch<React.SetStateAction<string>>;
  confirmCancel: (refundMethod: 'cash' | 'bank_transfer') => Promise<void>;
  isCancelling: boolean;
  setCancelTarget: React.Dispatch<React.SetStateAction<Order | null>>;
}

export default function CancelOrderModal({ i18n, t, cancelTarget, cancelReason, setCancelReason, confirmCancel, isCancelling, setCancelTarget }: CancelOrderModalProps) {
  // Round 5 M1 (founder question 1): the money goes back in cash from the drawer, or by transfer.
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash');
  const paid = Number(cancelTarget.paidAmount) > 0;
  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-order-title">
      <div className="w-full max-w-md rounded-3xl bg-surface p-6 shadow-2xl border border-border space-y-4" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}>
        <h3 id="cancel-order-title" className="text-lg font-black text-content">
          {t('orders.cancel_title', { number: cancelTarget.orderNumber || cancelTarget.id.slice(-6).toUpperCase() })}
        </h3>
        {paid && (
          <p className="rounded-2xl bg-warning/10 border border-warning/20 p-3 text-sm font-bold text-content">
            {t(method === 'cash' ? 'orders.cancel_refund_note' : 'orders.cancel_refund_note_transfer', { amount: Number(cancelTarget.paidAmount).toFixed(2) })}
          </p>
        )}
        {paid && (
          <div className="space-y-2" role="group" aria-label={t('orders.cancel_refund_method')}>
            <span className="text-sm font-bold text-content">{t('orders.cancel_refund_method')}</span>
            <div className="flex gap-2">
              {(['cash', 'bank_transfer'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
                  className={`flex-1 min-h-12 rounded-2xl border-2 text-sm font-bold ${method === m ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content'}`}>
                  {t(`common.payment_methods.${m}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        <label className="block space-y-2">
          <span className="text-sm font-bold text-content">{t('orders.cancel_reason_label')}</span>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            className="w-full rounded-2xl border border-border bg-surface-muted p-3 text-sm"
            placeholder={t('orders.cancel_reason_placeholder')}
            autoFocus
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void confirmCancel(method)}
            disabled={isCancelling || cancelReason.trim().length < 3}
            className="flex-1 min-h-12 rounded-2xl bg-danger text-white font-bold disabled:opacity-50"
          >
            {t('orders.cancel_confirm')}
          </button>
          <button
            type="button"
            onClick={() => setCancelTarget(null)}
            disabled={isCancelling}
            className="flex-1 min-h-12 rounded-2xl border border-border font-bold text-content"
          >
            {t('orders.cancel_back')}
          </button>
        </div>
      </div>
    </div>
  );
}
