/**
 * The reply when GitHub refuses one of the blog screen's requests
 * (seen-blog-github-token-task.md, phase 1): a 502 with a fixed code and its
 * Arabic message (src/shared/blogGitHubCodes.ts). GitHub's own English text
 * goes to the log only, and nothing of the key goes anywhere.
 */
import { BlogGitHubError } from './blogGitHub.ts';
import { logger } from './logger.ts';
import { BLOG_GH_MESSAGE, type BlogGitHubCode } from '../shared/blogGitHubCodes.ts';

export function blogGitHubCode(err: unknown): BlogGitHubCode {
  if (err instanceof BlogGitHubError) {
    if (err.kind === 'auth') return 'BLOG-GH-AUTH';
    if (err.kind === 'rate_limit') return 'BLOG-GH-RATE';
    if (err.status === 409 || err.status === 422) return 'BLOG-GH-CONFLICT';
  }
  // A network failure (fetch throws), GitHub's own 5xx, or anything else: GitHub could not be reached.
  return 'BLOG-GH-DOWN';
}

export function respondWithBlogGitHubFailure(res: { status: (c: number) => { json: (b: unknown) => unknown } }, err: unknown, where: string): void {
  const code = blogGitHubCode(err);
  logger.warn({ code, where, status: err instanceof BlogGitHubError ? err.status : undefined, github: err instanceof Error ? err.message.slice(0, 200) : undefined }, '[blog] GitHub refused a request');
  res.status(502).json({ error: BLOG_GH_MESSAGE[code], code });
}
