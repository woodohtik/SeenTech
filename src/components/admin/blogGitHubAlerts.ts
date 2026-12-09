/**
 * The blog's alerts in the platform admin's bell (seen-blog-github-token-task.md,
 * phase 2 item 3 and phase 3 item 1), from GET /api/admin/blog/status. As with
 * the shop deletion alerts (founderDutyAlerts.ts), an alert's id carries its
 * stage, and the bell keeps what was read: each stage is announced once.
 *  - the key ends within 14 days, then within 3;
 *  - the key is refused, or a scheduled publishing failed: once a day.
 * A short wait from GitHub (rate limit, out of reach) is no alert by itself:
 * if it lasts, the failed sweep says so.
 */
import { supabase } from '../../lib/supabase/client';
import { BLOG_GH_MESSAGE, riyadhDay, tokenExpiryStage, type BlogStatus } from '../../shared/blogGitHubCodes';
import type { DutyAlert } from './founderDutyAlerts';

export const formatBlogDay = (iso: string) =>
  new Date(iso).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' });

const RENEW = 'اعمل مفتاح جديد في GitHub وحطه في Vercel (BLOG_GITHUB_TOKEN) ثم أعد النشر، قبل ما توقف المدونة.';

export function blogAlerts(status: BlogStatus, now: Date): DutyAlert[] {
  const base = { type: 'blog_github' as const, read: false, tenantId: '' };
  const alerts: DutyAlert[] = [];
  const { tokenExpiresAt, code } = status.github;
  const stage = tokenExpiryStage(tokenExpiresAt, now);
  if (tokenExpiresAt && (stage === 'soon' || stage === 'urgent')) {
    alerts.push({
      ...base,
      id: `blog-token-${stage}-${tokenExpiresAt.slice(0, 10)}`,
      title: stage === 'soon' ? 'مفتاح GitHub للمدونة ينتهي قريب' : 'مفتاح GitHub للمدونة ينتهي خلال أيام',
      message: `ينتهي ${formatBlogDay(tokenExpiresAt)}. ${RENEW}`,
      date: now.toISOString(),
    });
  }
  const failure = status.sweepFailure;
  if (failure) {
    alerts.push({
      ...base,
      id: `blog-sweep-${failure.day}`,
      title: 'النشر المجدول للمدونة فشل',
      message: `${BLOG_GH_MESSAGE[failure.code]} (رمز الخطأ: ${failure.code})`,
      date: failure.at,
    });
  } else if (code === 'BLOG-GH-AUTH' || stage === 'expired') {
    alerts.push({ ...base, id: `blog-gh-auth-${riyadhDay(now)}`, title: 'ربط المدونة مع GitHub متوقف', message: BLOG_GH_MESSAGE['BLOG-GH-AUTH'], date: now.toISOString() });
  }
  return alerts;
}

/** The status as the super admin reads it; null when it cannot be read (another role of the team, offline). */
export async function fetchBlogStatus(): Promise<BlogStatus | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch('/api/admin/blog/status', { headers: { Authorization: `Bearer ${session?.access_token || ''}` } });
    if (!res.ok) return null;
    return (await res.json()) as BlogStatus;
  } catch {
    return null;
  }
}

export async function loadBlogAlerts(now: Date): Promise<DutyAlert[]> {
  const status = await fetchBlogStatus();
  return status ? blogAlerts(status, now) : [];
}
