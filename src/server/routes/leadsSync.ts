import type express from 'express';
import crypto from 'crypto';
import { asyncHandler, internalError } from '../http';
import { enabledSinks } from '../leadSinks';
import { syncAll } from '../leadSinks/sync';
import { syncReporter } from '../leadSinks/report';

/** Vercel Cron's call: Authorization: Bearer CRON_SECRET, compared in constant time. */
export function cronAuthorized(authorization: unknown, secret = process.env.CRON_SECRET): boolean {
  const cronSecret = (secret || '').trim();
  const provided = Buffer.from(typeof authorization === 'string' ? authorization : '');
  const expected = Buffer.from(`Bearer ${cronSecret}`);
  return cronSecret.length > 0 && provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

/**
 * GET /api/cron/leads-sync (seen-leads-sheet-crm-task.md, phase 2 item 3),
 * daily from vercel.json (03:00 in Riyadh): every request not yet in the
 * team's sheet and every deletion, 50 at a time. The first run sends all the
 * requests there are. Nothing to do while the sheet's keys are not set.
 */
export function registerLeadsSyncRoute(app: express.Express) {
  app.get('/api/cron/leads-sync', asyncHandler(async (req: any, res) => {
    if (!cronAuthorized(req.headers.authorization)) return res.status(401).json({ error: 'Unauthorized' });
    const sinks = enabledSinks();
    if (!sinks.length) return res.json({ ok: true, enabled: false });
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const counts = await syncAll(supabaseAdmin, sinks, syncReporter());
      return res.json({ ok: true, enabled: true, ...counts });
    } catch (err) {
      return internalError(res, 'Error in GET /api/cron/leads-sync:', err);
    }
  }));
}
