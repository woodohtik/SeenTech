import type express from 'express';
import { authAdminErrorKind, userErrorBody } from '../userErrors';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { internalError } from '../http';

export function registerSaasTempPasswordRoutes(app: express.Express) {
  // seen-cto-code-review-2026-11-13.md C8: this route used to insert the
  // adjustment and, when status === "Approved", write branch_inventory and
  // stock_ledger directly through the service-role client with no role
  // check and no variant_id filter -- any authenticated user could POST
  // {status: "Approved"} and mutate stock, and the write overwrote every
  // variant of an item in one shot. The client now calls the
  // approve_stock_take Postgres RPC directly (role-checked, variant-aware,
  // atomic) instead of this route, so the unsafe write path is removed
  // rather than patched. The GET routes above stay -- they are read-only
  // history views, tenant-scoped, not a stock-mutation path.

  app.post("/api/saas/complete-temp-password", authenticate, async (req: any, res) => {
    try {
      const uid = req.user?.uid;
      if (!uid) {
        return res.status(401).json({ error: 'Unauthorized: User UID not found' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      
      // Fetch current temp passwords list
      const { data: tempPassSetting } = await supabaseAdmin
        .from('saas_settings')
        .select('*')
        .eq('key', 'temp_passwords')
        .maybeSingle();

      const currentTempPasswords = tempPassSetting?.value && typeof tempPassSetting.value === 'object'
        ? (tempPassSetting.value as Record<string, boolean>)
        : {};

      if (uid in currentTempPasswords) {
        const updatedTempPasswords = { ...currentTempPasswords };
        delete updatedTempPasswords[uid];

        await supabaseAdmin
          .from('saas_settings')
          .upsert({
            key: 'temp_passwords',
            value: updatedTempPasswords,
            updated_at: new Date().toISOString()
          });
      }

      res.json({ success: true });
    } catch (err: any) {
      internalError(res, "Error updating temp password status:", err);
    }
  });
}

export function registerSaasResetPasswordRoutes(app: express.Express) {
  // Resets a SaaS team member's password (super_admin-only -- "forgot
  // password" from /admin/team). Scoped to saas_users specifically: the
  // target `uid` must already be a SaaS team member, so this endpoint can't
  // be used to reset an arbitrary account's password platform-wide just
  // because the caller is a super_admin. Also flags the account as having a
  // temporary password (same as account creation), forcing the member to
  // pick their own on next login instead of the admin's choice staying
  // permanent.
  app.post("/api/saas/reset-member-password", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { uid, password } = req.body;
      if (!uid || !password) {
        return res.status(400).json({ error: 'uid and password are required' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'password must be at least 6 characters' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");

      const { data: member } = await supabaseAdmin.from('saas_users').select('uid').eq('uid', uid).maybeSingle();
      if (!member) {
        return res.status(404).json({ error: 'saas_team_member_not_found' });
      }

      const { resetStaffPassword } = await import("../staffAccountService.ts");
      const result = await resetStaffPassword(supabaseAdmin, String(uid), String(password));
      if (result.ok === false) {
        // seen-friendly-errors-everywhere-task.md: a code and a plain sentence; the detail stays in the log.
        logger.warn({ reason: result.error, detail: result.detail }, '[staff account]');
        const { kind } = authAdminErrorKind(result.error === 'email_already_in_use' ? 'already registered' : result.error === 'weak_password' ? 'password' : result.error === 'invalid_email' ? 'email' : '');
        return res.status(result.status).json(userErrorBody(req, kind, result.error));
      }

      // Same temp_passwords bookkeeping as account creation -- see
      // /api/saas/complete-temp-password above for how it's cleared.
      const { data: tempPassSetting } = await supabaseAdmin
        .from('saas_settings')
        .select('*')
        .eq('key', 'temp_passwords')
        .maybeSingle();
      const currentTempPasswords = tempPassSetting?.value && typeof tempPassSetting.value === 'object'
        ? (tempPassSetting.value as Record<string, boolean>)
        : {};
      await supabaseAdmin
        .from('saas_settings')
        .upsert({
          key: 'temp_passwords',
          value: { ...currentTempPasswords, [uid]: true },
          updated_at: new Date().toISOString()
        });

      res.json({ success: true });
    } catch (err: any) {
      internalError(res, "Error resetting SaaS member password:", err);
    }
  });
}
