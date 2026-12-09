/**
 * What the blog screen says about its link with GitHub (seen-blog-github-token-task.md):
 *  - BlogGitHubProblem: GitHub refused, with the reason, the fix and the code
 *    (phase 1); shown in place of «لا توجد مقالات بعد».
 *  - TokenExpiryLine: when the key ends; yellow from 14 days, red from 3 (phase 2).
 *  - LastPublishLine: the last successful publish, under «انشر الآن» (phase 3).
 */
import React from 'react';
import { AlertTriangle, KeyRound } from 'lucide-react';
import { BLOG_GH_MESSAGE, tokenExpiryStage, type BlogGitHubCode } from '../../shared/blogGitHubCodes';
import { formatBlogDay } from './blogGitHubAlerts';

export function BlogGitHubProblem({ code }: { code: BlogGitHubCode }): React.JSX.Element {
  return (
    <div role="alert" data-testid="blog-github-problem" className="m-6 flex items-start gap-3 rounded-2xl border border-danger/40 bg-danger/5 p-5 text-start">
      <AlertTriangle className="mt-0.5 shrink-0 text-danger" size={22} aria-hidden="true" />
      <div className="space-y-1">
        <p className="text-sm font-black text-content">{BLOG_GH_MESSAGE[code]}</p>
        <p className="text-sm font-bold text-content-muted" dir="rtl">رمز الخطأ: <span dir="ltr">{code}</span></p>
      </div>
    </div>
  );
}

const STAGE_CLASS = { ok: 'text-content-muted', soon: 'text-warning', urgent: 'text-danger', expired: 'text-danger' } as const;

export function TokenExpiryLine({ expiresAt, now = new Date() }: { expiresAt: string | null; now?: Date }): React.JSX.Element | null {
  const stage = tokenExpiryStage(expiresAt, now);
  if (!stage || !expiresAt) return null;
  return (
    <p data-testid="blog-token-expiry" data-stage={stage} className={`flex items-center gap-2 text-sm font-bold ${STAGE_CLASS[stage]}`}>
      <KeyRound size={16} aria-hidden="true" />
      {stage === 'expired' ? 'مفتاح GitHub انتهى ' : 'مفتاح GitHub ينتهي '}
      {formatBlogDay(expiresAt)}
    </p>
  );
}

export function LastPublishLine({ at }: { at: string | null | undefined }): React.JSX.Element | null {
  if (!at) return null;
  const when = new Date(at).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  return <p className="text-sm font-bold text-content-muted">آخر نشر ناجح: {when}</p>;
}
