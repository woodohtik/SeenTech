import React, { useEffect, useState } from 'react';
import { AlertCircle, Download, Search, Filter } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase/client';
import { cn, dateTimeText } from '../lib/utils';
import { isRtlLang } from '../lib/direction';
import { useToast } from '../contexts/ToastContext';
import { IconInput } from './ui/IconInput';
import { SmartSelect } from './ui/SmartSelect';
import { Modal } from './ui/Modal';
import { downloadFile, toCsv } from '../services/tenantExportService';
import { mapLegacyAuditRow, mapSecurityRow, type LogKind, type SecurityRow } from '../lib/adminLogs';
import { logDetailsText } from '../lib/adminLogDetails';

/**
 * «سجل التدقيق» (/admin/audit-logs). seen-superadmin-audit-2026-12-10-task.md,
 * phases 2-3: the platform's security log (saas_security_logs), with the old
 * audit_logs lines after it (read only -- nothing new is written there). Each
 * action in Arabic, its kind read from the line; a list that wraps instead of
 * a table that scrolls sideways; the export downloads what is shown.
 */
const LIMIT = 100;
const KINDS: LogKind[] = ['billing', 'deletion', 'login', 'update'];
const TONE: Record<LogKind, string> = {
  billing: 'bg-info/10 text-info',
  deletion: 'bg-[var(--seen-danger-bg)] text-danger',
  login: 'bg-surface-muted text-content-muted',
  update: 'bg-[var(--seen-warning-bg)] text-warning',
};

export default function SaaSAuditLogs() {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { handleError } = useToast();
  const [logs, setLogs] = useState<SecurityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<'all' | LogKind>('all');
  const [opened, setOpened] = useState<SecurityRow | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [sec, old] = await Promise.all([
        supabase.from('saas_security_logs').select('id, action, details, user_email, occurred_at').order('occurred_at', { ascending: false }).limit(LIMIT),
        supabase.from('audit_logs').select('id, action, details, performed_by_email, occurred_at, type').order('occurred_at', { ascending: false }).limit(LIMIT),
      ]);
      if (sec.error && old.error) {
        handleError(sec.error, t('saas.audit_logs_load_failed'));
        setLoading(false);
        return;
      }
      const merged = [
        ...(sec.data ?? []).map((d) => mapSecurityRow(d as Record<string, unknown>)),
        ...(old.data ?? []).map((d) => mapLegacyAuditRow(d as Record<string, unknown>)),
      ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, LIMIT);
      setLogs(merged);
      setLoading(false);
    };
    void load();

    const channel = supabase
      .channel('saas_audit_logs_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'saas_security_logs' }, (payload) => {
        setLogs((prev) => [mapSecurityRow(payload.new as Record<string, unknown>), ...prev].slice(0, LIMIT));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [handleError, t]);

  const actionText = (log: SecurityRow) => t(`saas.console.log_actions.${log.actionKey}`);
  const detailsText = (log: SecurityRow) => logDetailsText(log.action, log.details, t);
  const q = search.trim().toLowerCase();
  const shown = logs.filter((log) =>
    (kind === 'all' || log.kind === kind) &&
    (!q || log.byEmail.toLowerCase().includes(q) || detailsText(log).toLowerCase().includes(q) || log.details.toLowerCase().includes(q) || actionText(log).toLowerCase().includes(q) || log.action.toLowerCase().includes(q)),
  );

  const exportShown = () => {
    const rows = shown.map((l) => ({ time: l.occurredAt, action: actionText(l), kind: t(`saas.console.log_kind.${l.kind}`), by: l.byEmail, details: detailsText(l) }));
    downloadFile(`seen-audit-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows, ['time', 'action', 'kind', 'by', 'details']), 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-6 font-sans" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="flex flex-col main-720:flex-row main-720:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-content">{t('saas.audit_logs_title')}</h2>
          <p className="text-content-muted font-bold mt-1">{t('saas.console.security.note')}</p>
        </div>
        <button type="button" onClick={exportShown} disabled={shown.length === 0}
          className="self-start flex items-center gap-2 min-h-11 px-5 bg-surface border border-border text-content rounded-xl font-bold hover:bg-surface-muted disabled:opacity-50">
          <Download size={18} />
          <span>{t('saas.export_logs')}</span>
        </button>
      </div>

      <div className="bg-surface p-5 rounded-2xl border border-border flex flex-col main-720:flex-row gap-3">
        <div className="flex-1">
          <IconInput type="search" placeholder={t('saas.search_logs_placeholder')} value={search} onChange={(e) => setSearch(e.target.value)} startIcon={Search} />
        </div>
        <SmartSelect value={kind} onChange={(v) => setKind(v as 'all' | LogKind)} startIcon={Filter} className="w-full main-720:w-56"
          options={[{ value: 'all', label: t('saas.filter_type_all') }, ...KINDS.map((k) => ({ value: k, label: t(`saas.console.log_kind.${k}`) }))]} />
      </div>

      <section className="bg-surface rounded-2xl border border-border" data-audit-log>
        {loading ? (
          <div className="py-16 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" /></div>
        ) : shown.length === 0 ? (
          <p className="py-16 text-center text-content-muted font-bold">{t('saas.no_logs_found')}</p>
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((log) => (
              <li key={log.id} className="grid grid-cols-[auto_1fr] main-900:grid-cols-[auto_minmax(0,14rem)_minmax(0,1fr)_auto] gap-x-3 gap-y-1 p-4 items-start">
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center row-span-3 main-900:row-span-1', TONE[log.kind])}>
                  <AlertCircle size={18} />
                </div>
                <div className="min-w-0">
                  <div data-log-action="" className="font-black text-content" title={log.actionKey === 'other' ? log.action : undefined}>{actionText(log)}</div>
                  <span className={cn('inline-block mt-1 px-2 py-0.5 rounded-full text-sm font-black', TONE[log.kind])}>{t(`saas.console.log_kind.${log.kind}`)}</span>
                </div>
                <button type="button" onClick={() => setOpened(log)} data-log-details=""
                  className="min-w-0 text-start text-sm text-content-muted font-medium break-words rounded-lg hover:text-content focus-visible:outline-2">
                  <span className="line-clamp-2">{detailsText(log)}</span>
                  {log.byEmail && <bdi dir="ltr" className="block text-content font-bold mt-1 break-all">{log.byEmail}</bdi>}
                </button>
                <div className="text-sm font-bold text-content-muted main-900:text-end whitespace-nowrap">{dateTimeText(log.occurredAt, i18n.language)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal isOpen={!!opened} onClose={() => setOpened(null)} title={opened ? actionText(opened) : ''} maxWidth="lg">
        {opened && (
          <dl className="space-y-3 text-sm">
            <div><dt className="font-black text-content-muted">{t('saas.console.log_kind.' + opened.kind)}</dt>
              <dd className="font-bold text-content">{dateTimeText(opened.occurredAt, i18n.language)}</dd></div>
            {opened.byEmail && <dd><bdi dir="ltr" className="font-bold text-content break-all">{opened.byEmail}</bdi></dd>}
            <dd className="whitespace-pre-wrap break-words text-content">{detailsText(opened)}</dd>
          </dl>
        )}
      </Modal>
    </div>
  );
}
