/**
 * The blog's link with GitHub as the screen and the server both speak of it
 * (seen-blog-github-token-task.md). When GitHub refuses a request, the reply
 * carries one of these codes and its Arabic message: never GitHub's own
 * English text, never anything of the key.
 *
 * BLOG-GH-CONFLICT is not in the task's list of three: a file changed on
 * GitHub between reading and saving (409/422) is neither a refused key nor
 * GitHub out of reach, and saying either would send the writer the wrong way.
 */
export const BLOG_GH_CODES = ['BLOG-GH-AUTH', 'BLOG-GH-RATE', 'BLOG-GH-DOWN', 'BLOG-GH-CONFLICT'] as const;
export type BlogGitHubCode = (typeof BLOG_GH_CODES)[number];

export const BLOG_GH_MESSAGE: Record<BlogGitHubCode, string> = {
  'BLOG-GH-AUTH': 'ربط المدونة مع GitHub متوقف: مفتاح الوصول انتهى أو انسحب. حدّث BLOG_GITHUB_TOKEN في Vercel ثم أعد النشر.',
  'BLOG-GH-RATE': 'GitHub طلب نوقف شوي. جرّب بعد دقايق.',
  'BLOG-GH-DOWN': 'ما قدرنا نوصل لـ GitHub. جرّب بعد شوي.',
  'BLOG-GH-CONFLICT': 'الملف تغيّر في GitHub من مكان ثاني. افتحه من جديد وجرّب مرة ثانية.',
};

export function isBlogGitHubCode(value: unknown): value is BlogGitHubCode {
  return typeof value === 'string' && (BLOG_GH_CODES as readonly string[]).includes(value);
}

/** A failed sweep as it is kept (saas_settings 'blog_sweep_failure'): its code, when, Riyadh's day, and since when it fails. */
export interface SweepFailure { code: BlogGitHubCode; at: string; day: string; since: string }

/** GET /api/admin/blog/status: what the blog screen and the platform admin's bell read. */
export interface BlogStatus {
  github: { code: BlogGitHubCode | null; tokenExpiresAt: string | null };
  lastPublishAt: string | null;
  sweepFailure: SweepFailure | null;
  writesAllowed: boolean;
}

/** From 14 days before the key's end it is said in yellow, and from 3 in red (phase 2). */
export const TOKEN_SOON_DAYS = 14;
export const TOKEN_URGENT_DAYS = 3;
export type TokenExpiryStage = 'ok' | 'soon' | 'urgent' | 'expired';

export function tokenExpiryStage(expiresAt: string | null, now: Date): TokenExpiryStage | null {
  if (!expiresAt) return null;
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return null;
  const days = (end - now.getTime()) / 86_400_000;
  if (days <= 0) return 'expired';
  if (days <= TOKEN_URGENT_DAYS) return 'urgent';
  if (days <= TOKEN_SOON_DAYS) return 'soon';
  return 'ok';
}

/** Riyadh's calendar day (UTC+3, no summer time), as YYYY-MM-DD: "once a day" is counted on it. */
export function riyadhDay(d: Date): string {
  return new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}
