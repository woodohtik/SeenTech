import React from 'react';
import { useTranslation } from 'react-i18next';
import { Building2 } from 'lucide-react';
import { Icon } from '../../../ui/Icon';
import { localeOf } from '../../../../lib/direction';
import { cn } from '../../../../lib/utils';
import { useTenantSection, type TenantPageData } from '../tenantPageData';
import { SectionState } from './SectionState';

interface StaffRow { id: string; name: string; role: string; status: string; branch: string | null; login: 'pin' | 'email' | 'none'; last_seen: string | null; actions_7d: number }
interface BranchRow { id: string; name: string; location: string | null; is_main: boolean; is_active: boolean; staff: number }
interface TeamSection { staff: StaffRow[]; branches: BranchRow[] }

/** «الفريق والفروع»: the shop's people (name, job, state, how they sign in, last seen) and its branches. */
export default function TeamTab({ page }: { page: TenantPageData }) {
  const { t, i18n } = useTranslation();
  const q = useTenantSection<TeamSection>(page.tenant.id, 'team');
  const seen = (iso: string | null) => (iso ? new Date(iso).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' }) : t('saas.tenant_page.never'));

  return (
    <div className="grid gap-4 main-1024:grid-cols-3">
      <section className="main-1024:col-span-2 bg-surface rounded-2xl border border-border p-5" data-team>
        <h2 className="text-base font-black text-content">{t('saas.tenant_page.team.staff')} {q.data ? `(${q.data.staff.length})` : ''}</h2>
        <SectionState q={q} empty={!q.data?.staff.length} emptyText={t('saas.tenant_page.team.no_staff')}>
          <ul className="mt-2 grid gap-2 main-640:grid-cols-2">
            {q.data?.staff.map((s) => (
              <li key={s.id} className="rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-black text-content truncate">{s.name}</p>
                  <span className={cn('text-sm font-black px-2 py-0.5 rounded-full', s.status === 'active' ? 'bg-[var(--seen-success-bg)] text-success' : 'bg-surface-muted text-content-muted')}>
                    {t(`saas.tenant_page.team.status.${s.status}`, { defaultValue: s.status })}
                  </span>
                </div>
                <p className="text-sm font-bold text-content-muted">
                  {t(`permissions.roles.${s.role}.name`, { defaultValue: s.role })}{s.branch ? ` · ${s.branch}` : ''} · {t(`saas.tenant_page.team.login.${s.login}`)}
                </p>
                <p className="text-sm font-bold text-content-muted mt-1">
                  {t('saas.tenant_page.team.last_seen')}: {seen(s.last_seen)} · {t('saas.tenant_page.team.actions_7d', { count: Number(s.actions_7d) })}
                </p>
              </li>
            ))}
          </ul>
        </SectionState>
      </section>
      <section className="bg-surface rounded-2xl border border-border p-5" data-branches>
        <h2 className="text-base font-black text-content">{t('saas.tenant_page.team.branches')}</h2>
        <SectionState q={q} empty={!q.data?.branches.length} emptyText={t('saas.tenant_page.team.no_branches')}>
          <ul className="mt-2 divide-y divide-border">
            {q.data?.branches.map((b) => (
              <li key={b.id} className="py-2.5 flex items-start gap-2">
                <Building2 size={18} className="mt-0.5 text-content-muted shrink-0" aria-hidden />
                <div className="min-w-0">
                  <p className="font-black text-content flex items-center gap-1">
                    {b.name}
                    {b.is_main && <Icon name="flag" size={14} className="text-warning" aria-label={t('saas.tenant_page.team.main_branch')} />}
                  </p>
                  <p className="text-sm font-bold text-content-muted">
                    {b.location || '—'} · {t('saas.tenant_page.team.branch_staff', { count: Number(b.staff) })}
                    {!b.is_active && ` · ${t('saas.tenant_page.team.status.inactive')}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </SectionState>
      </section>
    </div>
  );
}
