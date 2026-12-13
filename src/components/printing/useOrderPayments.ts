import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import type { PaymentLine } from '../../utils/paymentStatus';

type InvoiceOrder = { id?: string; orderId?: string | null; payments?: PaymentLine[] | null };

/**
 * The order's own payments, for the invoice's payment line (seen-full-live-test-2026-12-13-task.md, م1):
 * a tailoring order paid 50 cash then 100 by card. A sale with no order keeps its payments on the invoice.
 * Undefined until read, or when the read fails: the invoice then says the order's own way, as before.
 */
export function useOrderPayments(order: InvoiceOrder): PaymentLine[] | undefined {
  const given = order.payments ?? undefined;
  const orderId = order.orderId || undefined;
  const invoiceId = orderId ? undefined : order.id;
  const [read, setRead] = useState<PaymentLine[] | undefined>(undefined);
  useEffect(() => {
    setRead(undefined);
    if (given || (!orderId && !invoiceId)) return;
    let live = true;
    const q = supabase.from('payments').select('method, amount').order('received_at'); // said in the order paid
    void (orderId ? q.eq('order_id', orderId) : q.eq('invoice_id', invoiceId!)).then(({ data, error }) => {
      if (live && !error && data) setRead(data as PaymentLine[]);
    });
    return () => { live = false; };
  }, [given, orderId, invoiceId]);
  return given ?? read;
}
