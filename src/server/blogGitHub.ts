/**
 * Thin, pure fetch-based wrapper around GitHub's Contents REST API, scoped
 * to files under `content/blog/` on one repo/branch. Lets a later task's
 * route handlers read/write/delete blog post markdown files without knowing
 * anything about HTTP or GitHub's request/response shapes.
 *
 * All five exported functions read BLOG_GITHUB_TOKEN/BLOG_GITHUB_REPO/
 * BLOG_GITHUB_BRANCH from process.env fresh on every call (never cached at
 * module load) so a missing var always produces a correct error, and so a
 * later task's own tests can delete/restore these env vars between cases.
 */

const GITHUB_API_BASE = 'https://api.github.com';

/**
 * seen-blog-github-token-task.md, phase 1: what kind of refusal it was, so the
 * screen can say why. 'auth' is the key (401, a 403 that is not the rate
 * limit, or no key at all); 'rate_limit' is GitHub asking to wait.
 */
export type BlogGitHubErrorKind = 'auth' | 'rate_limit' | 'not_found' | 'other';

export class BlogGitHubError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly kind: BlogGitHubErrorKind = 'other'
  ) {
    super(message);
    this.name = 'BlogGitHubError';
  }
}

function kindOf(status: number, message: string, headers: Headers | undefined): BlogGitHubErrorKind {
  if (status === 401) return 'auth';
  if (status === 429 || (status === 403 && (headers?.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(message)))) return 'rate_limit';
  if (status === 403) return 'auth';
  if (status === 404) return 'not_found';
  return 'other';
}

/** The error for a refused request, with GitHub's own message kept for the log (the reply never shows it). */
async function refusal(res: Response, message?: string): Promise<BlogGitHubError> {
  const body = message === undefined ? await res.json().catch(() => ({})) : {};
  const text = message ?? body?.message ?? `GitHub request failed (${res.status})`;
  return new BlogGitHubError(text, res.status, kindOf(res.status, text, res.headers));
}

/**
 * Phase 2: GitHub says when the key ends on every answer
 * ("2027-12-09 08:00:00 UTC", or with an offset). An ISO time, or null when
 * the key has no end or the header is not there.
 */
export function parseTokenExpiry(header: string | null | undefined): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})\s*(UTC|Z|[+-]\d{2}:?\d{2})?$/.exec((header ?? '').trim());
  if (!m) return null;
  let zone = m[3] ?? 'Z';
  if (zone === 'UTC') zone = 'Z';
  else if (/^[+-]\d{4}$/.test(zone)) zone = `${zone.slice(0, 3)}:${zone.slice(3)}`;
  const at = new Date(`${m[1]}T${m[2]}${zone}`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

const expiryOf = (res: Response) => parseTokenExpiry(res.headers?.get('github-authentication-token-expiration'));

export interface BlogFileListing {
  name: string;
  sha: string;
}

export interface BlogFileContent {
  path: string;
  sha: string;
  content: string;
}

interface BlogGitHubConfig {
  token: string;
  repo: string;
  branch: string;
}

function requireBlogGitHubConfig(): BlogGitHubConfig {
  // A missing setting is the key's kind of problem: it is fixed in Vercel's settings too.
  const token = process.env.BLOG_GITHUB_TOKEN;
  if (!token) {
    throw new BlogGitHubError('Missing required environment variable: BLOG_GITHUB_TOKEN', undefined, 'auth');
  }
  const repo = process.env.BLOG_GITHUB_REPO;
  if (!repo) {
    throw new BlogGitHubError('Missing required environment variable: BLOG_GITHUB_REPO', undefined, 'auth');
  }
  const branch = process.env.BLOG_GITHUB_BRANCH;
  if (!branch) {
    throw new BlogGitHubError('Missing required environment variable: BLOG_GITHUB_BRANCH', undefined, 'auth');
  }
  return { token, repo, branch };
}

function contentsUrl(repo: string, path: string): string {
  return `${GITHUB_API_BASE}/repos/${repo}/contents/${path}`;
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
  };
}

