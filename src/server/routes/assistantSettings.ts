import type express from 'express';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { internalError } from '../http';
import { clearAssistantTurnCache } from '../assistantTurn';

// The platform admin's assistant settings, read and saved: moved out of routes/assistant.ts unchanged
// (seen-assistant-admin-task.md, phase 3, before its changes -- rule 6). Registered where they were.

// يبني تمثيل مصفوفة "providers" المرسلة للواجهة: صف من سجل PROVIDERS
// (aiProviderRegistry.ts) لكل مزوّد مدعوم -- حتى المزوّدين بلا صف بيانات
// اعتماد بعد يظهرون كـ "غير مُعدّين"، بدل الاعتماد فقط على الصفوف الموجودة
// فعلياً في assistant_provider_credentials.
export async function buildProviderStatusList(credRows: any[]) {
  const { PROVIDERS } = await import("../aiProviderRegistry.ts");
  const { decryptApiKey, maskApiKey } = await import("../assistantCrypto.ts");
  const credByKey = new Map((credRows || []).map((r: any) => [r.provider_key, r]));

  return Object.entries(PROVIDERS).map(([key, def]) => {
    const cred = credByKey.get(key);
    let apiKeyMasked = '';
    if (cred?.api_key_encrypted) {
      try { apiKeyMasked = maskApiKey(decryptApiKey(cred.api_key_encrypted)); } catch { apiKeyMasked = '••••••••'; }
    }
    return {
      providerKey: key,
      label: def.label,
      defaultModels: def.defaultModels,
      isConfigured: Boolean(cred?.is_configured),
      hasApiKey: Boolean(cred?.api_key_encrypted),
      apiKeyMasked,
      lastTestedAt: cred?.last_tested_at || null,
      lastTestStatus: cred?.last_test_status || null,
      lastTestMessage: cred?.last_test_message || null,
    };
  });
}

export function registerAssistantSettingsCoreRoutes(app: express.Express) {
  app.get("/api/super-admin/assistant-settings", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data, error } = await supabaseAdmin
        .from("assistant_settings")
        .select("*")
        .eq("id", "global")
        .maybeSingle();
      if (error) return internalError(res, "Error in GET /api/super-admin/assistant-settings:", error);
      if (!data) return res.status(404).json({ error: "Assistant settings not found" });

      const { data: credRows, error: credErr } = await supabaseAdmin.from("assistant_provider_credentials").select("*");
      if (credErr) return internalError(res, "Error in GET /api/super-admin/assistant-settings:", credErr);

      res.json({
        isEnabled: data.is_enabled,
        activeProvider: data.active_provider,
        activeModel: data.active_model,
        fallbackOrder: data.fallback_order || [],
        systemPrompt: data.system_prompt,
        temperature: data.temperature,
        maxTokens: data.max_tokens,
        dailyMessageLimit: data.daily_message_limit,
        updatedAt: data.updated_at,
        updatedBy: data.updated_by,
        providers: await buildProviderStatusList(credRows || []),
      });
    } catch (err: any) {
      internalError(res, "Error in GET /api/super-admin/assistant-settings:", err);
    }
  });
  app.put("/api/super-admin/assistant-settings", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const data = req.body;
      if (!data) return res.status(400).json({ error: "Missing body data" });

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { PROVIDERS, isKnownProvider } = await import("../aiProviderRegistry.ts");

      const activeProvider = String(data.activeProvider || '');
      if (!isKnownProvider(activeProvider)) {
        return res.status(400).json({ error: `مزوّد غير معروف: ${activeProvider}` });
      }
      const fallbackOrder: string[] = Array.isArray(data.fallbackOrder)
        ? Array.from(new Set(data.fallbackOrder.filter((p: any) => typeof p === 'string')))
        : [];
      for (const p of fallbackOrder) {
        if (!isKnownProvider(p)) return res.status(400).json({ error: `مزوّد غير معروف في الترتيب الاحتياطي: ${p}` });
      }

      // لا يمكن تفعيل مزوّد أو وضعه في الترتيب الاحتياطي قبل أن يكون له مفتاح
      // API صالح مُختبَر بنجاح -- تحقق خادمي حقيقي، وليس فقط تعطيل زر بالواجهة.
      const keysNeedingCheck = Array.from(new Set([activeProvider, ...fallbackOrder]));
      const { data: credRows, error: credErr } = await supabaseAdmin
        .from("assistant_provider_credentials")
        .select("provider_key, is_configured, last_test_status")
        .in("provider_key", keysNeedingCheck);
      if (credErr) return internalError(res, "Error in PUT /api/super-admin/assistant-settings (credentials check):", credErr);
      const credByKey = new Map((credRows || []).map((r: any) => [r.provider_key, r]));

      const notReady = keysNeedingCheck.filter((key) => {
        const cred = credByKey.get(key);
        return !cred || !cred.is_configured || cred.last_test_status !== 'success';
      });
      if (notReady.length > 0) {
        return res.status(400).json({
          error: `لا يمكن التفعيل قبل اختبار الاتصال بنجاح لهذا المزوّد: ${notReady.map((k) => PROVIDERS[k]?.label || k).join('، ')}`,
        });
      }

      const updatePayload: any = {
        is_enabled: Boolean(data.isEnabled),
        active_provider: activeProvider,
        active_model: String(data.activeModel || PROVIDERS[activeProvider].defaultModels[0]),
        fallback_order: fallbackOrder.filter((p) => p !== activeProvider),
        system_prompt: String(data.systemPrompt || ''),
        temperature: Math.min(1, Math.max(0, Number(data.temperature) || 0)),
        max_tokens: Math.max(1, parseInt(data.maxTokens, 10) || 500),
        daily_message_limit: Math.max(0, parseInt(data.dailyMessageLimit, 10) || 0),
        updated_at: new Date().toISOString(),
        updated_by: req.user?.email || req.user?.uid || null,
      };

      const { data: updated, error } = await supabaseAdmin
        .from("assistant_settings")
        .update(updatePayload)
        .eq("id", "global")
        .select("*")
        .maybeSingle();

      if (error) return internalError(res, "Error in PUT /api/super-admin/assistant-settings:", error);
      clearAssistantTurnCache(); // the next turn reads the new settings

      await supabaseAdmin.from('saas_security_logs').insert({
        user_id: req.user?.uid,
        user_email: req.user?.email,
        action: 'assistant_settings_updated',
        details: `isEnabled=${updatePayload.is_enabled}, activeProvider=${updatePayload.active_provider}, activeModel=${updatePayload.active_model}, fallbackOrder=${JSON.stringify(updatePayload.fallback_order)}`,
      }).then(({ error: logErr }: any) => {
        if (logErr) logger.warn({ err: logErr }, '[saas_security_logs] insert failed');
      });

      const { data: credRowsAfter } = await supabaseAdmin.from("assistant_provider_credentials").select("*");

      res.json({
        isEnabled: updated.is_enabled,
        activeProvider: updated.active_provider,
        activeModel: updated.active_model,
        fallbackOrder: updated.fallback_order || [],
        systemPrompt: updated.system_prompt,
        temperature: updated.temperature,
        maxTokens: updated.max_tokens,
        dailyMessageLimit: updated.daily_message_limit,
        updatedAt: updated.updated_at,
        updatedBy: updated.updated_by,
        providers: await buildProviderStatusList(credRowsAfter || []),
      });
    } catch (err: any) {
      internalError(res, "Error in PUT /api/super-admin/assistant-settings:", err);
    }
  });
}
