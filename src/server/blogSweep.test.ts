import { describe, expect, it, vi } from 'vitest';
import { BLOG_PENDING_TAG, runBlogSweep } from './blogSweep';

// seen-vercel-usage-round2-task.md, phase 3: the sweep (every 15 minutes) and
// «انشر الآن» build the blog once for every pending post, and for a post that
// came due on its schedule; otherwise nothing.
const articles = (dates: string[]) => dates.map((publishDate) => ({ frontmatter: { publishDate } }));
const now = new Date('2026-11-29T12:00:00Z');
const last = new Date('2026-11-29T11:45:00Z');

describe('runBlogSweep', () => {
  it('pending posts: one rebuild', async () => {
    const rebuild = vi.fn(async () => {});
    const r = await runBlogSweep({ headMessage: async () => `feat(blog): add مقال ${BLOG_PENDING_TAG}`, articles: async () => [], lastSweepAt: last, now, rebuild });
    expect(r).toEqual({ rebuilt: true, reason: 'pending' });
    expect(rebuild).toHaveBeenCalledTimes(1);
  });
  it('nothing pending, nothing due: no rebuild', async () => {
    const rebuild = vi.fn(async () => {});
    const r = await runBlogSweep({ headMessage: async () => 'chore(blog): rebuild trigger', articles: async () => articles(['2026-11-01T00:00:00Z']), lastSweepAt: last, now, rebuild });
    expect(r).toEqual({ rebuilt: false, reason: 'none' });
    expect(rebuild).not.toHaveBeenCalled();
  });
  it('a scheduled post that came due since the last sweep: one rebuild (as before)', async () => {
    const rebuild = vi.fn(async () => {});
    const r = await runBlogSweep({ headMessage: async () => 'chore(blog): rebuild trigger', articles: async () => articles(['2026-11-29T11:50:00Z']), lastSweepAt: last, now, rebuild });
    expect(r).toEqual({ rebuilt: true, reason: 'due' });
    expect(rebuild).toHaveBeenCalledTimes(1);
  });
  it('a post scheduled later: not yet', async () => {
    const rebuild = vi.fn(async () => {});
    expect((await runBlogSweep({ headMessage: async () => 'x', articles: async () => articles(['2026-12-01T00:00:00Z']), lastSweepAt: last, now, rebuild })).rebuilt).toBe(false);
  });
  it('«انشر الآن» (force): one rebuild even with nothing pending', async () => {
    const rebuild = vi.fn(async () => {});
    expect(await runBlogSweep({ headMessage: async () => 'x', articles: async () => [], lastSweepAt: last, now, rebuild, force: true })).toEqual({ rebuilt: true, reason: 'now' });
  });
});
