import type express from 'express';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { internalError } from '../http';
import { clearAssistantTurnCache } from '../assistantTurn';
import { budgetLevel, controlsOut, keyChange, parseControls, settingsChanges, type ChangeRow } from '../assistantControls';

// The platform admin's assistant settings, read and saved, and a provider's key saved and tested: moved out of
// routes/assistant.ts unchanged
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
        ...controlsOut(data), // seen-assistant-admin-task.md, phase 3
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
      // seen-assistant-admin-task.md, phase 3: the switches, voice and budget, checked before anything is read.
      const controls = parseControls(data);
      if (!controls.ok) return res.status(400).json({ error: controls.error });
      // The page no longer shows the fallback order (phase 3 item 5): not sent, it is kept as it is.
      const fallbackSent = Array.isArray(data.fallbackOrder);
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

      const { data: before } = await supabaseAdmin.from("assistant_settings").select("*").eq("id", "global").maybeSingle();
      // Kept as it is -- less the provider that is now the main one, so it is never tried twice.
      if (!fallbackSent) updatePayload.fallback_order = (Array.isArray(before?.fallback_order) ? before.fallback_order : []).filter((p: string) => p !== activeProvider);
      Object.assign(updatePayload, controls.patch);
      const { data: updated, error } = await supabaseAdmin
        .from("assistant_settings")
        .update(updatePayload)
        .eq("id", "global")
        .select("*")
        .maybeSingle();

      if (error) return internalError(res, "Error in PUT /api/super-admin/assistant-settings:", error);
      clearAssistantTurnCache(); // the next turn reads the new settings
      await logChanges(supabaseAdmin, settingsChanges(before || {}, updatePayload, req.user?.email || null)); // phase 3 item 8

      await supabaseAdmin.from('saas_security_logs').insert({
        user_id: req.user?.uid,
        user_email: req.user?.email,
        action: 'assistant_settings_updated',
        details: `isEnabled=${updatePayload.is_enabled}, activeProvider=${updatePayload.active_provider}, activeModel=${updatePayload.active_model}, fallbackOrder=${JSON.stringify(updatePayload.fallback_order ?? 'kept')}`,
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
        ...controlsOut(updated),
        updatedAt: updated.updated_at,
        updatedBy: updated.updated_by,
        providers: await buildProviderStatusList(credRowsAfter || []),
      });
    } catch (err: any) {
      internalError(res, "Error in PUT /api/super-admin/assistant-settings:", err);
    }
  });
  // يحفظ مفتاح API لمزوّد واحد (إن أُرسل مفتاح جديد غير فارغ) ثم يختبر
  // الاتصال فوراً برسالة توليد قصيرة جداً -- لا فائدة من حفظ مفتاح دون
  // التحقق من صحته، ولا من اختبار مفتاح غير محفوظ. حقل apiKey فارغ = استخدم
  // المفتاح المحفوظ مسبقاً لهذا المزوّد (لإعادة اختباره فقط). يحدّث
  // last_tested_at/last_test_status/last_test_message بدقة النتيجة الفعلية.
  app.post("/api/super-admin/assistant-settings/providers/:providerKey/test", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { providerKey } = req.params;
      const { PROVIDERS, isKnownProvider, buildModelForProvider } = await import("../aiProviderRegistry.ts");
      if (!isKnownProvider(providerKey)) return res.status(400).json({ error: `مزوّد غير معروف: ${providerKey}` });

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { encryptApiKey, decryptApiKey, maskApiKey } = await import("../assistantCrypto.ts");

      const bodyApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
      const modelName = String(req.body?.modelName || PROVIDERS[providerKey].defaultModels[0]);

      let apiKeyToTest: string;
      if (bodyApiKey) {
        const { error: upsertErr } = await supabaseAdmin.from("assistant_provider_credentials").upsert({
          provider_key: providerKey,
          api_key_encrypted: encryptApiKey(bodyApiKey),
          is_configured: true,
          last_test_status: null,
          last_test_message: null,
          last_tested_at: null,
          updated_at: new Date().toISOString(),
          updated_by: req.user?.email || req.user?.uid || null,
        });
        if (upsertErr) return internalError(res, "Error in POST /api/super-admin/assistant-settings/providers/:providerKey/test (credential upsert):", upsertErr);
        clearAssistantTurnCache(); // the next turn uses the new key
        await logChanges(supabaseAdmin, [keyChange(providerKey, req.user?.email || null)]); // that it changed, never the key
        apiKeyToTest = bodyApiKey;
      } else {
        const { data: cred } = await supabaseAdmin
          .from("assistant_provider_credentials")
          .select("api_key_encrypted")
          .eq("provider_key", providerKey)
          .maybeSingle();
        if (!cred?.api_key_encrypted) {
          return res.status(400).json({ error: 'لا يوجد مفتاح محفوظ لهذا المزوّد لاختباره' });
        }
        apiKeyToTest = decryptApiKey(cred.api_key_encrypted);
      }

      let success = false;
      let message = '';
      try {
        const model = await buildModelForProvider(providerKey, modelName, apiKeyToTest);
        const { generateText } = await import('ai');
        await (await import('../assistantUsage.ts')).measuredCall(supabaseAdmin, { kind: 'connection_test', userId: req.user?.uid, provider: providerKey, model: modelName }, () => generateText({ model, prompt: 'قل "تم الاتصال بنجاح" فقط.', maxOutputTokens: 20 }));
        success = true;
        message = 'تم الاتصال بنجاح';
      } catch (err: any) {
        success = false;
        message = String(err?.message || 'فشل الاتصال').slice(0, 500);
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("assistant_provider_credentials")
        .update({
          last_tested_at: new Date().toISOString(),
          last_test_status: success ? 'success' : 'failed',
          last_test_message: success ? null : message,
        })
        .eq("provider_key", providerKey)
        .select("*")
        .maybeSingle();
      if (updateErr) logger.error({ err: updateErr }, '[assistant_provider_credentials] test-status update failed');

      let apiKeyMasked = '';
      if (updated?.api_key_encrypted) {
        try { apiKeyMasked = maskApiKey(decryptApiKey(updated.api_key_encrypted)); } catch { apiKeyMasked = '••••••••'; }
      }

      res.json({
        success,
        message,
        provider: {
          providerKey,
          label: PROVIDERS[providerKey].label,
          defaultModels: PROVIDERS[providerKey].defaultModels,
          isConfigured: Boolean(updated?.is_configured),
          hasApiKey: Boolean(updated?.api_key_encrypted),
          apiKeyMasked,
          lastTestedAt: updated?.last_tested_at || null,
          lastTestStatus: updated?.last_test_status || null,
          lastTestMessage: updated?.last_test_message || null,
        },
      });
    } catch (err: any) {
      internalError(res, "Error in POST /api/super-admin/assistant-settings/providers/:providerKey/test:", err);
    }
  });

  // seen-assistant-admin-task.md, phase 3 item 8: the last changes, before and after. A key's line has no value.
  app.get("/api/super-admin/assistant-settings/changes", authenticate, authorize(['super_admin']), async (_req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data, error } = await supabaseAdmin.from("assistant_settings_changes")
        .select("changed_at, changed_by, field, old_value, new_value").order("changed_at", { ascending: false }).limit(50);
      if (error) return internalError(res, "Error in GET /api/super-admin/assistant-settings/changes:", error);
      res.json({ items: data || [] });
    } catch (err: any) {
      internalError(res, "Error in GET /api/super-admin/assistant-settings/changes:", err);
    }
  });

  // Item 6: the shops whose owner agreed to another provider -- asked again if the provider changes.
  app.get("/api/super-admin/assistant-reconsent", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { isKnownProvider } = await import("../aiProviderRegistry.ts");
      const provider = String(req.query?.provider || '');
      if (!isKnownProvider(provider)) return res.status(400).json({ error: `مزوّد غير معروف: ${provider}` });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data, error } = await supabaseAdmin.rpc('assistant_reconsent_count', { p_provider: provider });
      if (error) return internalError(res, "Error in GET /api/super-admin/assistant-reconsent:", error);
      res.json({ count: Number(data) || 0 });
    } catch (err: any) {
      internalError(res, "Error in GET /api/super-admin/assistant-reconsent:", err);
    }
  });

  // Item 3: this month's cost against the budget, for the bell (50, 80 and 100%).
  app.get("/api/super-admin/assistant-budget", authenticate, authorize(['super_admin']), async (_req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const [cost, set] = await Promise.all([
        supabaseAdmin.rpc('assistant_month_cost'),
        supabaseAdmin.from("assistant_settings").select("monthly_budget_sar, budget_action, usd_to_sar").eq("id", "global").maybeSingle(),
      ]);
      if (cost.error || set.error) return internalError(res, "Error in GET /api/super-admin/assistant-budget:", cost.error || set.error);
      const out = controlsOut(set.data);
      const costSar = Math.round((Number(cost.data?.cost_usd) || 0) * out.usdToSar * 100) / 100;
      res.json({ month: cost.data?.month ?? null, costSar, budgetSar: out.monthlyBudgetSar, action: out.budgetAction,
        level: budgetLevel(costSar, out.monthlyBudgetSar), unpricedCalls: Number(cost.data?.unpriced_calls) || 0 });
    } catch (err: any) {
      internalError(res, "Error in GET /api/super-admin/assistant-budget:", err);
    }
  });
}

/** The change log is a record, never the save's problem: a failed write is logged and the save stands. */
async function logChanges(db: any, rows: ChangeRow[]): Promise<void> {
  if (!rows.length) return;
  try {
    const { error } = await db.from('assistant_settings_changes').insert(rows);
    if (error) throw error;
  } catch (err) {
    logger.warn({ err }, '[assistant-settings] the change log was not written');
  }
}
