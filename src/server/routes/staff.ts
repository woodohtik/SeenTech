import type express from 'express';
import { authAdminErrorKind, userErrorBody } from '../userErrors';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { requirePermission, hasPermission } from '../middleware/requirePermission.ts';
import { logger } from "../logger.ts";
import { asyncHandler, internalError } from '../http';

// Verifies a staff PIN server-side. This must not be done client-side:
// the previous implementation fetched every active staff member's
// pin_hash to the browser (PinLogin.tsx) so it could compare locally — since
// PINs are only 4 digits (10,000 combinations), any staff member could
// capture a coworker's/owner's code from the network response and log in as
// them directly. This endpoint compares server-side and never returns any
// pin_hash to the client.
//
// E-1 (security-fix-tasklist.md): /api/staff/verify-pin had no attempt
// limiting at all -- a 4-digit PIN is only 10,000 combinations, so without
// this an authenticated attacker (any staff member's own session, since the
// endpoint only requires being logged in as *someone* on the tenant) could
// brute-force another staff member's PIN via straightforward scripted
// requests. 5 failed attempts locks out for an escalating window (1, 2, 4,
// 8, capped at 15 minutes), reset entirely on a successful match.
//
// (3، seen-comprehensive-review-fixes-task.md): كان هذا Map في الذاكرة --
// غير فعّال عبر نسخ Vercel Functions المتعددة (نفس درس printRelay.ts أعلى
// هذا الملف). انتقل لجدول pin_verify_attempts (نفس نمط tracking_attempts/
// print_pair_attempts)، عبر RPCين ذرّيين: record_pin_verify_failure يزيد
// العدّاد ويطبِّق القفل المتصاعد، وreset_pin_verify_attempts يصفّره عند
// نجاح المطابقة.
const VERIFY_PIN_MAX_ATTEMPTS = 5;

const VERIFY_PIN_MAX_LOCK_MINUTES = 15;

export function registerStaffPushSubscribeRoutes(app: express.Express) {
  // تسجيل اشتراك إشعارات Push للموظف (المرحلة 3) -- staff_id من
  // req.user.staffId (يُشتقّه authMiddleware.ts من الجلسة المصادَق عليها
  // نفسها أثناء تحقّقه من الدور/tenant، فلا حاجة لاستعلام staff ثانٍ هنا)،
  // لا يُقرأ من جسم الطلب إطلاقاً -- فلا يقدر أي موظف يسجّل توكِن جهازه باسم
  // موظف آخر. staffId يكون undefined لموظفي SaaS (saas_users، لا صف staff
  // لهم أصلاً) فيُرفَض الطلب بوضوح بدل استعلام يرجع فارغاً.
  app.post("/api/staff/push-subscribe", authenticate, asyncHandler(async (req: any, res) => {
    const staffId = req.user?.staffId;
    const fcmToken = (req.body || {}).fcmToken;
    if (!staffId) return res.status(404).json({ error: 'Staff record not found' });
    if (typeof fcmToken !== 'string' || !fcmToken || fcmToken.length > 4096) {
      return res.status(400).json({ error: 'Invalid subscription token' });
    }

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { error } = await supabaseAdmin.from('staff_push_subscriptions').upsert(
      { staff_id: staffId, fcm_token: fcmToken, updated_at: new Date().toISOString() },
      { onConflict: 'staff_id,fcm_token' }
    );
    if (error) {
      logger.error({ err: error }, '[staff/push-subscribe]');
      return res.status(500).json({ error: 'تعذّر تفعيل إشعارات الموظف حالياً، حاول مرة أخرى لاحقاً' });
    }

    res.json({ ok: true });
  }));
}

