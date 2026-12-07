import type express from 'express';
import { logger } from '../logger.ts';
import { asyncHandler, clientIp, internalError } from '../http';
import { leadsRateLimit } from '../rateLimiter';
import { parseLead, saveLead } from '../leads';
import { PRIVACY_VERSION } from '../../legal/legalVersions';

/**
 * POST /api/leads (seen-seo-home-landing-pages-task.md, phase 4;
 * seen-trust-compliance-task.md, phase 5): «سجل اهتمامك» and «احجز عرضاً».
 * 400 for a wrong form, 429 past 5 an hour from one address, { ok: true }
 * only once the row is written -- the page shows its success after that.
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
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      await saveLead(supabaseAdmin, parsed.lead, PRIVACY_VERSION);
    } catch (err) {
      return internalError(res, 'Error in POST /api/leads:', err);
    }
    return res.json({ ok: true });
  }));
}
