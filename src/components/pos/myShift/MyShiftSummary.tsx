import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabase/client';
import { PriceDisplay } from '../../PriceDisplay';
import { myShiftSummary } from './myShiftReadings';

/**
 * «ورديتي» (seen-reports-by-role-study.md, section 3.4): the cashier's own
 * shift -- invoices, manual discounts, sales by method, returns -- in the
 * point of sale's cash drawer window, under the opening balance and the
 * expected cash it already shows. Only this shift's rows.
 */
async function rows<T>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function loadMyShift(shiftId: string) {
  const [orders, payments, returns] = await Promise.all([
    rows<any>(supabase.from('orders').select('status, discount_amount').eq('shift_id', shiftId)),
    rows<any>(supabase.from('payments').select('method, amount').eq('shift_id', shiftId)),
    rows<any>(supabase.from('sales_returns').select('total_amount').eq('shift_id', shiftId)),
  ]);
  return myShiftSummary(orders, payments, returns);
}

export function MyShiftSummary({ shiftId }: { shiftId: string | undefined }) {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['my_shift', shiftId], enabled: !!shiftId, staleTime: 15_000, queryFn: () => loadMyShift(shiftId!) });
  const s = q.data;
  const cell = 'p-3.5 bg-surface-muted/30 border border-border rounded-2xl';
  return (
    <section className="space-y-3" data-testid="my-shift">
      <h3 className="text-sm font-black text-content-muted">{t('my_shift.title')}</h3>
      {!s ? <p className="text-sm font-bold text-content-muted">{t('my_shift.loading')}</p> : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className={cell}>
              <span className="text-sm font-bold text-content-muted block">{t('my_shift.invoices')}</span>
              <span className="text-lg font-black text-content" data-testid="my-shift-invoices">{s.invoices}</span>
            </div>
            <div className={cell}>
              <span className="text-sm font-bold text-content-muted block">{t('my_shift.discounts')}</span>
              <span className="text-lg font-black text-content"><PriceDisplay amount={s.discounts.amount} /></span>
              {s.discounts.count > 0 && <span className="text-sm text-content-muted block">{t('my_shift.discounts_count', { count: s.discounts.count })}</span>}
            </div>
          </div>
          <div className={cell}>
            <span className="text-sm font-bold text-content-muted block mb-1">{t('my_shift.by_method')}</span>
            {s.byMethod.length === 0 ? <span className="text-sm font-bold text-content-muted">{t('my_shift.no_sales')}</span> : (
              <ul className="space-y-1">
                {s.byMethod.map((m) => (
                  <li key={m.method} className="flex items-center justify-between text-sm">
                    <span className="font-bold text-content">{t(`common.payment_methods.${m.method}`, m.method)}</span>
                    <span className="font-black text-content"><PriceDisplay amount={m.amount} /></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {s.returns.count > 0 && (
            <div className={`${cell} flex items-center justify-between`}>
              <span className="text-sm font-bold text-content">{t('my_shift.returns')} ({s.returns.count})</span>
              <span className="text-sm font-black text-danger"><PriceDisplay amount={s.returns.amount} /></span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