export function registerStaffCreateRoutes(app: express.Express) {
  // Creates a Supabase Auth account for a new staff/team member. This must be
  // server-side: supabaseAdmin.auth.admin.createUser() requires the
  // service-role key, which must never reach the browser. Replaces the old
  // client-side "spin up a secondary Firebase app" trick used by
  // SaaSTeamManagement.tsx / AddEmployeeModal.tsx / Staff.tsx.
  // seen-merchant-trial-test-2026-11-26.md, phase 1: an employee is made in one
  // request -- account, users row and staff row together, rolled back on any
  // failure (src/server/createStaffMember.ts).
  app.post("/api/staff/create", authenticate, requirePermission('staff.create'), async (req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { count: attemptCount, error: rateLimitError } = await supabaseAdmin
        .rpc('increment_staff_account_create_attempt', { p_caller_uid: req.user.uid })
        .then((r: any) => ({ count: r.data, error: r.error }));
      if (rateLimitError) {
        logger.warn({ err: rateLimitError }, '[staff/create] rate-limit check failed -- failing open');
      } else if (attemptCount > 5) {
        return res.status(429).json(userErrorBody(req, 'rate_limited'));
      }

      const { createOrUpdateStaffAccount } = await import("../staffAccountService.ts");
      const { createStaffMember } = await import("../createStaffMember.ts");
      const { userScopedClient } = await import("../userScopedClient.ts");
      const asUser = userScopedClient(req);
      const result = await createStaffMember({
        createAccount: (input) => createOrUpdateStaffAccount(supabaseAdmin, input),
        staffInsert: async (row) => {
          const { data, error } = await asUser.from('staff').insert(row).select('id').single();
          return { data: data as { id: string } | null, error };
        },
        auditInsert: async (row) => asUser.from('audit_logs').insert(row),
        deleteAuthUser: (uid) => supabaseAdmin.auth.admin.deleteUser(uid),
        deleteUsersRow: async (uid) => supabaseAdmin.from('users').delete().eq('id', uid),
      }, req.body || {}, { uid: req.user.uid, tenantId: req.user.tenantId, role: req.user.role, email: req.user.email });

      if (result.ok === false) {
        logger.warn({ reason: result.reason }, '[staff/create] refused');
        return res.status(result.status).json(userErrorBody(req, result.kind, result.reason));
      }
      res.json(result);
    } catch (err: any) {
      internalError(res, "Error creating staff:", err);
    }
  });
  app.post("/api/staff/create-account", authenticate, requirePermission('staff.create'), async (req: any, res) => {
    try {
      const { email, password, name } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: 'email and password are required' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { createOrUpdateStaffAccount } = await import("../staffAccountService.ts");

      // seen-cto-sprint0-critical-fixes-task.md item 1 (SRV-01): 5 attempts/
      // minute per caller -- same Postgres-backed fixed-window pattern as
      // print-pairing/PIN verify, keyed per uid since this route already
      // requires authenticate.
      const { count: attemptCount, error: rateLimitError } = await supabaseAdmin
        .rpc('increment_staff_account_create_attempt', { p_caller_uid: req.user.uid })
        .then((r: any) => ({ count: r.data, error: r.error }));
      if (rateLimitError) {
        logger.warn({ err: rateLimitError }, '[staff/create-account] rate-limit check failed -- failing open');
      } else if (attemptCount > 5) {
        return res.status(429).json({ error: 'too_many_attempts' });
      }

      // status-review-2026-11-17/C-sprint2-4.md item 4: the reset-existing-
      // account path was removed from createOrUpdateStaffAccount entirely
      // (it was a provable account-takeover vector -- see that function's
      // header comment), so an already-registered email now always comes
      // back as a 409 here and `alreadyExisted` is always false. No reset
      // audit log to write anymore.
      const result = await createOrUpdateStaffAccount(supabaseAdmin, {
        email: String(email),
        password,
        name,
        requesterTenantId: req.user.tenantId,
        requesterRole: req.user.role,
      });
      if (result.ok === false) {
        // seen-friendly-errors-everywhere-task.md: a code and a plain sentence; the detail stays in the log.
        logger.warn({ reason: result.error, detail: result.detail }, '[staff account]');
        const { kind } = authAdminErrorKind(result.error === 'email_already_in_use' ? 'already registered' : result.error === 'weak_password' ? 'password' : result.error === 'invalid_email' ? 'email' : '');
        return res.status(result.status).json(userErrorBody(req, kind, result.error));
      }

      res.json({ uid: result.uid, alreadyExisted: result.alreadyExisted });
    } catch (err: any) {
      internalError(res, "Error creating staff account:", err);
    }
  });
}

