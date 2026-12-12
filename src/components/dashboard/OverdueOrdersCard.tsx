import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlarmClock } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { PriceDisplay } from '../PriceDisplay';
import { dateText } from '../../lib/dateText';
import { ReadingCard } from '../readings/ReadingCard';
import { ReadingRows } from '../readings/ReadingRows';
import { ReadingBadge } from '../readings/ReadingBadge';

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
  // A ReadingCard with rows (seen-readings-design-task.md): late is a red badge, not a red frame.
  return (
    <ReadingCard testId="overdue-orders" title={t('dashboard.overdue.title')} icon={<AlarmClock aria-hidden="true" />} tone="danger"
      total={<ReadingBadge tone="danger">{t('dashboard.overdue.total', { count: rows.length })} · <PriceDisplay amount={total} /></ReadingBadge>}>
      <ReadingRows rows={rows.map((r) => ({
        key: r.order_id,
        label: <><span className="tabular-nums">#{r.order_number}</span> {r.customer_name}</>,
        meta: <span className="text-danger">{t('dashboard.overdue.late', { count: r.days_late, date: dateText(r.due_date) })}</span>,
        value: <PriceDisplay amount={Number(r.remaining)} />,
      }))} />
    </ReadingCard>
  );
}
