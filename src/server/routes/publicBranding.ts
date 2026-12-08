import type express from 'express';
import { logger } from '../logger.ts';
import { asyncHandler } from '../http';
import { DEFAULT_BRANDING, publicBranding } from '../../shared/branding.ts';

/**
 * GET /api/public/branding (seen-home-order-login-polish-task.md, phase 5): the name and the link of
 * «يعمل بنظام سين» for a page with no session -- the sign-in page, the customer's measurements link.
 * `saas_settings` is closed to a visitor, so the server reads the `branding` row and answers with two
 * fields only. Five minutes in the browser's cache: a change in the platform's settings shows on the
 * sign-in page within that. A failed read answers the default and is not cached.
 */
export async function readPublicBranding(db: { from: (table: string) => any }) {
  const { data, error } = await db.from('saas_settings').select('value').eq('key', 'branding').maybeSingle();
  if (error) throw error;
  return publicBranding(data?.value);
}

export function registerPublicBrandingRoute(app: express.Express) {
  app.get('/api/public/branding', asyncHandler(async (_req, res) => {
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const branding = await readPublicBranding(supabaseAdmin);
      res.set('Cache-Control', 'public, max-age=300');
      return res.json(branding);
    } catch (err) {
      logger.error({ err }, '[branding] read failed -- the default is answered');
      res.set('Cache-Control', 'no-store');
      return res.json(DEFAULT_BRANDING);
    }
  }));
}
