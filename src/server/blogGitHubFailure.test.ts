import { describe, expect, it } from 'vitest';
import { BlogGitHubError } from './blogGitHub';
import { blogGitHubCode, respondWithBlogGitHubFailure } from './blogGitHubFailure';
import { BLOG_GH_MESSAGE } from '../shared/blogGitHubCodes';

// seen-blog-github-token-task.md, phase 1 items 3 and phase 4 item 1: a GitHub refusal reaches the
// screen as a 502 with a fixed code and an Arabic message: never GitHub's English text, never the key.
function reply() {
  const res: any = { code: 0, body: undefined };
  res.status = (c: number) => { res.code = c; return res; };
  res.json = (b: unknown) => { res.body = b; return res; };
  return res;
}

describe('the code of a GitHub failure', () => {
  it('401 and a missing key are BLOG-GH-AUTH', () => {
    expect(blogGitHubCode(new BlogGitHubError('Bad credentials', 401, 'auth'))).toBe('BLOG-GH-AUTH');
    expect(blogGitHubCode(new BlogGitHubError('Missing required environment variable: BLOG_GITHUB_TOKEN', undefined, 'auth'))).toBe('BLOG-GH-AUTH');
  });

  it('the rate limit is BLOG-GH-RATE', () => {
    expect(blogGitHubCode(new BlogGitHubError('API rate limit exceeded', 403, 'rate_limit'))).toBe('BLOG-GH-RATE');
  });

  it('the network, and GitHub down, are BLOG-GH-DOWN', () => {
    expect(blogGitHubCode(new TypeError('fetch failed'))).toBe('BLOG-GH-DOWN');
    expect(blogGitHubCode(new BlogGitHubError('Server Error', 503, 'other'))).toBe('BLOG-GH-DOWN');
    expect(blogGitHubCode('something')).toBe('BLOG-GH-DOWN');
  });

  it('a file changed elsewhere in the meantime is BLOG-GH-CONFLICT, not "GitHub is down"', () => {
    expect(blogGitHubCode(new BlogGitHubError('is at abc but expected def', 409, 'other'))).toBe('BLOG-GH-CONFLICT');
    expect(blogGitHubCode(new BlogGitHubError("sha wasn't supplied", 422, 'other'))).toBe('BLOG-GH-CONFLICT');
  });
});

describe('the reply', () => {
  it('is a 502 with the code and its Arabic message, and nothing of GitHub\'s text or the key', () => {
    process.env.BLOG_GITHUB_TOKEN = 'github_pat_SECRET123';
    const res = reply();
    respondWithBlogGitHubFailure(res, new BlogGitHubError('Bad credentials', 401, 'auth'), 'list');
    expect(res.code).toBe(502);
    expect(res.body).toEqual({ error: BLOG_GH_MESSAGE['BLOG-GH-AUTH'], code: 'BLOG-GH-AUTH' });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('Bad credentials');
    expect(text).not.toContain('SECRET123');
    delete process.env.BLOG_GITHUB_TOKEN;
  });

  it('a plain network error says GitHub could not be reached, not the error', () => {
    const res = reply();
    respondWithBlogGitHubFailure(res, new Error('getaddrinfo ENOTFOUND api.github.com'), 'save');
    expect(res.body).toEqual({ error: BLOG_GH_MESSAGE['BLOG-GH-DOWN'], code: 'BLOG-GH-DOWN' });
  });
});
