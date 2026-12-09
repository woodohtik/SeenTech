import { afterEach, describe, expect, test, vi } from 'vitest';
import * as blogAdmin from './blogAdmin.ts';
import { fetchAllArticles, listArticles, getArticle, createArticle, updateArticle, deleteArticle, previewArticle } from './blogAdmin.ts';
import * as blogGitHub from './blogGitHub.ts';
import { parseArticleFrontmatter } from '../../scripts/blog/frontmatter.ts';
import * as blogDeployHook from './blogDeployHook.ts';
import { BlogGitHubError } from './blogGitHub.ts';

function mockRes() {
  const res: any = { statusCode: 200 };
  res.status = (c: number) => {
    res.statusCode = c;
    return res;
  };
  res.json = (b: any) => {
    res.body = b;
    return res;
  };
  return res;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fetchAllArticles', () => {
  test('fetchAllArticles parses every file listBlogFiles returns, including future-dated ones', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([{ name: 'a.md', sha: 's1' }]);
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({
      path: 'content/blog/a.md',
      sha: 's1',
      content:
        '---\ntitle: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2099-01-01T00:00:00Z"\nrelated: []\n---\n\nنص.',
    });
    const articles = await fetchAllArticles();
    expect(articles).toHaveLength(1);
    expect(articles[0].frontmatter.title).toBe('ق');
  });

  // Regression (C2): one unparseable file (malformed frontmatter here) must
  // not take down the whole Promise.all -- it should be skipped and logged,
  // with every other file still returned.
  test('fetchAllArticles skips a file that fails to parse and still returns the rest', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([
      { name: 'broken.md', sha: 's0' },
      { name: 'a.md', sha: 's1' },
    ]);
    vi.spyOn(blogGitHub, 'getBlogFile').mockImplementation(async (name: string) => {
      if (name === 'broken.md') {
        return {
          path: `content/blog/${name}`,
          sha: 's0',
          // Missing title/meta_description and an invalid cluster -- fails parseArticleFrontmatter.
          content: '---\ncluster: not-a-real-cluster\n---\n\nنص بلا عنوان.',
        };
      }
      return {
        path: `content/blog/${name}`,
        sha: 's1',
        content:
          '---\ntitle: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2099-01-01T00:00:00Z"\nrelated: []\n---\n\nنص.',
      };
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const articles = await fetchAllArticles();
    expect(articles).toHaveLength(1);
    expect(articles[0].slug).toBe('a');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('broken.md'), expect.anything());
  });
});

describe('listArticles', () => {
  test('listArticles marks a future publishDate as scheduled and a past one as published', async () => {
    vi.spyOn(blogAdmin, 'fetchAllArticles').mockResolvedValue([
      {
        slug: 'future',
        frontmatter: { title: 'ق', metaDescription: 'و', cluster: 'orders', publishDate: '2099-01-01T00:00:00Z', related: [] },
        rawBody: '',
        readTimeMinutes: 2,
        canonicalUrl: '',
      },
      {
        slug: 'past',
        frontmatter: { title: 'س', metaDescription: 'ص', cluster: 'orders', publishDate: '2020-01-01T00:00:00Z', related: [] },
        rawBody: '',
        readTimeMinutes: 2,
        canonicalUrl: '',
      },
    ]);
    const res = mockRes();
    await listArticles({} as any, res);
    const byStatus = Object.fromEntries(res.body.articles.map((a: any) => [a.slug, a.status]));
    expect(byStatus.future).toBe('scheduled');
    expect(byStatus.past).toBe('published');
  });
  // seen-blog-github-token-task.md, phase 1 item 2: the list caught nothing, so a refused key was
  // a generic 500 («Seen is down») and the screen said «لا توجد مقالات بعد».
  test('a refused key is a 502 BLOG-GH-AUTH with the Arabic message, never a 500', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockRejectedValue(new BlogGitHubError('Bad credentials', 401, 'auth'));
    const res = mockRes();
    await expect(listArticles({} as any, res)).resolves.toBeUndefined();
    expect(res.statusCode).toBe(502);
    expect(res.body.code).toBe('BLOG-GH-AUTH');
    expect(res.body.error).toContain('BLOG_GITHUB_TOKEN');
    expect(res.body.error).not.toContain('Bad credentials');
  });

  test('the rate limit is BLOG-GH-RATE', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockRejectedValue(new BlogGitHubError('API rate limit exceeded', 403, 'rate_limit'));
    const res = mockRes();
    await listArticles({} as any, res);
    expect(res.body.code).toBe('BLOG-GH-RATE');
  });
});

