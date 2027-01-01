import { useEffect, useState } from 'react';
import type { SubscriptionPayment } from '../../lib/subscriptionReceipt';
import { supabase } from '../../lib/supabase/client';
import { INVOICE_COLUMNS } from './subscriptionInvoice';

/** One invoice by its number, read ahead of the press: a browser opens a print window only straight from a press. Null: none yet, or not this user's to read. */
export function useInvoice(number: string | null): SubscriptionPayment | null {
  const [invoice, setInvoice] = useState<SubscriptionPayment | null>(null);
  useEffect(() => {
    if (!number) return;
    let alive = true;
    void supabase.from('saas_subscription_payments').select(INVOICE_COLUMNS).eq('receipt_number', number).maybeSingle()
      .then(({ data }) => { if (alive) setInvoice(data as SubscriptionPayment | null); });
    return () => { alive = false; };
  }, [number]);
  return invoice?.receipt_number === number ? invoice : null;
}
