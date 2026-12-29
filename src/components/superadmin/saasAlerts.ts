import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Plan, Tenant } from '../../types';
import { getSubscriptionInfo } from '../../utils/tenantSubscription';
import { loadFounderDutyAlerts, type DutyAlert } from '../admin/founderDutyAlerts';
import { dueDeletionQuery, useAdminPlans, useAdminTenants } from './adminData';
import { budgetAlert, loadBudgetState } from './assistant/budgetAlert';

/**
 * The platform header's bell (seen-superadmin-audit-2026-12-10-task.md,
 * phases 1 and 4). The shops' alerts come from each shop's real state
 * (getSubscriptionInfo: trial_ends_at, subscription_end_date) -- not from
 * «14 days for a free plan, 365 otherwise» -- and are dated at the real end,
 * not at a random hour. The shops and plans are the screens' shared queries,
 * so the bell reads nothing a page has already read.
 */
export interface SaaSAlert {
  id: string;
  type: 'new_tenant' | 'trial_expiring' | 'assistant_budget' | DutyAlert['type'];
  title: string;
  message: string;
  date: string;
  read: boolean;
  tenantId: string;
}

type T = (key: string, options?: Record<string, unknown>) => string;
const DAY = 86_400_000;

export function tenantAlerts(tenants: Tenant[], plans: Plan[], now: Date, t: T): SaaSAlert[] {
  const out: SaaSAlert[] = [];
  for (const tenant of tenants) {
    if (tenant.isTest || tenant.trashedAt) continue;
    const created = new Date(tenant.createdAt);
    if (now.getTime() - created.getTime() <= 3 * DAY) {
      out.push({ id: `new-${tenant.id}`, type: 'new_tenant', title: t('saas.notif_new_tenant_title'), message: t('saas.notif_new_tenant_msg', { name: tenant.name }),
        date: String(tenant.createdAt), read: false, tenantId: tenant.id });
    }
    const info = getSubscriptionInfo(plans, tenant, now);
    if (info.daysLeft === null || !info.expiryDate) continue;
    const trialSoon = info.state === 'trial' && info.daysLeft > 0 && info.daysLeft <= 3;
    const paidSoon = info.state === 'paid' && info.daysLeft >= 0 && info.daysLeft <= 7;
    if (!trialSoon && !paidSoon) continue;
    const plan = plans.find((p) => p.id === tenant.planId);
    out.push({
      id: `sub-${tenant.id}`,
      type: 'trial_expiring',
      title: trialSoon ? t('saas.notif_trial_expiring_title') : t('saas.notif_subscription_expiring_title'),
      message: trialSoon
        ? t('saas.notif_trial_expiring_msg', { name: tenant.name, days: info.daysLeft })
        : t('saas.notif_subscription_expiring_msg', { plan: plan?.name || t('saas.plan_basic_default'), name: tenant.name, days: info.daysLeft }),
      date: info.expiryDate.toISOString(),
      read: false,
      tenantId: tenant.id,
    });
  }
  return out;
}

const READ_KEY = 'saas_read_notifications';
const readIds = (): string[] => { try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]'); } catch { return []; } };

/** The bell's alerts for the super admin and the support team; nothing is read for the other roles. */
export function useSaaSAlerts(userRole: string | null, t: T, lang: string) {
  const enabled = userRole === 'super_admin' || userRole === 'support_tech';
  const qc = useQueryClient();
  const tenants = useAdminTenants(enabled);
  const plans = useAdminPlans(enabled);
  const duty = useQuery({
    queryKey: ['admin', 'duty-alerts', lang],
    enabled,
    staleTime: 60_000,
    // Every 5 minutes, only while the tab is seen (react-query pauses it in the background).
    refetchInterval: 5 * 60_000,
    queryFn: () => loadFounderDutyAlerts(t, new Date(), () => qc.fetchQuery(dueDeletionQuery)),
  });
  // Salem's month against its budget: the super admin only (the route refuses the support team).
  const budget = useQuery({
    queryKey: ['admin', 'assistant-budget'],
    enabled: userRole === 'super_admin',
    staleTime: 60_000,
    refetchInterval: 15 * 60_000,
    queryFn: loadBudgetState,
  });
  const [read, setRead] = useState<string[]>(readIds);

  const alerts = useMemo(() => {
    if (!enabled) return [];
    const spend = budgetAlert(budget.data, t);
    const all: SaaSAlert[] = [...(spend ? [spend] : []), ...(duty.data ?? []), ...tenantAlerts(tenants.data ?? [], plans.data ?? [], new Date(), t)];
    all.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return all.map((a) => ({ ...a, read: read.includes(a.id) }));
  }, [enabled, duty.data, budget.data, tenants.data, plans.data, read, t]);

  const save = (ids: string[]) => { localStorage.setItem(READ_KEY, JSON.stringify(ids)); setRead(ids); };
  return {
    alerts,
    unreadCount: alerts.filter((a) => !a.read).length,
    pendingRequests: (duty.data ?? []).filter((a) => a.type === 'subscription_request').length,
    markAllAsRead: () => save(alerts.map((a) => a.id)),
    markAsRead: (id: string) => { if (!read.includes(id)) save([...read, id]); },
  };
}