/** The site's pages live beside the blog (seen-seo-home-landing-pages-task.md, phase 6). */
export const BLOG_DIR = 'content/blog';
export const SITE_PAGES_DIR = 'content/pages';

export async function listBlogFiles(): Promise<BlogFileListing[]> {
  const { token, repo, branch } = requireBlogGitHubConfig();
  const res = await fetch(`${contentsUrl(repo, 'content/blog')}?ref=${branch}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw await refusal(res);
  const body = await res.json();
  const entries = Array.isArray(body) ? body : [];
  // Excludes README.md (case-insensitively) the same way loadArticles's own
  // readdirSync filter does at build time -- content/blog/README.md is a
  // real file on this repo and is docs, not an article.
  return entries
    .filter(
      (entry: { name?: unknown }) =>
        typeof entry?.name === 'string' && entry.name.endsWith('.md') && entry.name.toLowerCase() !== 'readme.md'
    )
    .map((entry: { name: string; sha: string }) => ({ name: entry.name, sha: entry.sha }));
}

export async function getBlogFile(filename: string, dir: string = BLOG_DIR): Promise<BlogFileContent> {
  const { token, repo, branch } = requireBlogGitHubConfig();
  const res = await fetch(`${contentsUrl(repo, `${dir}/${encodeURIComponent(filename)}`)}?ref=${branch}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw await refusal(res, res.status === 404 ? `${filename} not found` : undefined);
  const body = await res.json();
  return {
    path: body.path,
    sha: body.sha,
    content: Buffer.from(body.content, 'base64').toString('utf8'),
  };
}

async function putBlogFile(filename: string, content: string, message: string, sha: string | undefined, dir: string = BLOG_DIR): Promise<void> {
  const { token, repo, branch } = requireBlogGitHubConfig();
  const res = await fetch(contentsUrl(repo, `${dir}/${encodeURIComponent(filename)}`), {
    method: 'PUT',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      content: Buffer.from(content, 'utf8').toString('base64'),
      ...(sha ? { sha } : {}),
      branch,
    }),
  });
  if (!res.ok) throw await refusal(res);
}

export async function createBlogFile(filename: string, content: string, message: string): Promise<void> {
  return putBlogFile(filename, content, message, undefined);
}

export async function updateBlogFile(filename: string, content: string, sha: string, message: string, dir: string = BLOG_DIR): Promise<void> {
  return putBlogFile(filename, content, message, sha, dir);
}

export async function deleteBlogFile(filename: string, sha: string, message: string): Promise<void> {
  const { token, repo, branch } = requireBlogGitHubConfig();
  const res = await fetch(contentsUrl(repo, `content/blog/${encodeURIComponent(filename)}`), {
    method: 'DELETE',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message, sha, branch }),
  });
  if (!res.ok) throw await refusal(res);
}

/**
 * The message of the blog branch's last commit (seen-vercel-usage-round2-task.md,
 * phase 3): a save's message carries [blog-pending] until the sweep builds.
 */
export async function getBranchHeadMessage(): Promise<string> {
  return (await getBranchHead()).message;
}

/**
 * The branch's last commit, and when the key ends (seen-blog-github-token-task.md,
 * phase 2): one small request that also tells whether the key still works.
 */
export async function getBranchHead(): Promise<{ message: string; tokenExpiresAt: string | null }> {
  const { token, repo, branch } = requireBlogGitHubConfig();
  const res = await fetch(`${GITHUB_API_BASE}/repos/${repo}/commits/${encodeURIComponent(branch)}`, { headers: authHeaders(token) });
  if (!res.ok) throw await refusal(res, `GitHub branch read failed: ${res.status}`);
  const body = await res.json() as { commit?: { message?: string } };
  return { message: body.commit?.message || '', tokenExpiresAt: expiryOf(res) };
}
