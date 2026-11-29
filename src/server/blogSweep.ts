/**
 * The blog's one build (seen-vercel-usage-round2-task.md, phase 3).
 *
 * A save commits with [blog-pending], and the Ignored Build Step
 * (scripts/vercel/ignore-build.sh) skips a push of pending posts only. The
 * sweep (/api/cron/blog-rebuild-sweep, every 15 minutes) -- or «انشر الآن»
 * -- then builds once for all of them: when the branch's last commit is
 * pending, or a scheduled post came due since the last sweep (as before).
 * The rebuild is one marker commit without the tag (touchRebuildMarker),
 * so it always builds, with or without a Deploy Hook.
 */
export const BLOG_PENDING_TAG = '[blog-pending]';

export interface BlogSweepDeps {
  headMessage: () => Promise<string>;
  articles: () => Promise<{ frontmatter: { publishDate?: string } }[]>;
  lastSweepAt: Date;
  now: Date;
  rebuild: () => Promise<void>;
  /** «انشر الآن»: build now, pending or not. */
  force?: boolean;
}

export async function runBlogSweep(d: BlogSweepDeps): Promise<{ rebuilt: boolean; reason: 'now' | 'pending' | 'due' | 'none' }> {
  if (d.force) { await d.rebuild(); return { rebuilt: true, reason: 'now' }; }
  if ((await d.headMessage()).includes(BLOG_PENDING_TAG)) { await d.rebuild(); return { rebuilt: true, reason: 'pending' }; }
  const due = (await d.articles()).some((a) => {
    const at = new Date(a.frontmatter.publishDate || '').getTime();
    return at > d.lastSweepAt.getTime() && at <= d.now.getTime();
  });
  if (due) { await d.rebuild(); return { rebuilt: true, reason: 'due' }; }
  return { rebuilt: false, reason: 'none' };
}
