import type express from 'express';
import { authenticate } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { internalError } from '../http';

// Moved out of routes/assistant.ts, unchanged but for the owner's turning on
// (seen-legal-final-decisions-2026-12-07.md, decision 15): the answer also says
// whether the shop's owner has turned the assistant on (optedIn), whether the
// person asking is that owner (canOptIn), and the company the notice names.
export function registerAssistantStatusRoute(app: express.Express) {
  // خفيف ومتاح لأي مستخدم مسجّل دخول (Admin/Cashier) — الـ Widget يسأله فقط
  // "هل أعرض الزر العائم أصلاً؟"، بلا أي بيانات حساسة. يجمع بين المفتاح العام
  // (assistant_settings.is_enabled، يُطفئ المساعد للمنصة بأكملها) وتعطيل خاص
  // بهذا المشترك تحديداً (tenants.assistant_enabled، يديره السوبر أدمن لكل
  // مشترك على حدة من لوحة إدارة المشتركين) -- كلاهما يجب أن يكون مفعّلاً.
  app.get("/api/assistant-settings/status", authenticate, async (req: any, res) => {
    try {
      // The platform team's accounts have no shop (tenantId "saas_management"),
      // so no assistant -- answered quietly instead of a 500 from comparing
      // that marker with the uuid tenant ids below.
      const { hasReadyProvider, isShopTenantId } = await import("../assistantReadiness.ts");
      if (!isShopTenantId(req.user?.tenantId)) return res.json({ isEnabled: false });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      // seen-ai-assistant-redesign-task.md 2-3: also how many messages are left
      // today. The counter (increment_assistant_usage) keys on the database's
      // current_date, which is UTC on Supabase -- the same date is read here.
      const usageDate = new Date().toISOString().slice(0, 10);
      const [{ data, error }, { data: tenant, error: tenantErr }, { data: usage, error: usageErr }, { data: creds, error: credsErr }] = await Promise.all([
        supabaseAdmin.from("assistant_settings").select("is_enabled, daily_message_limit, active_provider, fallback_order").eq("id", "global").maybeSingle(),
        req.user?.tenantId
          ? supabaseAdmin.from("tenants").select("assistant_enabled, owner_uid, assistant_daily_limit").eq("id", req.user.tenantId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        req.user?.tenantId
          ? supabaseAdmin.from("assistant_usage_daily").select("message_count").eq("tenant_id", req.user.tenantId).eq("usage_date", usageDate).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        // Only whether a key is saved -- never the key itself.
        supabaseAdmin.from("assistant_provider_credentials").select("provider_key, is_configured, api_key_encrypted"),
      ]);
      // Decision 15: locked until the shop's owner turns it on, after the notice that names the provider.
      const { readOptIn, providerCompany, canOwnerOptIn } = await import("../assistantOptIn.ts");
      const optIn = {
        optedIn: await readOptIn(supabaseAdmin, req.user.tenantId, data?.active_provider),
        canOptIn: canOwnerOptIn({ ownerUid: tenant?.owner_uid, uid: req.user?.uid, staffId: req.user?.staffId, deviceStaffId: req.user?.deviceStaffId }),
        provider: providerCompany(data?.active_provider),
      };
      if (error) return internalError(res, "Error in GET /api/assistant-settings/status:", error);
      if (tenantErr) return internalError(res, "Error in GET /api/assistant-settings/status:", tenantErr);
      if (credsErr) return internalError(res, "Error in GET /api/assistant-settings/status:", credsErr);
      // The launcher shows only when a question could be answered: switched on
      // for the platform and this shop, and a provider the chat route would
      // use has a saved key. Without one every question got the 503
      // "not configured" reply (production, 2026-11-20).
      const isEnabled = Boolean(data?.is_enabled) && tenant?.assistant_enabled !== false && hasReadyProvider(data || {}, creds);
      // No limit configured (0) means unlimited: the counts are left out.
      const dailyLimit = dailyLimitFor(data?.daily_message_limit, tenant?.assistant_daily_limit);
      if (usageErr) logger.error({ err: usageErr }, "assistant usage read failed");
      if (dailyLimit <= 0 || usageErr) return res.json({ isEnabled, ...optIn });
      const usedToday = Math.max(0, Number(usage?.message_count) || 0);
      res.json({ isEnabled, ...optIn, dailyLimit, usedToday, remaining: Math.max(0, dailyLimit - usedToday) });
    } catch (err: any) {
      internalError(res, "Error in GET /api/assistant-settings/status:", err);
    }
  });
}

/** The shop's own daily limit when it has one, else the platform's; 0 is no limit (seen-assistant-admin-task.md, phase 1). */
export function dailyLimitFor(platformLimit: unknown, shopLimit: unknown): number {
  if (typeof shopLimit === 'number' && Number.isFinite(shopLimit)) return Math.max(0, shopLimit);
  return Number(platformLimit) || 0;
}
