import { supabase } from '../../lib/supabase/client';
import { loadBlogAlerts } from './blogGitHubAlerts';

/**
 * The platform admin's alerts that carry a duty with a time on it
 * (seen-legal-final-decisions-2026-12-07.md, phase 2 items 2 and 4):
 *  - a new subscription request (moved here from SaaSLayout.tsx, as it was);
 *  - a transfer proof that has waited more than two business days for review
 *    (the terms promise activation within three);
 *  - a shop whose 90 days have ended: it is due for deletion within 30 days,
 *    and nothing deletes it but the founder's own confirmation (the list is on
 *    the licenses page, admin/ShopsDueDeletion.tsx);
 *  - the blog's key with GitHub near its end or refused, and a failed
 *    scheduled publishing (seen-blog-github-token-task.md: blogGitHubAlerts.ts).
 */
export interface DutyAlert {
  id: string;
  type: 'subscription_request' | 'proof_overdue' | 'shop_deletion_due' | 'blog_github';
  title: string;
  message: string;
  date: string;
  read: boolean;
  tenantId: string;
}

type T = (key: string, options?: Record<string, unknown>) => string;

export const PROOF_REVIEW_BUSINESS_DAYS = 2;
/** From this many days before the end of the 30, a due shop is announced again. */
export const DELETION_SOON_DAYS = 10;

// Riyadh's calendar day (UTC+3, no summer time), as a count of days.
const RIYADH_OFFSET_MS = 3 * 3_600_000;
const dayIndex = (d: Date) => Math.floor((d.getTime() + RIYADH_OFFSET_MS) / 86_400_000);
// Day 0 (1 January 1970) was a Thursday. Friday and Saturday are the weekend.
const isBusinessDay = (index: number) => { const dow = (index + 4) % 7; return dow !== 5 && dow !== 6; };

/** The working days (Sunday to Thursday, Riyadh) after the day of `from`, up to the day of `now`. */
export function businessDaysSince(from: Date, now: Date): number {
  const end = dayIndex(now);
  let n = 0;
  for (let i = Math.max(dayIndex(from), end - 400) + 1; i <= end; i++) if (isBusinessDay(i)) n++;
  return n;
}

export interface PendingRequest { id: string; tenant_name: string | null; plan_name: string | null; created_at: string; proof_url?: string | null }

export function requestAlerts(requests: PendingRequest[], now: Date, t: T): DutyAlert[] {
  const alerts: DutyAlert[] = [];
  for (const req of requests) {
    const name = req.tenant_name || t('saas.default_subscriber_name');
    alerts.push({
      id: `subreq-${req.id}`,
      type: 'subscription_request',
      title: t('saas.notif_subscription_request_title', { defaultValue: 'طلب اشتراك جديد' }),
      message: t('saas.notif_subscription_request_msg', { name, plan: req.plan_name, defaultValue: `${name} يطلب تفعيل باقة ${req.plan_name}` }),
      date: req.created_at,
      read: false,
      tenantId: '',
    });
    const days = businessDaysSince(new Date(req.created_at), now);
    if (req.proof_url && days > PROOF_REVIEW_BUSINESS_DAYS) {
      alerts.push({
        id: `proof-overdue-${req.id}`,
        type: 'proof_overdue',
        title: t('saas.notif_proof_overdue_title', { defaultValue: 'إثبات تحويل ينتظر المراجعة' }),
        message: t('saas.notif_proof_overdue_msg', { name, days, defaultValue: `إثبات تحويل ${name} بدون مراجعة منذ ${days} أيام عمل. راجعه من صفحة الاشتراكات.` }),
        // Shown at the top: the newest of the alerts is the lateness, not the request.
        date: now.toISOString(),
        read: false,
        tenantId: '',
      });
    }
  }
  return alerts;
}

export interface DueShopLite { tenant_id: string; name: string; is_due: boolean; days_to_deadline: number; data_kept_until: string; delete_by: string }

export function deletionAlerts(rows: DueShopLite[], t: T): DutyAlert[] {
  return rows.filter((r) => r.is_due).map((r) => {
    const stage = r.days_to_deadline <= 0 ? 'late' : r.days_to_deadline <= DELETION_SOON_DAYS ? 'soon' : 'due';
    return {
      // The stage is part of the id: a shop read as "due" is announced again near the end of the 30 days.
      id: `shopdel-${r.tenant_id}-${stage}`,
      type: 'shop_deletion_due' as const,
      title: stage === 'late'
        ? t('saas.notif_shop_deletion_late_title', { defaultValue: 'محل تجاوز مهلة الحذف' })
        : t('saas.notif_shop_deletion_title', { defaultValue: 'محل مستحق الحذف' }),
      message: stage === 'late'
        ? t('saas.notif_shop_deletion_late_msg', { name: r.name, days: -r.days_to_deadline, defaultValue: `${r.name}: انتهت مهلة الثلاثين يوماً منذ ${-r.days_to_deadline} يوم. الحذف بتأكيدك من صفحة التراخيص.` })
        : t('saas.notif_shop_deletion_msg', { name: r.name, days: r.days_to_deadline, defaultValue: `${r.name}: باقي ${r.days_to_deadline} يوم على نهاية مهلة الحذف. الحذف بتأكيدك من صفحة التراخيص.` }),
      date: stage === 'due' ? r.data_kept_until : new Date().toISOString(),
      read: false,
      tenantId: r.tenant_id,
    };
  });
}

/** Reads the pending requests and the shops due for deletion, and turns them into alerts. */
export async function loadFounderDutyAlerts(t: T, now: Date = new Date(), loadDue?: () => Promise<unknown[]>): Promise<DutyAlert[]> {
  // The three at once (seen-superadmin-audit-2026-12-10-task.md, phase 4): they were one after another.
  // The deletion list is the super admin's: the other roles of the team are refused, and see no such alert.
  const [{ data: pending, error }, { data: due, error: dueError }, blog] = await Promise.all([
    supabase.from('subscription_requests').select('id, tenant_name, plan_name, created_at, proof_url').eq('status', 'pending'),
    // The licenses page reads the same list: the caller can share one read (superadmin/adminData.ts).
    loadDue ? loadDue().then((data) => ({ data, error: null }), (error: unknown) => ({ data: null, error })) : supabase.rpc('admin_shops_due_deletion'),
    loadBlogAlerts(now),
  ]);
  if (error) throw error;
  return [
    ...requestAlerts((pending || []) as PendingRequest[], now, t),
    ...(dueError ? [] : deletionAlerts((due || []) as DueShopLite[], t)),
    ...blog,
  ];
}
