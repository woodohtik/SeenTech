import type express from 'express';
import { authenticate, authorize } from '../middleware/authMiddleware.ts';
import { internalError } from '../http';

// Salem writes first (seen-salem-employee-task.md, phase 4).
//   GET  /api/assistant/nudges          the check: only the new messages, for the employee of the session (after a
//                                       PIN switch, the one now at the device); salemNudgeRun.ts.
//   POST /api/assistant/nudges/read     {ids, clicked?}: seen, or opened from the preview -- the platform's counts.
//   GET/PUT /api/assistant/nudges/prefs «يراسلني من نفسه», per employee, on unless turned off.
//   GET/PUT /api/super-admin/salem-nudges   the platform's switch, and the last 30 days' sent and clicked.
export const nudgeIds = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length > 0 && v.length <= 20 && v.every((x) => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)) ? (v as string[]) : null;
/** The session's employee: after a PIN switch, the one now at the device. */
export const nudgeOwner = (req: any) => ({ tenantId: req.user?.tenantId, uid: req.user?.uid, role: req.user?.role, staffId: req.user?.staffId ?? null });

export function registerSalemNudgeRoutes(app: express.Express) {
  app.get('/api/assistant/nudges', authenticate, async (req: any, res) => {
    try {
      const { isShopTenantId } = await import('../assistantReadiness.ts');
      if (!isShopTenantId(req.user?.tenantId)) return res.json({ nudges: [] });
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const { runNudges } = await import('../salemNudgeRun.ts');
      res.json({ nudges: await runNudges(supabaseAdmin, nudgeOwner(req)) });
    } catch (err: any) {
      internalError(res, 'Error in GET /api/assistant/nudges:', err);
    }
  });

  app.post('/api/assistant/nudges/read', authenticate, async (req: any, res) => {
    const list = nudgeIds(req.body?.ids);
    if (!list || !req.user?.staffId) return res.status(400).json({ error: 'bad_ids' });
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const at = new Date().toISOString();
      const patch = req.body?.clicked === true ? { read_at: at, clicked_at: at } : { read_at: at };
      const { error } = await supabaseAdmin.from('salem_nudges').update(patch)
        .eq('tenant_id', req.user.tenantId).eq('staff_id', req.user.staffId).in('id', list);
      if (error) return internalError(res, 'Error in POST /api/assistant/nudges/read:', error);
      res.status(204).end();
    } catch (err: any) {
      internalError(res, 'Error in POST /api/assistant/nudges/read:', err);
    }
  });

  app.get('/api/assistant/nudges/prefs', authenticate, async (req: any, res) => {
    if (!req.user?.staffId) return res.json({ enabled: false });
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const { data, error } = await supabaseAdmin.from('salem_nudge_prefs').select('enabled')
        .eq('tenant_id', req.user.tenantId).eq('staff_id', req.user.staffId).maybeSingle();
      if (error) return internalError(res, 'Error in GET /api/assistant/nudges/prefs:', error);
      res.json({ enabled: data?.enabled !== false });
    } catch (err: any) {
      internalError(res, 'Error in GET /api/assistant/nudges/prefs:', err);
    }
  });

  app.put('/api/assistant/nudges/prefs', authenticate, async (req: any, res) => {
    if (typeof req.body?.enabled !== 'boolean' || !req.user?.staffId) return res.status(400).json({ error: 'bad_prefs' });
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const { error } = await supabaseAdmin.from('salem_nudge_prefs')
        .upsert({ tenant_id: req.user.tenantId, staff_id: req.user.staffId, enabled: req.body.enabled }, { onConflict: 'tenant_id,staff_id' });
      if (error) return internalError(res, 'Error in PUT /api/assistant/nudges/prefs:', error);
      res.json({ enabled: req.body.enabled });
    } catch (err: any) {
      internalError(res, 'Error in PUT /api/assistant/nudges/prefs:', err);
    }
  });

  app.get('/api/super-admin/salem-nudges', authenticate, authorize(['super_admin']), async (_req: any, res) => {
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const [settings, sent, clicked] = await Promise.all([
        supabaseAdmin.from('assistant_settings').select('nudges_enabled').eq('id', 'global').maybeSingle(),
        supabaseAdmin.from('salem_nudges').select('id', { count: 'exact', head: true }).gte('created_at', since),
        supabaseAdmin.from('salem_nudges').select('id', { count: 'exact', head: true }).gte('created_at', since).not('clicked_at', 'is', null),
      ]);
      const err = settings.error || sent.error || clicked.error;
      if (err) return internalError(res, 'Error in GET /api/super-admin/salem-nudges:', err);
      res.json({ enabled: settings.data?.nudges_enabled !== false, sent: sent.count ?? 0, clicked: clicked.count ?? 0 });
    } catch (err: any) {
      internalError(res, 'Error in GET /api/super-admin/salem-nudges:', err);
    }
  });

  app.put('/api/super-admin/salem-nudges', authenticate, authorize(['super_admin']), async (req: any, res) => {
    if (typeof req.body?.enabled !== 'boolean') return res.status(400).json({ error: 'bad_switch' });
    try {
      const { supabaseAdmin } = await import('../supabase-admin.ts');
      const { error } = await supabaseAdmin.from('assistant_settings').update({ nudges_enabled: req.body.enabled }).eq('id', 'global');
      if (error) return internalError(res, 'Error in PUT /api/super-admin/salem-nudges:', error);
      const { clearAssistantTurnCache } = await import('../assistantTurn.ts');
      clearAssistantTurnCache();
      res.json({ enabled: req.body.enabled });
    } catch (err: any) {
      internalError(res, 'Error in PUT /api/super-admin/salem-nudges:', err);
    }
  });
}
