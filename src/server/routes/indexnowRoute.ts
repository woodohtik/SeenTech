import type express from 'express';
import { asyncHandler } from '../http';
import { logger } from '../logger.ts';
import { diffForIndexNow, parseSitemap, sentAfter, submitIndexNow, type SentMap } from '../indexnow';
import { INDEXNOW_HOST } from '../../shared/indexnow';
import { cronAuthorized } from './leadsSync';

/** saas_settings' key for what IndexNow last took: { [url]: lastmod }. */
export const INDEXNOW_SENT_KEY = 'indexnow_sent';
const SITEMAP_URL = `https://${INDEXNOW_HOST}/sitemap.xml`;

export interface IndexNowDeps {
  /** Only www.seentech.io sends: staging never does. */
  production: () => boolean;
  fetchImpl: typeof fetch;
  readSent: () => Promise<SentMap>;
  saveSent: (map: SentMap) => Promise<void>;
}

function defaultDeps(): IndexNowDeps {
  const store = async () => (await import('../blogHealth.ts')).saasSettingsStore();
  return {
    production: () => process.env.VERCEL_ENV === 'production',
    fetchImpl: (...args) => fetch(...args),
    readSent: async () => {
      const value = await (await store()).get(INDEXNOW_SENT_KEY);
      return value && typeof value === 'object' && !Array.isArray(value) ? (value as SentMap) : {};
    },
    saveSent: async (map) => (await store()).set(INDEXNOW_SENT_KEY, map),
  };
}

/**
 * /api/cron/indexnow (seen-indexnow-task.md), called by .github/workflows/blog-rebuild-sweep.yml
 * right after the sweep, every 15 minutes, with CRON_SECRET. It reads the LIVE sitemap -- a post
 * that came due is in it only once its build is out, so nothing is sent before it exists -- and
 * sends the new and the changed links. Kept only once IndexNow takes them: a refusal is a 502
 * with its code (the workflow goes red) and the next run sends them again.
 */
export function registerIndexNowRoute(app: express.Express, deps: IndexNowDeps = defaultDeps()) {
  app.all('/api/cron/indexnow', asyncHandler(async (req: any, res) => {
    if (!cronAuthorized(req.headers.authorization)) return res.status(401).json({ error: 'Unauthorized' });
    if (!deps.production()) return res.json({ ok: true, skipped: 'not-production' });

    const page = await deps.fetchImpl(SITEMAP_URL, { headers: { Accept: 'application/xml' } }).catch(() => null);
    if (!page?.ok) return res.status(502).json({ ok: false, step: 'sitemap', status: page?.status ?? 0 });
    const current = parseSitemap(await page.text());
    if (!current.length) return res.status(502).json({ ok: false, step: 'sitemap', status: page.status, error: 'no links' });

    const sent = await deps.readSent();
    const urls = diffForIndexNow(current, sent);
    if (!urls.length) return res.json({ ok: true, sent: 0 });

    const result = await submitIndexNow(urls, deps.fetchImpl);
    if (!result.ok) {
      logger.warn({ status: result.status, count: urls.length }, '[cron/indexnow] refused');
      return res.status(502).json({ step: 'indexnow', ...result }); // result.ok is false
    }
    await deps.saveSent(sentAfter(current, sent, urls));
    logger.info({ sent: urls.length, sample: urls.slice(0, 3) }, '[cron/indexnow]');
    return res.json({ ok: true, sent: urls.length });
  }));
}
