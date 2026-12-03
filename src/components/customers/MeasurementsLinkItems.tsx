import type { TFunction } from 'i18next';
import { Copy, Ruler } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import type { Customer } from '../../types';

const item = 'w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group';
const icon = 'w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all';

/**
 * The customer menu's measurements link (moved from CustomersList.tsx, where it
 * was written twice). Round 5 M4 (founder question 4): besides «أرسل» on
 * WhatsApp, «انسخ الرابط» -- a fresh 7-day link (issue_measurements_link,
 * the previous one stops working), copied for any other way to reach the customer.
 */
export function MeasurementsLinkItems({ customer, t, onPicked, sendMeasurementsLink }: {
  customer: Customer; t: TFunction; onPicked: () => void; sendMeasurementsLink: (customer: Customer) => void | Promise<void>;
}) {
  const { success, handleError } = useToast();
  const copy = async () => {
    onPicked();
    const { data, error } = await supabase.rpc('issue_measurements_link', { p_customer_id: customer.id });
    if (error || !(data as { token?: string } | null)?.token) { handleError(error as any, t('customers.measurements_link_failed')); return; }
    const url = `${window.location.origin}/measurements/${(data as { token: string }).token}`;
    try { await navigator.clipboard.writeText(url); success(t('customers.measurements_link_copied')); } catch { success(url); }
  };
  return (
    <>
      <button type="button" onClick={() => { onPicked(); void sendMeasurementsLink(customer); }} className={item}>
        <span className="truncate">{t('customers.send_measurements_link')}</span>
        <div className={icon}><Ruler size={12} /></div>
      </button>
      <button type="button" onClick={() => void copy()} className={item}>
        <span className="truncate">{t('customers.copy_measurements_link')}</span>
        <div className={icon}><Copy size={12} /></div>
      </button>
    </>
  );
}
