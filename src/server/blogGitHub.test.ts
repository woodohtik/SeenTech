import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { BlogGitHubError, createBlogFile, deleteBlogFile, getBlogFile, getBranchHead, listBlogFiles, parseTokenExpiry, updateBlogFile } from './blogGitHub';

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  process.env.BLOG_GITHUB_TOKEN = 'test-token';
  process.env.BLOG_GITHUB_REPO = 'seen/blog-content';
  process.env.BLOG_GITHUB_BRANCH = 'main';
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.unstubAllGlobals();
});

describe('blogGitHub config', () => {
  test('throws naming the first missing required env var', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    delete process.env.BLOG_GITHUB_TOKEN;
    await expect(listBlogFiles()).rejects.toThrow(/BLOG_GITHUB_TOKEN/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('getBlogFile', () => {
  test('getBlogFile decodes base64 content and returns the sha', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        path: 'content/blog/how-to.md',
        sha: 'abc123',
        content: Buffer.from('---\ntitle: x\n---\n').toString('base64'),
        encoding: 'base64',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const file = await getBlogFile('how-to.md');
    expect(file.sha).toBe('abc123');
    expect(file.content).toContain('title: x');
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/seen/blog-content/contents/content/blog/how-to.md?ref=main'
    );
  });

  test('getBlogFile throws BlogGitHubError with status 404 when GitHub returns 404', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({ message: 'Not Found' }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(getBlogFile('missing.md')).rejects.toMatchObject({ status: 404 });
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.github.com/repos/seen/blog-content/contents/content/blog/missing.md?ref=main'
    );
  });

  test('getBlogFile throws BlogGitHubError (not a raw parse error) when a non-2xx response body is not valid JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('not json');
        },
      })
    );
    await expect(getBlogFile('broken.md')).rejects.toBeInstanceOf(BlogGitHubError);
  });
});

describe('listBlogFiles', () => {
  // Regression: content/blog/README.md genuinely exists on this branch and is
  // docs, not an article -- loadArticles (scripts/blog/frontmatter.ts) already
  // excludes it case-insensitively at build time, and listBlogFiles must match
  // that rule exactly or the admin list/create/preview flows choke on it.
  test('listBlogFiles requests the content/blog directory, filters to .md files, and excludes README.md case-insensitively', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { name: 'a.md', sha: 'sha-a', type: 'file' },
        { name: 'README.md', sha: 'sha-readme', type: 'file' },
        { name: 'readme.md', sha: 'sha-readme-lower', type: 'file' },
        { name: 'not-markdown.txt', sha: 'sha-txt', type: 'file' },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);
    const files = await listBlogFiles();
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/repos/seen/blog-content/contents/content/blog?ref=main');
    expect(files).toEqual([{ name: 'a.md', sha: 'sha-a' }]);
  });

  test('listBlogFiles throws BlogGitHubError (not a raw parse error) when a non-2xx response body is not valid JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('not json');
        },
      })
    );
    await expect(listBlogFiles()).rejects.toBeInstanceOf(BlogGitHubError);
  });
});

describe('createBlogFile / updateBlogFile / deleteBlogFile', () => {
  test('createBlogFile PUTs base64 content with no sha', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    await createBlogFile('new.md', 'body', 'feat: add new.md');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/seen/blog-content/contents/content/blog/new.md');
    const body = JSON.parse(init.body);
    expect(body.sha).toBeUndefined();
    expect(Buffer.from(body.content, 'base64').toString('utf8')).toBe('body');
    expect(body.branch).toBe(process.env.BLOG_GITHUB_BRANCH);
  });

  test("createBlogFile throws BlogGitHubError with GitHub's message on a 422 (e.g. file already exists)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({ message: "sha wasn't supplied" }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(createBlogFile('exists.md', 'body', 'msg')).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("sha wasn't supplied"),
    });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/repos/seen/blog-content/contents/content/blog/exists.md');
  });

  test('updateBlogFile PUTs with the given sha', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    await updateBlogFile('existing.md', 'new body', 'sha1', 'feat: update');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/seen/blog-content/contents/content/blog/existing.md');
    expect(JSON.parse(init.body).sha).toBe('sha1');
  });

  test('deleteBlogFile DELETEs with the given sha', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    await deleteBlogFile('gone.md', 'sha2', 'feat: delete');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/seen/blog-content/contents/content/blog/gone.md');
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(init.body).sha).toBe('sha2');
  });
});

// seen-blog-github-token-task.md, phase 1 item 1: what kind of refusal it was, so the screen can say why.
describe('the kind of a refusal', () => {
  const refuse = (status: number, message: string, headers: Record<string, string> = {}) =>
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status, headers: new Headers(headers), json: async () => ({ message }) }));

  test('401 is the key: expired or withdrawn', async () => {
    refuse(401, 'Bad credentials');
    await expect(listBlogFiles()).rejects.toMatchObject({ status: 401, kind: 'auth' });
  });

  test('403 with no requests left, or saying so, is the rate limit', async () => {
    refuse(403, 'Forbidden', { 'x-ratelimit-remaining': '0' });
    await expect(listBlogFiles()).rejects.toMatchObject({ kind: 'rate_limit' });
    refuse(403, 'API rate limit exceeded for user ID 1.');
    await expect(getBlogFile('a.md')).rejects.toMatchObject({ kind: 'rate_limit' });
    refuse(429, 'Too Many Requests');
    await expect(listBlogFiles()).rejects.toMatchObject({ kind: 'rate_limit' });
  });

  test('another 403 is the key too: it has no right to the repository', async () => {
    refuse(403, 'Resource not accessible by personal access token', { 'x-ratelimit-remaining': '4999' });
    await expect(listBlogFiles()).rejects.toMatchObject({ kind: 'auth' });
  });

  test('a missing key is the key, and nothing is asked of GitHub', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    delete process.env.BLOG_GITHUB_TOKEN;
    await expect(listBlogFiles()).rejects.toMatchObject({ kind: 'auth' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('a 404 and a 500 are neither', async () => {
    refuse(404, 'Not Found');
    await expect(getBlogFile('gone.md')).rejects.toMatchObject({ status: 404, kind: 'not_found' });
    refuse(500, 'Server Error');
    await expect(listBlogFiles()).rejects.toMatchObject({ status: 500, kind: 'other' });
  });
});

// Phase 2 item 1: GitHub says when the key ends, on every answer.
describe('when the key ends', () => {
  test('the branch head carries it, read from the header', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, status: 200,
      headers: new Headers({ 'github-authentication-token-expiration': '2027-12-09 08:00:00 UTC' }),
      json: async () => ({ commit: { message: 'feat(blog): x' } }),
    }));
    expect(await getBranchHead()).toEqual({ message: 'feat(blog): x', tokenExpiresAt: '2027-12-09T08:00:00.000Z' });
  });

  test('none when GitHub does not say (a key with no end)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers(), json: async () => ({ commit: { message: 'm' } }) }));
    expect((await getBranchHead()).tokenExpiresAt).toBeNull();
  });

  test.each([
    ['2027-12-09 08:00:00 UTC', '2027-12-09T08:00:00.000Z'],
    ['2027-12-09 11:00:00 +0300', '2027-12-09T08:00:00.000Z'],
    ['2027-12-09 11:00:00 +03:00', '2027-12-09T08:00:00.000Z'],
    ['', null],
    ['soon', null],
  ])('%s is %s', (header, iso) => {
    expect(parseTokenExpiry(header)).toBe(iso);
  });
});
