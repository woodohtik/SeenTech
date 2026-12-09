import { describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase/client', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } } }));

import { blogAlerts } from './blogGitHubAlerts';
import { BLOG_GH_MESSAGE, type BlogStatus } from '../../shared/blogGitHubCodes';

// seen-blog-github-token-task.md, phase 2 item 3 and phase 3 item 1: the platform admin's bell.
// An alert's id carries its stage, as the shop deletion alerts do: each stage is announced once.
const now = new Date('2026-12-09T09:00:00Z');
const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();
const status = (patch: Partial<BlogStatus> = {}): BlogStatus => ({
  github: { code: null, tokenExpiresAt: inDays(200) },
  lastPublishAt: null,
  sweepFailure: null,
  writesAllowed: true,
  ...patch,
});

describe('the bell\'s blog alerts', () => {
  it('nothing while the key is far from its end and the publishing works', () => {
    expect(blogAlerts(status(), now)).toEqual([]);
    expect(blogAlerts(status({ github: { code: null, tokenExpiresAt: null } }), now)).toEqual([]);
  });

  it('14 days before the end, once; and again 3 days before', () => {
    const soon = blogAlerts(status({ github: { code: null, tokenExpiresAt: inDays(10) } }), now);
    expect(soon).toHaveLength(1);
    expect(soon[0]).toMatchObject({ type: 'blog_github', title: 'مفتاح GitHub للمدونة ينتهي قريب' });
    expect(soon[0].message).toContain('BLOG_GITHUB_TOKEN');
    const urgent = blogAlerts(status({ github: { code: null, tokenExpiresAt: inDays(2) } }), now);
    expect(urgent[0].title).toBe('مفتاح GitHub للمدونة ينتهي خلال أيام');
    expect(urgent[0].id).not.toBe(soon[0].id);
    // The same stage of the same key is the same alert: read once, not shown again.
    const nextDay = new Date(now.getTime() + 86_400_000);
    expect(blogAlerts(status({ github: { code: null, tokenExpiresAt: inDays(10) } }), nextDay)[0].id).toBe(soon[0].id);
  });

  it('a refused key: the link has stopped, once a day', () => {
    const [alert] = blogAlerts(status({ github: { code: 'BLOG-GH-AUTH', tokenExpiresAt: null } }), now);
    expect(alert).toMatchObject({ id: 'blog-gh-auth-2026-12-09', title: 'ربط المدونة مع GitHub متوقف', message: BLOG_GH_MESSAGE['BLOG-GH-AUTH'] });
  });

  it('a failed scheduled publishing, once a day, with its code; not twice with the refused key', () => {
    const failure = { code: 'BLOG-GH-AUTH' as const, at: '2026-12-09T08:45:00.000Z', day: '2026-12-09', since: '2026-12-08T10:00:00.000Z' };
    const alerts = blogAlerts(status({ github: { code: 'BLOG-GH-AUTH', tokenExpiresAt: null }, sweepFailure: failure }), now);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ id: 'blog-sweep-2026-12-09', title: 'النشر المجدول للمدونة فشل' });
    expect(alerts[0].message).toContain('BLOG-GH-AUTH');
    expect(alerts[0].message).toContain(BLOG_GH_MESSAGE['BLOG-GH-AUTH']);
  });

  it('a short wait from GitHub (rate, down) is no alert by itself', () => {
    expect(blogAlerts(status({ github: { code: 'BLOG-GH-RATE', tokenExpiresAt: null } }), now)).toEqual([]);
    expect(blogAlerts(status({ github: { code: 'BLOG-GH-DOWN', tokenExpiresAt: null } }), now)).toEqual([]);
  });
});
