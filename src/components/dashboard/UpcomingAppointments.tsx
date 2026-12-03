import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, X } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { DialogFrame } from '../ui/DialogFrame';
import { localeOf } from '../../lib/direction';

/**
 * The dashboard's appointments (seen-live-audit-round5-2026-12-03-task.md, M3,
 * founder question 3): today's booked appointments, counted, and the coming
 * ones listed -- a measurement visit booked from a quote showed nowhere, and
 * the card counted orders at the measuring stage instead.
 */
export function appointmentDayRange(now = new Date()): { from: string; to: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start); end.setDate(end.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}

/** How many appointments are booked for today (not cancelled). */
export function useTodayAppointments(tenantId: string): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!tenantId) return;
    let alive = true;
    const { from, to } = appointmentDayRange();
    void Promise.resolve(supabase.from('appointments').select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId).gte('starts_at', from).lt('starts_at', to).neq('status', 'cancelled'))
      .then((r: { count?: number | null; error?: unknown }) => { if (alive && !r.error) setCount(r.count || 0); });
    return () => { alive = false; };
  }, [tenantId]);
  return count;
}

interface Row { id: string; kind: string; starts_at: string; status: string; customers: { name: string } | null }

export function UpcomingAppointments({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.from('appointments').select('id, kind, starts_at, status, customers(name)')
        .eq('tenant_id', tenantId).gte('starts_at', appointmentDayRange().from).neq('status', 'cancelled').order('starts_at');
      if (alive) setRows(((data || []) as unknown as Row[]).slice(0, 50));
    })();
    return () => { alive = false; };
  }, [tenantId]);
  const when = (iso: string) => new Date(iso).toLocaleString(localeOf(i18n.language), { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

  return (
    <DialogFrame onClose={onClose} labelledBy="upcoming-appointments-title"
      overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="bg-surface w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="upcoming-appointments-title" className="text-lg font-black text-content flex items-center gap-2">
          <CalendarClock size={20} className="text-brand" aria-hidden="true" />{t('appointments.upcoming_title')}
        </h2>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted"><X size={20} /></button>
      </div>
      {rows === null ? null : rows.length === 0 ? (
        <p className="text-sm font-bold text-content-muted">{t('appointments.upcoming_none')}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-12 px-4 py-2 rounded-xl border border-border">
              <span className="font-bold text-content">{t(`appointments.kind.${a.kind}`)}</span>
              {a.customers?.name && <span className="text-sm text-content">{a.customers.name}</span>}
              <span className="ms-auto text-sm text-content-muted">{when(a.starts_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </DialogFrame>
  );
}
