import type express from 'express';
import { keepAliveUntil, logger } from '../logger.ts';
import { asyncHandler, clientIp, internalError } from '../http';
import { leadsRateLimit } from '../rateLimiter';
import { parseLead, saveLead } from '../leads';
import { PRIVACY_VERSION } from '../../legal/legalVersions';
import { enabledSinks } from '../leadSinks';
import { catchUp, sendLeadById } from '../leadSinks/sync';
import { syncReporter } from '../leadSinks/report';

/**
 * POST /api/leads (seen-seo-home-landing-pages-task.md, phase 4;
 * seen-trust-compliance-task.md, phase 5): «سجل اهتمامك» and «احجز عرضاً».
 * 400 for a wrong form, 429 past 5 an hour from one address, { ok: true }
 * only once the row is written -- the page shows its success after that.
 *
 * seen-leads-sheet-crm-task.md, phase 2: then the request goes to the team's
 * sheet, waited for at most 3 seconds; a failure is kept on the row
 * (sync_error) and the visitor still gets { ok: true } -- it is saved. After
 * the reply, the same request sends up to 10 earlier unsent requests and 10
 * deletions, so what failed goes with the next one.
 */
export function registerLeadRoutes(app: express.Express) {
  app.post('/api/leads', asyncHandler(async (req, res) => {
    if (leadsRateLimit) {
      try {
        const { success } = await leadsRateLimit.limit(clientIp(req));
        if (!success) return res.status(429).json({ error: 'too_many' });
      } catch (err) {
        logger.error({ err }, '[leads] rate limit check failed -- allowed');
      }
    }
    const parsed = parseLead(req.body);
    if (!parsed.ok) return res.status(400).json({ error: 'invalid' });
    if ('bot' in parsed) return res.json({ ok: true });
    let db: unknown;
    let id: string;
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      db = supabaseAdmin;
      id = await saveLead(supabaseAdmin, parsed.lead, PRIVACY_VERSION);
    } catch (err) {
      return internalError(res, 'Error in POST /api/leads:', err);
    }
    const sinks = enabledSinks();
    if (sinks.length) {
      const report = syncReporter();
      await sendLeadById(db, id, sinks, report).catch(() => report('sync: failed'));
      keepAliveUntil(catchUp(db, sinks, report, { exceptId: id }).catch(() => report('catch-up: failed')));
    }
    return res.json({ ok: true });
  }));
}
