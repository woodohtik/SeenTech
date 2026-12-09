import { describe, expect, it, vi } from 'vitest';
import { BlogGitHubError } from './blogGitHub';
import {
  BlogSweepError, LAST_PUBLISH_KEY, SWEEP_FAILURE_KEY, noteSweepFailure, noteSweepSuccess, readBlogStatus, riyadhDay, sweepFailureReply,
  type SettingsStore,
} from './blogHealth';
import { BLOG_GH_MESSAGE } from '../shared/blogGitHubCodes';

// seen-blog-github-token-task.md, phases 2 and 3: the scheduled publishing does not fail in silence,
// and the blog screen and the platform admin's bell can read how the link with GitHub is.
function memoryStore(initial: Record<string, unknown> = {}): SettingsStore & { data: Record<string, unknown> } {
  const data = { ...initial };
  return { data, get: async (key) => data[key] ?? null, set: async (key, value) => { data[key] = value; } };
}

const refused = new BlogGitHubError('Bad credentials', 401, 'auth');

describe('a failed sweep', () => {
  it('is reported once a day, with its code, and kept for the bell', async () => {
    const store = memoryStore();
    const report = vi.fn();
    const morning = new Date('2026-12-09T05:00:00Z');
    const first = await noteSweepFailure(refused, morning, store, report);
    expect(first).toEqual({ code: 'BLOG-GH-AUTH', at: morning.toISOString(), day: '2026-12-09', since: morning.toISOString() });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][1]).toMatchObject({ code: 'BLOG-GH-AUTH' });

    // Every 15 minutes the same day: kept, not reported again.
    for (let i = 1; i <= 4; i++) await noteSweepFailure(refused, new Date(morning.getTime() + i * 15 * 60_000), store, report);
    expect(report).toHaveBeenCalledTimes(1);
    expect(store.data[SWEEP_FAILURE_KEY]).toMatchObject({ code: 'BLOG-GH-AUTH', since: morning.toISOString(), at: '2026-12-09T06:00:00.000Z' });

    // The next day (Riyadh): reported again.
    await noteSweepFailure(refused, new Date('2026-12-09T21:30:00Z'), store, report);
    expect(report).toHaveBeenCalledTimes(2);
    expect(store.data[SWEEP_FAILURE_KEY]).toMatchObject({ day: '2026-12-10', since: morning.toISOString() });
  });

  it('a success clears it, and a success with nothing to clear writes nothing', async () => {
    const store = memoryStore({ [SWEEP_FAILURE_KEY]: { code: 'BLOG-GH-AUTH', at: 'x', day: 'y', since: 'x' } });
    await noteSweepSuccess(store);
    expect(store.data[SWEEP_FAILURE_KEY]).toEqual({});
    const set = vi.spyOn(store, 'set');
    await noteSweepSuccess(store);
    expect(set).not.toHaveBeenCalled();
  });

  it('«انشر الآن» and the cron say it with the code and the Arabic message', () => {
    expect(sweepFailureReply(new BlogSweepError('BLOG-GH-AUTH', refused))).toEqual({ status: 502, body: { error: BLOG_GH_MESSAGE['BLOG-GH-AUTH'], code: 'BLOG-GH-AUTH' } });
    expect(sweepFailureReply(new Error('boom'))).toEqual({ status: 502, body: { error: BLOG_GH_MESSAGE['BLOG-GH-DOWN'], code: 'BLOG-GH-DOWN' } });
  });

  it('Riyadh\'s day turns at 21:00 UTC', () => {
    expect(riyadhDay(new Date('2026-12-09T20:59:00Z'))).toBe('2026-12-09');
    expect(riyadhDay(new Date('2026-12-09T21:00:00Z'))).toBe('2026-12-10');
  });
});

describe('the status the blog screen and the bell read', () => {
  it('the key works: when it ends, the last publish, and no failure', async () => {
    const store = memoryStore({ [LAST_PUBLISH_KEY]: '2026-12-09T04:20:00.000Z', [SWEEP_FAILURE_KEY]: {} });
    const status = await readBlogStatus({ head: async () => ({ tokenExpiresAt: '2027-12-09T08:00:00.000Z' }), store, writesAllowed: true });
    expect(status).toEqual({
      github: { code: null, tokenExpiresAt: '2027-12-09T08:00:00.000Z' },
      lastPublishAt: '2026-12-09T04:20:00.000Z',
      sweepFailure: null,
      writesAllowed: true,
    });
  });

  it('the key is refused: its code, and the failed sweep', async () => {
    const failure = { code: 'BLOG-GH-AUTH', at: '2026-12-09T06:00:00.000Z', day: '2026-12-09', since: '2026-12-08T09:00:00.000Z' };
    const store = memoryStore({ [SWEEP_FAILURE_KEY]: failure });
    const status = await readBlogStatus({ head: async () => { throw refused; }, store, writesAllowed: false });
    expect(status.github).toEqual({ code: 'BLOG-GH-AUTH', tokenExpiresAt: null });
    expect(status.lastPublishAt).toBeNull();
    expect(status.sweepFailure).toEqual(failure);
    expect(status.writesAllowed).toBe(false);
  });

  it('the settings cannot be read: the GitHub part is still answered', async () => {
    const store: SettingsStore = { get: async () => { throw new Error('db down'); }, set: async () => {} };
    const status = await readBlogStatus({ head: async () => ({ tokenExpiresAt: null }), store, writesAllowed: true });
    expect(status).toMatchObject({ github: { code: null }, lastPublishAt: null, sweepFailure: null });
  });
});
