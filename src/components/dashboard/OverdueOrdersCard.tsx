import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlarmClock } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { PriceDisplay } from '../PriceDisplay';
import { dateText } from '../../lib/dateText';

interface Overdue { order_id: string; order_number: number; customer_name: string; remaining: number; due_date: string; days_late: number }

/**
 * «المتأخرات» (seen-open-verticals-task.md, shared item 7): orders whose
 * balance is past its due date -- delivery date + the customer's days to pay
 * (list_overdue_orders, the shop's own). Nothing past due: nothing shown.
 */
export function OverdueOrdersCard() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Overdue[]>([]);
  useEffect(() => {
    let alive = true;
    supabase.rpc('list_overdue_orders').then(({ data, error }) => { if (alive && !error) setRows((data || []) as Overdue[]); });
    return () => { alive = false; };
  }, []);
  if (!rows.length) return null;
  const total = rows.reduce((s: number, r) => s + Number(r.remaining), 0);
  return (
    <section className="p-6 rounded-3xl border-2 border-danger/30 bg-surface space-y-3" data-testid="overdue-orders">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-black text-content flex items-center gap-2"><AlarmClock size={18} className="text-danger" aria-hidden="true" />{t('dashboard.overdue.title')}</h3>
        <span className="text-sm font-black text-danger">{t('dashboard.overdue.total', { count: rows.length })} · <PriceDisplay amount={total} /></span>
      </div>
      <ul className="space-y-1.5">
        {rows.slice(0, 8).map((r) => (
          <li key={r.order_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border">
            <span className="font-black text-content tabular-nums">#{r.order_number}</span>
            <span className="font-bold text-content">{r.customer_name}</span>
            <span className="text-sm text-content-muted">{t('dashboard.overdue.late', { count: r.days_late, date: dateText(r.due_date) })}</span>
            <span className="ms-auto font-black text-content"><PriceDisplay amount={Number(r.remaining)} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
