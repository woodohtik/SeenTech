/**
 * The blog's link with GitHub, kept and read (seen-blog-github-token-task.md,
 * phases 2 and 3):
 *  - a failed sweep (the scheduled publishing every 15 minutes, or «انشر
 *    الآن») goes to Sentry with its code once a day, and is kept in
 *    saas_settings 'blog_sweep_failure' for the platform admin's bell; a
 *    successful sweep clears it;
 *  - GET /api/admin/blog/status says whether GitHub takes the key now and when
 *    the key ends, the last successful publish, and the kept failure.
 * No migration: saas_settings is a key/value table that already holds the
 * last sweep's time.
 */
import { blogGitHubCode } from './blogGitHubFailure.ts';
import { BLOG_GH_MESSAGE, riyadhDay, type BlogGitHubCode, type BlogStatus, type SweepFailure } from '../shared/blogGitHubCodes.ts';

export { riyadhDay };

export const SWEEP_FAILURE_KEY = 'blog_sweep_failure';
/** Written by the sweep after each rebuild (routes/cron.ts): the last successful publish. */
export const LAST_PUBLISH_KEY = 'blog_last_rebuild_sweep_at';

export interface SettingsStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

type Report = (err: unknown, context: Record<string, unknown>) => unknown;

const asFailure = (value: unknown): SweepFailure | null => {
  const v = value as Partial<SweepFailure> | null;
  return v && typeof v.code === 'string' && typeof v.at === 'string' ? (v as SweepFailure) : null;
};

/** A sweep failed: kept for the bell, and reported (Sentry) on the first failure of each Riyadh day. */
export async function noteSweepFailure(err: unknown, now: Date, store: SettingsStore, report: Report): Promise<SweepFailure> {
  const code = blogGitHubCode(err);
  const day = riyadhDay(now);
  const previous = asFailure(await store.get(SWEEP_FAILURE_KEY).catch(() => null));
  if (previous?.day !== day) report(err, { context: 'blog-sweep', code });
  const failure: SweepFailure = { code, at: now.toISOString(), day, since: previous?.since ?? now.toISOString() };
  await store.set(SWEEP_FAILURE_KEY, failure);
  return failure;
}

/** A sweep worked: a kept failure is over. Nothing is written when there was none. */
export async function noteSweepSuccess(store: SettingsStore): Promise<void> {
  if (asFailure(await store.get(SWEEP_FAILURE_KEY))) await store.set(SWEEP_FAILURE_KEY, {});
}

/** The sweep's failure, with its code, for «انشر الآن» and the cron route. */
export class BlogSweepError extends Error {
  constructor(public readonly code: BlogGitHubCode, cause: unknown) {
    super(`blog sweep failed: ${code}`, { cause });
    this.name = 'BlogSweepError';
  }
}

export function sweepFailureReply(err: unknown): { status: 502; body: { error: string; code: BlogGitHubCode } } {
  const code = err instanceof BlogSweepError ? err.code : blogGitHubCode(err);
  return { status: 502, body: { error: BLOG_GH_MESSAGE[code], code } };
}

export async function readBlogStatus(deps: {
  head: () => Promise<{ tokenExpiresAt: string | null }>;
  store: SettingsStore;
  writesAllowed: boolean;
}): Promise<BlogStatus> {
  let github: BlogStatus['github'];
  try {
    github = { code: null, tokenExpiresAt: (await deps.head()).tokenExpiresAt };
  } catch (err) {
    github = { code: blogGitHubCode(err), tokenExpiresAt: null };
  }
  const [lastPublish, failure] = await Promise.all([
    deps.store.get(LAST_PUBLISH_KEY).catch(() => null),
    deps.store.get(SWEEP_FAILURE_KEY).catch(() => null),
  ]);
  return {
    github,
    lastPublishAt: typeof lastPublish === 'string' ? lastPublish : null,
    sweepFailure: asFailure(failure),
    writesAllowed: deps.writesAllowed,
  };
}

/** saas_settings through the service role (the server's own client). */
export async function saasSettingsStore(): Promise<SettingsStore> {
  const { supabaseAdmin } = await import('./supabase-admin.ts');
  return {
    async get(key) {
      const { data, error } = await supabaseAdmin.from('saas_settings').select('value').eq('key', key).maybeSingle();
      if (error) throw error;
      return data?.value ?? null;
    },
    async set(key, value) {
      const { error } = await supabaseAdmin.from('saas_settings').upsert({ key, value, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
  };
}

/** GET /api/admin/blog/status (super_admin). */
export async function blogStatus(_req: unknown, res: { status: (c: number) => { json: (b: unknown) => unknown } }): Promise<void> {
  const [{ getBranchHead }, { blogWritesAllowed }] = await Promise.all([import('./blogGitHub.ts'), import('./blogWrites.ts')]);
  res.status(200).json(await readBlogStatus({ head: getBranchHead, store: await saasSettingsStore(), writesAllowed: blogWritesAllowed() }));
}