describe('createArticle', () => {
  test("createArticle validates with validateFrontmatter's own rules before ever calling GitHub", async () => {
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile');
    const res = mockRes();
    await createArticle({ body: { title: '', metaDescription: 'و', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any, res);
    expect(res.statusCode).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
  });

  test('createArticle takes the English address the writer sent and commits via createBlogFile', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([]);
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile').mockResolvedValue(undefined);
    const hookSpy = vi.spyOn(blogDeployHook, 'triggerBlogRebuild').mockResolvedValue(undefined);
    const res = mockRes();
    await createArticle(
      { body: { title: 'عنوان جديد', slug: 'new-article-title', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص المقالة' } } as any,
      res
    );
    expect(res.statusCode).toBe(200);
    expect(createSpy).toHaveBeenCalledWith('new-article-title.md', expect.any(String), expect.any(String));
    expect(res.body).toEqual({ slug: 'new-article-title' });
    // seen-vercel-usage-round2-task.md, phase 3: a save waits for the sweep (one build for many).
    expect(createSpy.mock.calls[0][2]).toMatch(/^feat\(blog\): add .+ \[blog-pending\]$/);
    // seen-vercel-build-usage-task.md: the commit itself starts the one Vercel
    // build; calling the deploy hook too built the same commit twice.
    expect(hookSpy).not.toHaveBeenCalled();
  });

  // seen-english-urls-task.md, decision 4: the address is English, and never made from the title's Arabic letters.
  test.each([
    ['none sent', undefined],
    ['an Arabic one', 'عنوان-جديد'],
    ['spaces and capitals', 'New Article'],
    ['a dash at its end', 'new-article-'],
    ['a page of the blog itself', 'category'],
    ['a path', '../secrets'],
  ])('createArticle refuses an address that is not English (%s) with 400, in Arabic, before GitHub', async (_name, slug) => {
    const listSpy = vi.spyOn(blogAdmin, 'fetchAllArticles');
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile');
    const res = mockRes();
    await createArticle(
      { body: { title: 'عنوان جديد', slug, metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toContain('بالإنجليزي');
    expect(listSpy).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
  });

  test('createArticle returns 409 with the existing title when the address is already taken', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([{ name: 'existing-title.md', sha: 's1' }]);
    vi.spyOn(blogAdmin, 'fetchAllArticles').mockResolvedValue([
      {
        slug: 'existing-title',
        frontmatter: { title: 'العنوان الموجود', metaDescription: 'و', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [] },
        rawBody: '',
        readTimeMinutes: 2,
        canonicalUrl: '',
      },
    ]);
    const res = mockRes();
    await createArticle(
      { body: { title: 'العنوان الموجود', slug: 'existing-title', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(409);
    expect(res.body.existingTitle).toBe('العنوان الموجود');
  });

  // Regression (I4): the collision check must key off the existing article's
  // FILENAME (slug), not its current title. An article's title can be edited
  // after creation without its filename/slug changing -- the old
  // `slugify(article.frontmatter.title) === slug` comparison would miss this
  // real collision entirely (letting GitHub's own 422 surface as a generic
  // 502 instead of this route's clear 409).
  test('createArticle detects a collision via article.slug even when the stored title no longer matches the candidate slug', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([{ name: 'my-slug.md', sha: 's1' }]);
    vi.spyOn(blogAdmin, 'fetchAllArticles').mockResolvedValue([
      {
        slug: 'my-slug',
        // Title was edited after creation -- no longer slugifies to "my-slug".
        frontmatter: { title: 'عنوان جديد كليا بعد التعديل', metaDescription: 'و', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [] },
        rawBody: '',
        readTimeMinutes: 2,
        canonicalUrl: '',
      },
    ]);
    const res = mockRes();
    await createArticle(
      { body: { title: 'my slug', slug: 'my-slug', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(409);
    expect(res.body.existingTitle).toBe('عنوان جديد كليا بعد التعديل');
  });

  // Review Focus: a 422 from GitHub ITSELF (e.g. a second save raced in between our
  // own pre-check and the actual PUT, so GitHub rejects the create outright) is a
  // different shape than our own pre-check 409 above, and must not surface as an
  // opaque 500.
  // seen-blog-github-token-task.md: the reply carries a fixed code and an Arabic message, never GitHub's English text.
  test('createArticle returns 502 BLOG-GH-CONFLICT (not the text GitHub sent) when createBlogFile itself rejects with a 422', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([]);
    vi.spyOn(blogGitHub, 'createBlogFile').mockRejectedValue(new BlogGitHubError('Invalid request.\n\n"sha" wasn\'t supplied.', 422));
    const res = mockRes();
    await createArticle(
      { body: { title: 'عنوان جديد', slug: 'new-article-title', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(502);
    expect(res.body.code).toBe('BLOG-GH-CONFLICT');
    expect(res.body.error).not.toContain('sha');
  });

  // Regression: the slug-collision check's own GitHub read must not be able
  // to escape as an unhandled rejection -- any failure there (rate-limit,
  // 5xx, network) must still resolve to the brief's documented 502 shape.
  test('createArticle returns 502 (not an unhandled rejection) when the slug-collision check itself fails', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockRejectedValue(new BlogGitHubError('GitHub request failed (503)', 503));
    const res = mockRes();
    await createArticle(
      { body: { title: 'عنوان جديد', slug: 'new-article-title', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(502);
    expect(res.body.error).toBeTruthy();
  });

  // Regression: a raw network/DNS failure from blogGitHub.ts's unguarded
  // fetch() calls throws a plain Error, not a BlogGitHubError. That must
  // still be mapped to 502, not rethrown/escape as an unhandled rejection.
  test('createArticle returns 502 BLOG-GH-DOWN when createBlogFile rejects with a plain (non-BlogGitHubError) Error', async () => {
    vi.spyOn(blogGitHub, 'listBlogFiles').mockResolvedValue([]);
    vi.spyOn(blogGitHub, 'createBlogFile').mockRejectedValue(new Error('network down'));
    const res = mockRes();
    await createArticle(
      { body: { title: 'عنوان جديد', slug: 'new-article-title', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(502);
    expect(res.body.code).toBe('BLOG-GH-DOWN');
    expect(res.body.error).not.toContain('network down');
  });

  // I5: validateFrontmatter alone doesn't check `cluster` against the 8
  // fixed category slugs -- an invalid cluster must never reach GitHub,
  // because the NEXT build's loadArticles run would throw on it and break
  // the whole staging deploy, not just this feature.
  test('createArticle rejects an invalid cluster with 400 before ever calling GitHub', async () => {
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile');
    const res = mockRes();
    await createArticle(
      { body: { title: 'عنوان جديد', slug: 'new-article-title', metaDescription: 'وصف', cluster: 'not-a-real-cluster', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
  });

  // I5: a title that slugifies to an empty string (only punctuation/emoji)
  // would otherwise produce a file literally named content/blog/.md.
  test('createArticle rejects a title that slugifies to an empty string with 400', async () => {
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile');
    const res = mockRes();
    await createArticle(
      { body: { title: '!!! ??? ...', slug: 'some-title', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
  });

  // I5: a non-string title would otherwise throw an uncaught TypeError (from
  // slugify()) before any validation runs, surfacing as a raw 500.
  test('createArticle rejects a non-string title with 400, not a 500', async () => {
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile');
    const res = mockRes();
    await createArticle(
      { body: { title: 12345, metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
  });

  // I5: updateArticle shares the same validation step -- proving it isn't
  // create-only.
  test('updateArticle rejects an invalid cluster with 400 before ever calling GitHub', async () => {
    const getSpy = vi.spyOn(blogGitHub, 'getBlogFile');
    const res = mockRes();
    await updateArticle(
      { params: { slug: 'x' }, body: { title: 'عنوان', metaDescription: 'وصف', cluster: 'not-a-real-cluster', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(400);
    expect(getSpy).not.toHaveBeenCalled();
  });
});

describe('getArticle / updateArticle / deleteArticle', () => {
  test('getArticle 404s when the slug has no matching file', async () => {
    vi.spyOn(blogGitHub, 'getBlogFile').mockRejectedValue(new BlogGitHubError('not found', 404));
    const res = mockRes();
    await getArticle({ params: { slug: 'missing' } } as any, res);
    expect(res.statusCode).toBe(404);
  });

  test('getArticle returns the parsed frontmatter and body for an existing slug', async () => {
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({
      path: 'content/blog/x.md',
      sha: 's1',
      content: '---\ntitle: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-04T10:00:00Z"\nrelated: []\n---\n\nنص.',
    });
    const res = mockRes();
    await getArticle({ params: { slug: 'x' } } as any, res);
    expect(res.body.title).toBe('ق');
  });

  // seen-aeo-ai-search-task.md, phase 3: the two optional fields survive the
  // editor -- it reads them, and saving writes them back (or leaves them out).
  test('getArticle returns "answer" and "updatedDate" when the file has them, and neither when it does not', async () => {
    const answer = Array.from({ length: 42 }, (_, i) => `كلمة${i}`).join(' ');
    const head = (extra: string) => `---\ntitle: "ق"\nmeta_description: "و"\ncluster: orders\npublish_date: "2026-11-04T10:00:00Z"\nrelated: []\n${extra}---\n\nنص.`;
    const spy = vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 's1', content: head(`answer: "${answer}"\nupdated_date: "2026-12-01"\n`) });
    const res = mockRes();
    await getArticle({ params: { slug: 'x' } } as any, res);
    expect(res.body).toMatchObject({ answer, updatedDate: '2026-12-01' });
    spy.mockResolvedValue({ path: 'content/blog/x.md', sha: 's1', content: head('') });
    const plain = mockRes();
    await getArticle({ params: { slug: 'x' } } as any, plain);
    expect(plain.body.answer).toBeUndefined();
    expect(plain.body.updatedDate).toBeUndefined();
  });

  test('updateArticle writes "answer" and "updated_date" into the head, and leaves them out when empty', async () => {
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 'current-sha', content: '' });
    const updateSpy = vi.spyOn(blogGitHub, 'updateBlogFile').mockResolvedValue(undefined);
    const answer = Array.from({ length: 50 }, (_, i) => `كلمة${i}`).join(' ');
    const base = { title: 'عنوان', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' };
    await updateArticle({ params: { slug: 'x' }, body: { ...base, answer, updatedDate: '2026-12-01' } } as any, mockRes());
    const saved = parseArticleFrontmatter('x.md', updateSpy.mock.calls[0][1] as string).frontmatter;
    expect(saved).toMatchObject({ answer, updatedDate: '2026-12-01' });
    await updateArticle({ params: { slug: 'x' }, body: { ...base, answer: '  ', updatedDate: '' } } as any, mockRes());
    expect(updateSpy.mock.calls[1][1]).not.toMatch(/answer|updated_date/);
  });

  test('updateArticle refuses an "answer" outside 40 to 60 words with 400, before GitHub', async () => {
    const getSpy = vi.spyOn(blogGitHub, 'getBlogFile');
    const res = mockRes();
    await updateArticle({ params: { slug: 'x' }, body: { title: 'عنوان', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص', answer: 'قصير جدا' } } as any, res);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/40 to 60 words, got 2/);
    expect(getSpy).not.toHaveBeenCalled();
  });

  // seen-english-urls-task.md: an article's old Arabic addresses are in its file, and its 301s are built from them.
  test('updateArticle keeps the old addresses written in the file, and the screen cannot change them', async () => {
    const stored = ['---', "title: 'عنوان'", 'meta_description: وصف', 'cluster: orders', "publish_date: '2026-11-04T10:00:00Z'", 'related: []', 'old_slugs:', '  - عنوان-قديم', '  - عنوان-أقدم', '---', 'نص'].join('\n');
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 's', content: stored });
    const updateSpy = vi.spyOn(blogGitHub, 'updateBlogFile').mockResolvedValue(undefined);
    const body = { title: 'عنوان معدّل', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص جديد' };
    await updateArticle({ params: { slug: 'x' }, body: { ...body, oldSlugs: ['غيره'], old_slugs: [] } } as any, mockRes());
    expect(parseArticleFrontmatter('x.md', updateSpy.mock.calls[0][1] as string).frontmatter.oldSlugs).toEqual(['عنوان-قديم', 'عنوان-أقدم']);
    // An article that never had another address gets no empty field.
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 's', content: '' });
    await updateArticle({ params: { slug: 'x' }, body } as any, mockRes());
    expect(updateSpy.mock.calls[1][1]).not.toContain('old_slugs');
  });

  test('updateArticle fetches the current sha first, then updates with it', async () => {
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 'current-sha', content: '' });
    const updateSpy = vi.spyOn(blogGitHub, 'updateBlogFile').mockResolvedValue(undefined);
    const hookSpy = vi.spyOn(blogDeployHook, 'triggerBlogRebuild').mockResolvedValue(undefined);
    const res = mockRes();
    await updateArticle(
      { params: { slug: 'x' }, body: { title: 'عنوان', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(updateSpy).toHaveBeenCalledWith('x.md', expect.any(String), 'current-sha', expect.any(String));
    expect(updateSpy.mock.calls[0][3]).toMatch(/ \[blog-pending\]$/);
    expect(res.statusCode).toBe(200);
    expect(hookSpy).not.toHaveBeenCalled();
  });

  // Regression: same plain-Error-must-map-to-502 guarantee as createArticle's,
  // for the update write path.
  test('updateArticle returns 502 when updateBlogFile rejects with a plain (non-BlogGitHubError) Error', async () => {
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 'current-sha', content: '' });
    vi.spyOn(blogGitHub, 'updateBlogFile').mockRejectedValue(new Error('network down'));
    const res = mockRes();
    await updateArticle(
      { params: { slug: 'x' }, body: { title: 'عنوان', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(502);
    expect(res.body.code).toBe('BLOG-GH-DOWN');
    expect(res.body.error).not.toContain('network down');
  });

  test('deleteArticle fetches the current sha first, then deletes with it', async () => {
    vi.spyOn(blogGitHub, 'getBlogFile').mockResolvedValue({ path: 'content/blog/x.md', sha: 'current-sha', content: '' });
    const deleteSpy = vi.spyOn(blogGitHub, 'deleteBlogFile').mockResolvedValue(undefined);
    const hookSpy = vi.spyOn(blogDeployHook, 'triggerBlogRebuild').mockResolvedValue(undefined);
    const res = mockRes();
    await deleteArticle({ params: { slug: 'x' } } as any, res);
    expect(deleteSpy).toHaveBeenCalledWith('x.md', 'current-sha', expect.any(String));
    expect(deleteSpy.mock.calls[0][2]).toMatch(/ \[blog-pending\]$/);
    expect(res.statusCode).toBe(200);
    expect(hookSpy).not.toHaveBeenCalled();
  });

  // I3 (security): Express decodes %2F inside a route param, so a request to
  // /api/admin/blog/articles/..%2F..%2FCLAUDE arrives here with
  // req.params.slug === '../../CLAUDE' -- without validation this would
  // resolve to a file well outside content/blog/, letting an authenticated
  // super_admin read/write/delete arbitrary .md files in the repo.
  test('getArticle rejects a path-traversal slug with 400 and never calls blogGitHub.getBlogFile', async () => {
    const getSpy = vi.spyOn(blogGitHub, 'getBlogFile');
    const res = mockRes();
    await getArticle({ params: { slug: '../../CLAUDE' } } as any, res);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('invalid slug');
    expect(getSpy).not.toHaveBeenCalled();
  });

  test('updateArticle rejects a path-traversal slug with 400 and never calls blogGitHub.getBlogFile/updateBlogFile', async () => {
    const getSpy = vi.spyOn(blogGitHub, 'getBlogFile');
    const updateSpy = vi.spyOn(blogGitHub, 'updateBlogFile');
    const res = mockRes();
    await updateArticle(
      { params: { slug: '../../CLAUDE' }, body: { title: 'عنوان', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any,
      res
    );
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('invalid slug');
    expect(getSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test('deleteArticle rejects a path-traversal slug with 400 and never calls blogGitHub.getBlogFile/deleteBlogFile', async () => {
    const getSpy = vi.spyOn(blogGitHub, 'getBlogFile');
    const deleteSpy = vi.spyOn(blogGitHub, 'deleteBlogFile');
    const res = mockRes();
    await deleteArticle({ params: { slug: '../../CLAUDE' } } as any, res);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('invalid slug');
    expect(getSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
  });
});

describe('previewArticle', () => {
  test('previewArticle validates the same way create/update do', async () => {
    const res = mockRes();
    await previewArticle({ body: { title: '', metaDescription: 'و', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: 'نص' } } as any, res);
    expect(res.statusCode).toBe(400);
  });

  test('previewArticle renders the real article page HTML without touching GitHub or the deploy hook', async () => {
    vi.spyOn(blogAdmin, 'fetchAllArticles').mockResolvedValue([]);
    const createSpy = vi.spyOn(blogGitHub, 'createBlogFile');
    const hookSpy = vi.spyOn(blogDeployHook, 'triggerBlogRebuild');
    const res = mockRes();
    await previewArticle({ body: { title: 'عنوان المعاينة', metaDescription: 'وصف', cluster: 'orders', publishDate: '2026-11-04T10:00:00Z', related: [], body: '## قسم\nنص.' } } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.html).toContain('عنوان المعاينة');
    expect(createSpy).not.toHaveBeenCalled();
    expect(hookSpy).not.toHaveBeenCalled();
  });
});
