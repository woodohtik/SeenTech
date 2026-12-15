import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { useStaff } from '../../contexts/StaffContext';
import { localDateISO } from '../../utils/localDate';
import { depositFor } from '../../utils/quotes';
import { localeOf } from '../../lib/direction';
import { NumberField } from '../ui/NumberField';
import { SplitPaymentFields } from '../orders/SplitPaymentFields';
import { wayAndParts } from '../../utils/splitPayment';

const METHODS = [
  { value: 'cash', label: 'common.payment_methods.cash' },
  { value: 'network', label: 'common.payment_methods.network' },
  { value: 'bank_transfer', label: 'common.payment_methods.bank_transfer' },
  // seen-split-payment-task.md, phase 3: the deposit part cash and part network.
  { value: 'split', label: 'common.payment_methods.split' },
] as const;

const weekAhead = () => { const d = new Date(); d.setDate(d.getDate() + 7); return localDateISO(d); };

/**
 * An approved quote becomes an order (moved from QuoteEditor.tsx). Round 4 M4:
 * it asks for the delivery date (a week ahead to start with) and how the
 * deposit was paid -- the order used to be due at the moment of conversion,
 * and its deposit was always cash.
 */
export function QuoteConvertBox({ row, chosenTotal, onConverted }: {
  row: { id: string; deposit_percent: number }; chosenTotal: number; onConverted: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { success, warning, handleError } = useToast();
  const [paid, setPaid] = useState('');
  const [delivery, setDelivery] = useState(weekAhead);
  const [method, setMethod] = useState<string>('cash');
  const [cash, setCash] = useState(0);
  const amountNow = paid === '' ? depositFor(chosenTotal, row.deposit_percent) : Math.max(0, Number(paid) || 0);
  const [saving, setSaving] = useState(false);
  const label = 'block text-sm font-bold text-content';

  const convert = async () => {
    if (saving || !delivery) return;
    setSaving(true);
    try {
      const amount = amountNow;
      const orderId = globalThis.crypto.randomUUID();
      // «نقدي + شبكة»: the larger part's way and both parts (create_tailoring_order checks them); one way, no parts.
      const pay = wayAndParts(method, amount, cash);
      const { data, error } = await supabase.rpc('convert_quote_to_order', {
        p_quote_id: row.id, p_operation_id: orderId, p_paid: amount,
        p_delivery_date: new Date(`${delivery}T12:00:00`).toISOString(), p_payment_method: pay.method,
        ...(pay.parts ? { p_payment_parts: pay.parts } : {}),
      });
      if (error) throw error;
      success(t('quotes.converted'));
      // create_tailoring_order takes the deposit on the caller's open shift only.
      if ((data as { deposit_skipped?: boolean } | null)?.deposit_skipped && amount > 0) warning(t('quotes.deposit_skipped_no_shift'));
      onConverted();
      navigate('/orders');
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <div className="p-4 rounded-2xl bg-brand/5 border border-brand/20 space-y-3" data-testid="quote-convert">
      <p className="font-black text-content">{t('quotes.convert_title')}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label htmlFor="quote-paid" className={label}>{t('quotes.deposit_paid')}</label>
          {/* Empty is the deposit (its placeholder); a 0 typed stays written (NumberField keepZero). */}
          <NumberField id="quote-paid" kind="money" keepZero value={paid === '' ? null : Number(paid)} placeholder={String(depositFor(chosenTotal, row.deposit_percent))}
            onValueChange={(n) => setPaid(n === null ? '' : String(n))} className="w-40 h-12 px-3 rounded-xl border border-border bg-surface text-content" />
        </div>
        <div className="space-y-1">
          <label htmlFor="quote-delivery" className={label}>{t('quotes.delivery_date')}</label>
          <input id="quote-delivery" type="date" value={delivery} min={localDateISO()} onChange={(e) => setDelivery(e.target.value)}
            className="h-12 px-3 rounded-xl border border-border bg-surface text-content" />
        </div>
        <div className="space-y-1">
          <span className={label}>{t('quotes.deposit_method')}</span>
          <div className="flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <button key={m.value} type="button" aria-pressed={method === m.value} onClick={() => setMethod(m.value)}
                className={cn('min-h-12 px-3 rounded-xl border-2 text-sm font-bold', method === m.value ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content bg-surface')}>
                {t(m.label)}
              </button>
            ))}
          </div>
        </div>
        {method === 'split' && <div className="basis-full max-w-md"><SplitPaymentFields amount={amountNow} cash={cash} onCash={setCash} idPrefix="quote" autoFocus /></div>}
        <button type="button" onClick={() => void convert()} disabled={saving || !delivery}
          className="min-h-12 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('quotes.convert')}</button>
      </div>
    </div>
  );
}

/**
 * Round 4 M5 (founder question 2): the customer approved in the shop, so the
 * staff member records it -- no link and no WhatsApp needed. With options,
 * the option the customer chose.
 */
export function ApproveInShop<T>({ quoteId, options, onApproved }: { quoteId: string; options: string[]; onApproved: (row: T) => void }) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { success, handleError } = useToast();
  const [option, setOption] = useState(options[0] ?? '');
  const [saving, setSaving] = useState(false);

  const approve = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.from('quotes').update({
        status: 'approved', chosen_option: options.length ? option : null,
        responded_name: `${currentStaff?.name || ''} (${t('quotes.in_shop')})`.trim(),
        responded_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq('id', quoteId).select('*').single();
      if (error) throw error;
      success(t('quotes.approved_in_shop_done'));
      onApproved(data as T);
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.length > 1 && options.map((k) => (
        <button key={k} type="button" aria-pressed={option === k} onClick={() => setOption(k)}
          className={cn('min-h-11 px-3 rounded-xl border-2 text-sm font-bold', option === k ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content')}>
          {t('quotes.option', { key: k })}
        </button>
      ))}
      <button type="button" onClick={() => void approve()} disabled={saving}
        className="min-h-11 px-4 rounded-xl border border-success text-success font-bold disabled:opacity-50">{t('quotes.approve_in_shop')}</button>
    </div>
  );
}

/** Round 5 M3: the measurement visit booked from the quote, with its day and time (it read «محجوزة» alone). */
export function QuoteVisitBooked({ appointmentId }: { appointmentId: string }) {
  const { t, i18n } = useTranslation();
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.from('appointments').select('starts_at').eq('id', appointmentId).maybeSingle();
      if (alive && data) setAt((data as { starts_at: string }).starts_at);
    })();
    return () => { alive = false; };
  }, [appointmentId]);
  const when = at ? new Date(at).toLocaleString(localeOf(i18n.language), { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }) : '';
  return <p className="text-sm text-content-muted">{at ? t('quotes.visit_booked_at', { when }) : t('quotes.visit_booked')}</p>;
}
