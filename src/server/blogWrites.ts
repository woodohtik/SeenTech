/**
 * The blog is written from production only (the founder, 30 Nov 2026).
 *
 * Staging is a Vercel preview with its own BLOG_GITHUB_BRANCH: when it saved
 * an article or ran the sweep it committed to the staging branch, and the
 * sweep's rebuild marker (content/blog/.rebuild-trigger) written on main and
 * on staging in the same second stopped the release PR (#10) with a
 * conflict. On a preview nothing is written to git; production and a local
 * run are unchanged. Reading the articles still works everywhere.
 */
export const BLOG_PRODUCTION_ONLY = 'المدونة تُكتب من الموقع الأساسي فقط (www.seentech.io)، لا من staging.';

export function blogWritesAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV !== 'preview';
}

/** The reply when a write is refused on a preview. */
export function refuseBlogWrite(res: { status: (c: number) => { json: (b: unknown) => unknown } }) {
  res.status(403).json({ error: BLOG_PRODUCTION_ONLY, code: 'blog_production_only' });
}
