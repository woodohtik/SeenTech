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

// seen-cron-timers-to-database-task.md, phase 2: GitHub's backup timer and the database's may call the sweep
// in the same minute. The first takes it (app_claim_blog_sweep) and reads the last sweep only then; the other
// answers «busy» without reading GitHub: one build, not two.
describe('two sweeps in the same minute', () => {
  it('one rebuild; the other is busy and reads nothing', async () => {
    let taken = false;
    let lastSweep = last;
    const claim = async () => { if (taken) return false; taken = true; return true; };
    const rebuild = vi.fn(async () => { lastSweep = now; });
    const headMessage = vi.fn(async () => 'chore(blog): rebuild trigger');
    const sweep = () => runBlogSweep({ headMessage, articles: async () => articles(['2026-11-29T11:50:00Z']), lastSweepAt: async () => lastSweep, now, rebuild, claim });
    const results = await Promise.all([sweep(), sweep()]);
    expect(rebuild).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.reason).sort()).toEqual(['busy', 'due']);
    expect(headMessage).toHaveBeenCalledTimes(1);
  });

  it('the last sweep is read after the claim, so a later sweep sees the build already made', async () => {
    let lastSweep = last;
    const rebuild = vi.fn(async () => { lastSweep = now; });
    const deps = { headMessage: async () => 'x', articles: async () => articles(['2026-11-29T11:50:00Z']), lastSweepAt: async () => lastSweep, now, rebuild, claim: async () => true };
    expect((await runBlogSweep(deps)).reason).toBe('due');
    expect((await runBlogSweep(deps)).reason).toBe('none');
    expect(rebuild).toHaveBeenCalledTimes(1);
  });

  it('«انشر الآن» does not wait for the claim', async () => {
    const claim = vi.fn(async () => false);
    expect(await runBlogSweep({ headMessage: async () => 'x', articles: async () => [], lastSweepAt: last, now, rebuild: async () => {}, claim, force: true })).toEqual({ rebuilt: true, reason: 'now' });
    expect(claim).not.toHaveBeenCalled();
  });
});
