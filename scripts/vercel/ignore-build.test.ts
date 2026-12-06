import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// seen-vercel-usage-round2-task.md, phase 2: Vercel's Ignored Build Step.
// Exit 0 = skip the build, 1 = build; any doubt = build.
const SCRIPT = path.resolve(__dirname, 'ignore-build.sh');

function repo() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ignore-build-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' }).toString().trim();
  git('init', '-q');
  git('config', 'user.email', 'ci@example.invalid');
  git('config', 'user.name', 'ci');
  const write = (file: string, text = 'x') => { mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); writeFileSync(path.join(dir, file), text); };
  write('src/app.ts', 'base');
  git('add', '-A');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  const commit = (files: string[], message = 'change') => {
    files.forEach((f) => write(f, `${f}-${Math.random()}`));
    git('add', '-A');
    git('commit', '-qm', message);
  };
  const run = (env: Record<string, string>) => {
    const r = spawnSync('bash', [SCRIPT], { cwd: dir, env: { ...process.env, ...env }, encoding: 'utf8' });
    return { code: r.status, out: (r.stdout || '').trim() };
  };
  return { base, commit, run };
}

const onStaging = (base: string) => ({ VERCEL_GIT_COMMIT_REF: 'staging', VERCEL_GIT_PREVIOUS_SHA: base });

describe('ignore-build.sh', () => {
  it('code only: builds', () => {
    const r = repo(); r.commit(['src/app.ts']);
    expect(r.run(onStaging(r.base))).toMatchObject({ code: 1 });
  });
  it('docs only: skips, and says why', () => {
    const r = repo(); r.commit(['docs/tasks/INDEX.md', 'e2e/golden/a.spec.ts', 'supabase/tests/x_test.sql', 'README.md', 'playwright.golden.config.ts']);
    const out = r.run(onStaging(r.base));
    expect(out.code).toBe(0);
    expect(out.out).toBe('ignore-build: skip (docs only: 5 files)');
  });
  it('code and docs: builds', () => {
    const r = repo(); r.commit(['docs/a.md', 'src/app.ts']);
    expect(r.run(onStaging(r.base)).code).toBe(1);
  });
  it('several commits since the last deployment: one with code builds', () => {
    const r = repo(); r.commit(['src/app.ts'], 'code'); r.commit(['docs/a.md'], 'docs');
    expect(r.run(onStaging(r.base)).code).toBe(1);
  });
  it('a pending blog post: skips', () => {
    const r = repo(); r.commit(['content/blog/post.md'], 'feat(blog): add مقال [blog-pending]');
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: r.base })).toMatchObject({ code: 0, out: 'ignore-build: skip (blog pending: 1 files)' });
  });
  it('a pending page text (content/pages) is treated like a blog post: skips', () => {
    const r = repo(); r.commit(['content/pages/mens.md', 'content/blog/post.md'], 'docs(pages): longer text [blog-pending]');
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: r.base })).toMatchObject({ code: 0, out: 'ignore-build: skip (blog pending: 2 files)' });
  });
  it('a page text without the tag: builds', () => {
    const r = repo(); r.commit(['content/pages/mens.md'], 'docs(pages): longer text');
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: r.base }).code).toBe(1);
  });
  it('a blog post without the tag (the sweep): builds', () => {
    const r = repo(); r.commit(['content/blog/post.md'], 'chore(blog): rebuild');
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: r.base }).code).toBe(1);
  });
  it('a blog post with code: builds', () => {
    const r = repo(); r.commit(['content/blog/post.md', 'src/app.ts'], 'feat(blog): add [blog-pending]');
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'main', VERCEL_GIT_PREVIOUS_SHA: r.base }).code).toBe(1);
  });
  it('migrations always build', () => {
    const r = repo(); r.commit(['supabase/migrations/20270101_x.sql']);
    expect(r.run(onStaging(r.base)).code).toBe(1);
  });
  it('no previous deployment: builds', () => {
    const r = repo(); r.commit(['docs/a.md']);
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'staging', VERCEL_GIT_PREVIOUS_SHA: '' })).toMatchObject({ code: 1 });
  });
  it('a previous deployment not in the clone: builds', () => {
    const r = repo(); r.commit(['docs/a.md']);
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'staging', VERCEL_GIT_PREVIOUS_SHA: 'a'.repeat(40) }).code).toBe(1);
  });
  it('another branch: skips', () => {
    const r = repo(); r.commit(['src/app.ts']);
    expect(r.run({ VERCEL_GIT_COMMIT_REF: 'ci/golden', VERCEL_GIT_PREVIOUS_SHA: r.base })).toMatchObject({ code: 0, out: 'ignore-build: skip (branch ci/golden)' });
  });
});
