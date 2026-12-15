import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { CreditCard, Headphones, ShieldCheck, Store } from 'lucide-react';
import { cn, formatCurrency } from '../../../lib/utils';
import { localeOf } from '../../../lib/direction';
import { useTenantTimeline, type TimelineRow } from './tenantPageData';

const KIND_LOOK: Record<TimelineRow['kind'], { icon: React.ReactNode; tone: string }> = {
  shop: { icon: <Store size={16} aria-hidden />, tone: 'bg-info/10 text-info' },
  admin: { icon: <ShieldCheck size={16} aria-hidden />, tone: 'bg-brand/10 text-brand' },
  money: { icon: <CreditCard size={16} aria-hidden />, tone: 'bg-success/10 text-success' },
  support: { icon: <Headphones size={16} aria-hidden />, tone: 'bg-warning/10 text-warning' },
};
export const TIMELINE_KINDS = ['shop', 'admin', 'money', 'support'] as const;

/** One timeline line in words: the shop's own actions keep the names the shop's activity log gives them. */
export function timelineTitle(row: TimelineRow, t: TFunction): string {
  const [head, rest] = [row.title_key.split('.')[0], row.title_key.split('.').slice(1).join('.')];
  const p = (row.params ?? {}) as Record<string, unknown>;
  if (head === 'activity') {
    return t(`settings_page.staff.activity.${rest}`, { defaultValue: '' })
      || t(`saas.console.activity_actions.${rest}`, { defaultValue: t('saas.console.activity_actions.other') });
  }
  if (head === 'audit') {
    if (rest === 'tenant_profile_updated') {
      const fields = Object.keys((p.changes as Record<string, unknown>) ?? {}).map((f) => t(`saas.tenant_page.fields.${f}`, { defaultValue: f }));
      return t('saas.tenant_page.timeline.profile_updated', { fields: fields.join('، ') });
    }
    return t(`saas.console.log_actions.${rest}`, { defaultValue: t('saas.console.log_actions.other') });
  }
  if (head === 'subscription_request' || head === 'support_request') {
    return t(`saas.tenant_page.timeline.${head}`, { status: t(`saas.tenant_page.request_status.${rest}`, { defaultValue: rest }) });
  }
  return t(`saas.tenant_page.timeline.${row.title_key}`, { ...p, defaultValue: t('saas.console.activity_actions.other') });
}

/** The details a line carries beyond its title: the note's text, a payment's amount, the old and new values. */
function timelineDetail(row: TimelineRow, t: TFunction): string | null {
  const p = (row.params ?? {}) as Record<string, unknown>;
  if (row.title_key === 'note_added') return String(p.body ?? '');
  if (row.title_key === 'audit.tenant_profile_updated' && p.changes) {
    return Object.entries(p.changes as Record<string, { old: unknown; new: unknown }>)
      .map(([f, c]) => `${t(`saas.tenant_page.fields.${f}`, { defaultValue: f })}: ${String(c.old ?? '—')} ← ${String(c.new ?? '—')}`)
      .join(' · ');
  }
  if (p.amount != null) return formatCurrency(Number(p.amount));
  if (p.number != null) return `#${p.number}${p.total != null ? ` · ${formatCurrency(Number(p.total))}` : ''}`;
  if (p.minutes != null) return t('saas.tenant_page.minutes', { count: Number(p.minutes) });
  return null;
}

export function TimelineList({ rows }: { rows: TimelineRow[] }) {
  const { t, i18n } = useTranslation();
  if (!rows.length) return <p className="py-6 text-center text-sm font-bold text-content-muted">{t('saas.tenant_page.timeline.empty')}</p>;
  return (
    <ol className="divide-y divide-border" data-timeline>
      {rows.map((r, i) => {
        const look = KIND_LOOK[r.kind] ?? KIND_LOOK.shop;
        const detail = timelineDetail(r, t);
        return (
          <li key={`${r.occurred_at}-${i}`} className="py-3 flex gap-3" data-kind={r.kind}>
            <span className={cn('size-8 shrink-0 rounded-full flex items-center justify-center', look.tone)}>{look.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-content">{timelineTitle(r, t)}</p>
              {detail && <p className="text-sm font-bold text-content-muted break-words">{detail}</p>}
              <p className="text-sm font-bold text-content-muted mt-0.5">
                {r.actor_name && <span>{r.actor_name}{r.actor_role ? ` (${t(`saas.console.roles.${r.actor_role}`, { defaultValue: t(`permissions.roles.${r.actor_role}.name`, { defaultValue: r.actor_role }) })})` : ''} · </span>}
                <time dateTime={r.occurred_at}>{new Date(r.occurred_at).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' })}</time>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The whole timeline: chips to filter by kind, and «تحميل المزيد». */
export default function Timeline({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<string | null>(null);
  const q = useTenantTimeline(tenantId, kind ? [kind] : null);
  const rows = q.data?.pages.flat() ?? [];
  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto pb-1" data-scroll-chips role="group" aria-label={t('saas.tenant_page.timeline.filter')}>
        {[null, ...TIMELINE_KINDS].map((k) => (
          <button
            key={k ?? 'all'}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cn('h-9 px-4 rounded-full text-sm font-bold whitespace-nowrap border',
              kind === k ? 'bg-brand text-white border-brand' : 'bg-surface border-border text-content hover:bg-surface-muted')}
          >
            {t(`saas.tenant_page.timeline.kinds.${k ?? 'all'}`)}
          </button>
        ))}
      </div>
      {q.isLoading ? <div className="h-40 rounded-xl bg-surface-muted animate-pulse" />
        : q.isError ? <p className="text-sm font-bold text-danger">{t('saas.tenant_page.load_failed')}</p>
          : <TimelineList rows={rows} />}
      {q.hasNextPage && (
        <button type="button" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage}
          className="w-full h-10 rounded-xl border border-border text-sm font-bold hover:bg-surface-muted disabled:opacity-50">
          {t('saas.tenant_page.timeline.more')}
        </button>
      )}
    </div>
  );
}
