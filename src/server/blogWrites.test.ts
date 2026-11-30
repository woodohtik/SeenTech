import { afterEach, describe, expect, test, vi } from 'vitest';
import { blogWritesAllowed, BLOG_PRODUCTION_ONLY } from './blogWrites.ts';
import { createArticle, updateArticle, deleteArticle } from './blogAdmin.ts';
import { sweepBlog } from './routes/cron.ts';
import * as blogGitHub from './blogGitHub.ts';
import * as blogDeployHook from './blogDeployHook.ts';

// The founder, 30 Nov 2026: articles are written from production only.
// Staging (a Vercel preview) writes nothing to git -- no article, no rebuild
// marker -- so main and staging never both change content/blog/ (the
// .rebuild-trigger conflict that stopped PR #10).
function mockRes() {
  const res: any = { statusCode: 200 };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  return res;
}

const article = { title: 'مقال', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' };
const editorCalls: [string, (res: any) => Promise<void>][] = [
  ['create', (res) => createArticle({ body: article } as any, res)],
  ['update', (res) => updateArticle({ params: { slug: 'مقال' }, body: article } as any, res)],
  ['delete', (res) => deleteArticle({ params: { slug: 'مقال' } } as any, res)],
];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('blogWritesAllowed', () => {
  test('production and a local run: yes', () => {
    expect(blogWritesAllowed({ VERCEL_ENV: 'production' })).toBe(true);
    expect(blogWritesAllowed({})).toBe(true);
  });
  test('staging (a Vercel preview): no', () => {
    expect(blogWritesAllowed({ VERCEL_ENV: 'preview' })).toBe(false);
  });
});

describe('on staging nothing is written to GitHub', () => {
  test.each(editorCalls)('the editor\'s %s is refused with the reason, before any GitHub call', async (_name, call) => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    const github = [
      vi.spyOn(blogGitHub, 'listBlogFiles'), vi.spyOn(blogGitHub, 'getBlogFile'),
      vi.spyOn(blogGitHub, 'createBlogFile'), vi.spyOn(blogGitHub, 'updateBlogFile'), vi.spyOn(blogGitHub, 'deleteBlogFile'),
    ];
    const res = mockRes();
    await call(res);
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ error: BLOG_PRODUCTION_ONLY, code: 'blog_production_only' });
    for (const spy of github) expect(spy).not.toHaveBeenCalled();
  });

  test('the sweep (and «انشر الآن») writes no rebuild marker', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    const marker = vi.spyOn(blogDeployHook, 'touchRebuildMarker');
    const head = vi.spyOn(blogGitHub, 'getBranchHeadMessage');
    expect(await sweepBlog(true)).toEqual({ rebuilt: false, reason: 'production-only' });
    expect(marker).not.toHaveBeenCalled();
    expect(head).not.toHaveBeenCalled();
  });
});
