import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { History, RefreshCw } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { supabase } from '../../lib/supabase/client';
import { cn, dateTimeText } from '../../lib/utils';
import { Pagination } from '../ui/Pagination';
import { mapActivityRow, type ActivityRow } from '../../lib/adminLogs';

/**
 * «الأداء» (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 5 and
 * phase 3 item 1): the one real measure -- the database's round trip, coloured
 * (under 200ms green, under 600ms yellow, otherwise red) -- and what the
 * shops' staff did: the shop's name, the date and time, the action in Arabic.
 * The made-up CPU, uptime and traffic figures are gone.
 */
const PAGE = 20;

export function latencyTone(ms: number): 'good' | 'slow' | 'bad' {
  return ms < 200 ? 'good' : ms < 600 ? 'slow' : 'bad';
}

export default function DashboardActivity({ shopName }: { shopName: (tenantId: string) => string }) {
  const { t, i18n } = useTranslation();
  const [latency, setLatency] = useState<number | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);

  const measure = useCallback(async () => {
    setMeasuring(true);
    const start = performance.now();
    await supabase.from('plans').select('id').limit(1);
    setLatency(Math.round(performance.now() - start));
    setMeasuring(false);
  }, []);

  useEffect(() => { void measure(); }, [measure]);

  useEffect(() => {
    const from = page * PAGE;
    void supabase
      .from('employee_activity_logs')
      .select('id, occurred_at, tenant_id, staff_name, action, details', { count: 'exact' })
      .order('occurred_at', { ascending: false })
      .range(from, from + PAGE - 1)
      .then(({ data, count, error }) => {
        if (error) return;
        setRows((data ?? []).map((d) => mapActivityRow(d as Record<string, unknown>)));
        setTotal(count ?? 0);
      });
  }, [page]);

  const tone = latency === null ? null : latencyTone(latency);
  const actionText = (action: string) => {
    const shop = t(`settings_page.staff.activity.${action}`, { defaultValue: '' });
    return shop || t(`saas.console.activity_actions.${action}`, { defaultValue: t('saas.console.activity_actions.other') });
  };

  return (
    <div className="space-y-6">
      <section className="bg-surface p-5 rounded-2xl border border-border max-w-md" data-db-latency>
        <div className="flex justify-between items-start gap-3">
          <h3 className="text-sm font-black text-content-muted">{t('saas.console.latency.title')}</h3>
          <button type="button" disabled={measuring} onClick={() => void measure()} aria-label={t('saas.console.latency.measure')}
            className="p-2 -m-2 text-brand hover:bg-brand/5 rounded-lg">
            <RefreshCw size={16} className={cn(measuring && 'animate-spin')} />
          </button>
        </div>
        <div className={cn('text-3xl font-black mt-2', tone === 'good' && 'text-success', tone === 'slow' && 'text-warning', tone === 'bad' && 'text-danger', !tone && 'text-content-muted')}>
          {latency === null ? '—' : t('saas.console.latency.value', { ms: latency })}
        </div>
        <p className="text-sm font-bold text-content-muted mt-1">
          {tone ? t(`saas.console.latency.${tone}`) : t('saas.console.latency.note')}
        </p>
      </section>

      <section className="bg-surface p-5 main-640:p-6 rounded-2xl border border-border">
        <h3 className="text-lg font-black text-content flex items-center gap-2">
          <History className="text-brand" size={20} />
          <span>{t('saas.system_activity_log')}</span>
        </h3>
        <p className="text-content-muted font-bold text-sm mt-1">{t('saas.activity_log_subtitle')}</p>
        <ul className="space-y-2 mt-4" data-activity-log>
          {rows.map((log) => (
            <li key={log.id} className="flex flex-col main-640:flex-row main-640:items-center justify-between gap-2 p-3 bg-surface-muted/40 rounded-xl border border-border/80">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-8 h-8 bg-brand/5 text-brand rounded-lg flex items-center justify-center shrink-0"><Icon name="clipboard-list" size={16} /></div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-content">
                    <span className="text-brand">{log.staffName || t('saas.console.someone')}</span>
                    {' · '}
                    <span>{actionText(log.action)}</span>
                  </div>
                  <div className="text-sm font-bold text-content-muted">{shopName(log.tenantId)}</div>
                  {log.details && <p className="text-sm text-content-muted mt-0.5 break-words">{log.details}</p>}
                </div>
              </div>
              <span className="text-sm font-bold text-content-muted shrink-0">{dateTimeText(log.occurredAt, i18n.language)}</span>
            </li>
          ))}
          {rows.length === 0 && <li className="text-center py-8 text-sm text-content-muted font-bold">{t('saas.no_activity_logs')}</li>}
        </ul>
        <Pagination page={page} pageSize={PAGE} total={total} onPageChange={setPage} />
      </section>
    </div>
  );
}
