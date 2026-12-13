import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Lock, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { cn, dateTimeText } from '../../lib/utils';
import { IconInput } from '../ui/IconInput';
import { SmartSelect } from '../ui/SmartSelect';
import { Pagination } from '../ui/Pagination';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { mapSecurityRow, type LogKind, type SecurityRow } from '../../lib/adminLogs';

/**
 * «الأمان» (seen-superadmin-audit-2026-12-10-task.md, phase 2 item 6): the one
 * security log, saas_security_logs -- where activating, extending, deleting and
 * the tax-invoice bypass are written. audit_logs is old history only.
 * Each line in Arabic, its kind read from the line itself.
 */
const PAGE = 20;
const KINDS: LogKind[] = ['billing', 'deletion', 'login', 'update'];
const TONE: Record<LogKind, string> = {
  billing: 'bg-info/10 text-info',
  deletion: 'bg-[var(--seen-danger-bg)] text-danger',
  login: 'bg-surface-muted text-content-muted',
  update: 'bg-[var(--seen-warning-bg)] text-warning',
};

/** The kinds, as the database can filter them (by the action's name). */
const KIND_FILTER: Record<LogKind, string> = {
  billing: 'action.ilike.%plan%,action.ilike.%trial%,action.ilike.%subscription%',
  deletion: 'action.ilike.%delete%,action.ilike.%trash%,action.ilike.%wipe%,details.ilike.%DELETE%',
  login: 'action.ilike.%login%,action.ilike.%logout%,action.ilike.%password%',
  update: 'action.ilike.%update%,action.ilike.%toggle%,action.ilike.%change%,action.ilike.%restore%',
};

export default function DashboardSecurity() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<SecurityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<'all' | LogKind>('all');
  const term = useDebouncedValue(search, 250);

  useEffect(() => { setPage(0); }, [term, kind]);

  useEffect(() => {
    const from = page * PAGE;
    let q = supabase.from('saas_security_logs').select('id, action, details, user_email, occurred_at', { count: 'exact' }).order('occurred_at', { ascending: false });
    const s = term.trim().replace(/[%,()]/g, ' ');
    if (s) q = q.or(`action.ilike.%${s}%,user_email.ilike.%${s}%,details.ilike.%${s}%`);
    if (kind !== 'all') q = q.or(KIND_FILTER[kind]);
    void q.range(from, from + PAGE - 1).then(({ data, count, error }) => {
      if (error) return;
      setRows((data ?? []).map((d) => mapSecurityRow(d as Record<string, unknown>)));
      setTotal(count ?? 0);
    });
  }, [page, term, kind]);

  return (
    <section className="bg-surface p-5 main-640:p-6 rounded-2xl border border-border" data-security-log>
      <div className="flex flex-col main-900:flex-row main-900:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-black text-content flex items-center gap-2">
            <Lock className="text-danger" size={18} />
            <span>{t('saas.console.security.title')}</span>
          </h3>
          <p className="text-content-muted font-bold text-sm mt-1">{t('saas.console.security.note')}</p>
        </div>
        <div className="flex flex-col main-640:flex-row gap-2">
          <IconInput type="search" startIcon={Search} placeholder={t('saas.search_audit_placeholder')} value={search}
            onChange={(e) => setSearch(e.target.value)} containerClassName="w-full main-640:w-64" />
          <SmartSelect value={kind} onChange={(v) => setKind(v as 'all' | LogKind)} className="w-full main-640:w-48 rounded-xl"
            options={[{ value: 'all', label: t('saas.audit_filter_all_types') }, ...KINDS.map((k) => ({ value: k, label: t(`saas.console.log_kind.${k}`) }))]} />
        </div>
      </div>

      <ul className="space-y-2">
        {rows.map((log) => (
          <li key={log.id} className="flex items-start gap-3 p-4 bg-surface-muted/30 rounded-xl border border-border">
            <div className={cn('p-2 rounded-lg shrink-0', TONE[log.kind])}><AlertCircle size={14} /></div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-black text-content" title={log.actionKey === 'other' ? log.action : undefined}>
                  {t(`saas.console.log_actions.${log.actionKey}`)}
                </span>
                <span className={cn('px-2 py-0.5 rounded-full text-sm font-black', TONE[log.kind])}>{t(`saas.console.log_kind.${log.kind}`)}</span>
              </div>
              {log.details && <p className="text-sm text-content-muted font-bold mt-1 break-words">{log.details}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-content-muted">
                <span>{dateTimeText(log.occurredAt, i18n.language)}</span>
                {log.byEmail && <bdi dir="ltr" className="break-all">{log.byEmail}</bdi>}
              </div>
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="text-center py-8 text-sm text-content-muted font-bold">{t('saas.no_matching_audit_records')}</li>}
      </ul>
      <Pagination page={page} pageSize={PAGE} total={total} onPageChange={setPage} />
    </section>
  );
}