export function registerStaffPinRoutes(app: express.Express) {
  // PINs are intentionally stored and compared as plain 4-digit strings (not
  // bcrypt-hashed) per explicit product decision -- the admin needs to be able
  // to look a staff member's PIN back up (see GET /api/staff/pins) to hand it
  // out or resolve a "my PIN doesn't work" report, which an irreversible hash
  // can never support.
  app.post("/api/staff/verify-pin", authenticate, async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
      }

      const { pin, mode } = req.body;
      if (!pin || typeof pin !== 'string') {
        return res.status(400).json({ error: 'pin is required' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");

      // seen-cto-sprint0-critical-fixes-task.md item 7 (SRV-04): check-unique
      // used to be exempt from this limiter entirely and callable by any
      // authenticated staff member -- any cashier could enumerate all 10,000
      // PINs with no throttle, learn which ones exist in the tenant, then
      // call this same endpoint in normal mode once per known PIN (never a
      // wrong guess, so the 5-attempt lock never triggers) to find out which
      // one belongs to the owner/admin. It's only ever used while an
      // owner/admin/manager is setting someone else's PIN (Staff.tsx) -- not
      // a path a regular login needs -- so it's now owner/admin/manager-only,
      // and rate-limited under its OWN key (never shared with the real login
      // counter below, so checking uniqueness repeatedly while picking a PIN
      // can't lock out that admin's own login attempts, or vice versa).
      if (mode === 'check-unique') {
        // seen-permissions-fix-task.md Phase 3: whoever adds or edits staff sets their PIN.
        const mayCheck = (await hasPermission(req, 'staff.create')) || (await hasPermission(req, 'staff.edit'));
        if (!mayCheck) return res.status(403).json({ error: 'forbidden', permission: 'staff.create|staff.edit' });

        // seen-status-fix-regressions-task.md item 8: this mode returns
        // before the failure-recording block below ever runs, so nothing
        // was actually throttling it -- a dedicated 20/minute-per-caller
        // counter, recorded on every call (not just a "wrong guess").
        const { count: uniqueCheckCount, error: uniqueRateLimitError } = await supabaseAdmin
          .rpc('increment_check_unique_attempt', { p_caller_uid: req.user.uid })
          .then((r: any) => ({ count: r.data, error: r.error }));
        if (uniqueRateLimitError) {
          logger.warn({ err: uniqueRateLimitError }, '[pin/check-unique] rate-limit check failed -- failing open');
        } else if (uniqueCheckCount > 20) {
          return res.status(429).json({ error: 'too_many_attempts' });
        }
      }

      const attemptKey = mode === 'check-unique'
        ? `${tenantId}:${req.user?.uid}:check-unique`
        : `${tenantId}:${req.user?.uid}`;
      {
        const { data: rec } = await supabaseAdmin.from('pin_verify_attempts').select('lock_until').eq('attempt_key', attemptKey).maybeSingle();
        if (rec?.lock_until && new Date(rec.lock_until).getTime() > Date.now()) {
          return res.status(429).json({
            error: 'محاولات كثيرة جداً. يرجى الانتظار قبل إعادة المحاولة.',
            retryAfterSeconds: Math.ceil((new Date(rec.lock_until).getTime() - Date.now()) / 1000),
          });
        }
      }

      const [{ data: staffData }, { data: rolesData }] = await Promise.all([
        supabaseAdmin.from('staff').select('id, tenant_id, uid, name, email, phone, role, role_id, branch_id, status, pin_hash, must_change_pin').eq('tenant_id', tenantId).eq('status', 'active'),
        supabaseAdmin.from('roles').select('id, role_key').or(`tenant_id.is.null,tenant_id.eq.${tenantId}`),
      ]);

      const rolesMap = new Map((rolesData || []).map((r: any) => [r.id, r.role_key]));
      let matched: any = null;
      for (const s of staffData || []) {
        if (!s.pin_hash) continue;
        if (s.pin_hash === pin) {
          matched = s;
          break;
        }
      }

      if (mode === 'check-unique') {
        return res.json({ isUnique: !matched });
      }

      if (!matched) {
        if (attemptKey) {
          await supabaseAdmin.rpc('record_pin_verify_failure', {
            p_key: attemptKey,
            p_max_attempts: VERIFY_PIN_MAX_ATTEMPTS,
            p_max_lock_minutes: VERIFY_PIN_MAX_LOCK_MINUTES,
          });
        }

        // A PIN activated before PINs switched from bcrypt hashes to plain
        // text is still sitting there as an old hash, which can never equal
        // anything typed in (hashing is one-way -- the original PIN can't be
        // recovered from it). That looks identical to a wrong PIN from the
        // client's side unless it's told to point at "needs reactivating"
        // instead of "you mistyped it".
        const hasLegacyHash = (staffData || []).some((s: any) => s.pin_hash && /^\$2[aby]\$/.test(s.pin_hash));
        return res.status(404).json({ matched: false, hasLegacyPins: hasLegacyHash });
      }

      // seen-readiness-fixes-task.md SECURITY-05: a correct PIN no longer resets
      // the failure count -- a cashier who knows her own PIN could otherwise
      // alternate guesses at the owner's PIN with her own and never be locked.
      // Failures expire after 15 quiet minutes instead (record_pin_verify_failure).

      // seen-permissions-fix-task.md Phase 2: from now on this device's
      // requests are this employee's (12 hours at most, ended on logout, lock
      // and idle). Without the session the UI would show them while the
      // server still saw the device account, so no token -> no switch.
      const { createActingSession } = await import('../actingSession.ts');
      const actingToken = await createActingSession(supabaseAdmin, {
        tenantId: matched.tenant_id,
        authUid: req.user.uid,
        staffId: matched.id,
      });

      const actualRole = matched.role_id ? (rolesMap.get(matched.role_id) || matched.role) : matched.role;
      res.json({
        matched: true,
        actingToken,
        staff: {
          id: matched.id,
          name: matched.name,
          email: matched.email,
          phone: matched.phone,
          role: actualRole,
          roleId: matched.role_id,
          status: matched.status,
          tenantId: matched.tenant_id,
          branchId: matched.branch_id,
          mustChangePin: matched.must_change_pin,
          isTest: matched.is_test,
          commission_type: matched.commission_type,
          commission_value: matched.commission_value,
          has_seen_onboarding: matched.has_seen_onboarding,
          createdAt: matched.created_at,
          updatedAt: matched.updated_at,
        },
      });
    } catch (err: any) {
      internalError(res, "Error verifying staff PIN:", err);
    }
  });
  // seen-permissions-fix-task.md Phase 2: end a PIN session (logout, lock,
  // idle, switching to someone else). Only this device account's own tokens.
  app.post("/api/staff/acting-session/end", authenticate, async (req: any, res) => {
    try {
      const token = typeof req.body?.token === 'string' ? req.body.token : '';
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { endActingSession } = await import('../actingSession.ts');
      await endActingSession(supabaseAdmin, { authUid: req.user.uid, token });
      res.status(204).end();
    } catch (err: any) {
      internalError(res, "Error ending a PIN session:", err);
    }
  });
  // Returns every active staff member's plain-text PIN for this tenant, so the
  // owner can look one up to hand out or resolve a "PIN doesn't work" report.
  // Restricted to 'owner'/'super_admin' server-side (not admin/manager, per
  // explicit product decision on 2026-09-08 -- plaintext PIN storage stays,
  // but exposure is narrowed to the tenant owner only): the `staff` table's
  // RLS only scopes SELECT by tenant, not by role, so a plain client-side
  // query (or any staff member with devtools) would otherwise let any staff
  // member -- down to a cashier -- read every coworker's, and the owner's,
  // login PIN directly.
  app.get("/api/staff/pins", authenticate, authorize(['super_admin', 'owner']), async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data, error } = await supabaseAdmin
        .from('staff')
        .select('id, pin_hash')
        .eq('tenant_id', tenantId)
        .not('pin_hash', 'is', null);

      if (error) throw error;

      // A PIN activated before PINs switched from bcrypt hashes to plain text
      // still has its old hash sitting in this column -- surface that as
      // `legacy: true` instead of dumping the raw hash string into the PIN
      // display column.
      res.json({
        pins: (data || []).map((s: any) => {
          const isLegacy = /^\$2[aby]\$/.test(s.pin_hash || '');
          return { id: s.id, pin: isLegacy ? null : s.pin_hash, legacy: isLegacy };
        }),
      });
    } catch (err: any) {
      internalError(res, "Error fetching staff pins:", err);
    }
  });
}
