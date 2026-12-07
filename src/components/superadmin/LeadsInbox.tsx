import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Inbox } from 'lucide-react';
import { fetchLeads, groupBySource, isNewLead, LEAD_STATUSES, setLeadStatus, shownStatus, type Lead } from './leadsData';

/**
 * «الطلبات الواردة» on /admin/subscriptions (seen-seo-home-landing-pages-task.md
 * phase 4 item 5): demo requests and waiting-page sign-ups, by source, with
 * their status and a count of the new ones.
 */
export default function LeadsInbox() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: leads = [], isLoading, error } = useQuery({ queryKey: ['admin_leads'], queryFn: fetchLeads });
  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: (typeof LEAD_STATUSES)[number] }) => setLeadStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin_leads'] }),
  });
  const newCount = leads.filter(isNewLead).length;
  const detail = (l: Lead) => [
    l.city,
    l.interest ? t(`leads_inbox.interest.${l.interest}`, l.interest) : null,
    l.business_type && !l.interest ? t(`leads_inbox.activity.${l.business_type}`, l.business_type) : null,
  ].filter(Boolean).join(' · ');

  return (
    <section className="bg-surface rounded-3xl border border-border shadow-sm p-5 space-y-4" data-testid="admin-leads">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-black text-content flex items-center gap-2"><Inbox size={20} />{t('leads_inbox.title')}</h2>
        <span className="text-sm font-black text-warning" data-testid="admin-leads-new">{t('leads_inbox.new_count', { count: newCount })}</span>
      </header>
      {isLoading && <p className="text-sm text-content-muted">{t('leads_inbox.loading')}</p>}
      {error && <p className="text-sm text-danger">{t('leads_inbox.error')}</p>}
      {!isLoading && !error && leads.length === 0 && <p className="text-sm text-content-muted">{t('leads_inbox.empty')}</p>}
      {groupBySource(leads).map((g) => (
        <div key={g.source} className="space-y-2">
          <h3 className="text-sm font-black text-content-muted">{t(`leads_inbox.source.${g.source}`, g.source)} ({g.leads.length})</h3>
          <ul className="divide-y divide-border border border-border rounded-2xl">
            {g.leads.map((l) => (
              <li key={l.id} className="p-3 flex flex-col main-640:flex-row main-640:items-center gap-2 justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-black text-content truncate">{l.name}</p>
                  <p className="text-sm text-content-muted" dir="ltr">{l.phone}</p>
                  {detail(l) && <p className="text-sm text-content-muted">{detail(l)}</p>}
                  <p className="text-sm text-content-muted">{l.created_at.slice(0, 10)}</p>
                </div>
                <select
                  className="text-sm rounded-xl border border-border bg-surface px-3 py-2"
                  aria-label={t('leads_inbox.status_label')}
                  value={shownStatus(l)}
                  disabled={move.isPending}
                  onChange={(e) => move.mutate({ id: l.id, status: e.target.value as (typeof LEAD_STATUSES)[number] })}
                >
                  {LEAD_STATUSES.map((s) => <option key={s} value={s}>{t(`leads_inbox.status.${s}`)}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
