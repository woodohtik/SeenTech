import type express from 'express';
import { userErrorBody } from '../userErrors';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { extractMaxTokensCeiling } from '../assistantReply';
import { recordProviderCall } from '../assistantUsage';

// The platform admin's «اختبار» of a provider's settings, moved out of
// routes/assistant.ts unchanged (seen-assistant-speed-task.md, phase 0, to keep
// that file under its size cap). Registered first by registerAssistantChatRoutes,
// so the route order is the same.
export function registerAssistantTestRoute(app: express.Express) {
  app.post("/api/super-admin/assistant-settings/test", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { aiProvider, modelName, apiKey, systemPrompt, temperature, maxTokens, message } = req.body || {};
      if (!message || typeof message !== 'string') {
        return res.status(400).json({ error: "Missing 'message' to test with" });
      }

      const { isKnownProvider, buildModelForProvider, PROVIDERS } = await import("../aiProviderRegistry.ts");
      const providerKey = isKnownProvider(aiProvider) ? aiProvider : 'gemini';

      let effectiveApiKey = typeof apiKey === 'string' && apiKey.trim().length > 0 ? apiKey.trim() : '';
      if (!effectiveApiKey) {
        const { supabaseAdmin } = await import("../supabase-admin.ts");
        const { data } = await supabaseAdmin
          .from("assistant_provider_credentials")
          .select("api_key_encrypted")
          .eq("provider_key", providerKey)
          .maybeSingle();
        if (data?.api_key_encrypted) {
          const { decryptApiKey } = await import("../assistantCrypto.ts");
          effectiveApiKey = decryptApiKey(data.api_key_encrypted);
        }
      }
      if (!effectiveApiKey) {
        return res.status(400).json({ error: "No API key configured to test with" });
      }

      const { streamText } = await import('ai');
      const model = await buildModelForProvider(providerKey, String(modelName || PROVIDERS[providerKey].defaultModels[0]), effectiveApiKey);
      const effectiveModelName = String(modelName || PROVIDERS[providerKey].defaultModels[0]);
      const requestedMaxTokens = Math.max(1, parseInt(maxTokens, 10) || 500);

      // seen-assistant-admin-task.md, phase 1: the admin's test is a call too -- its line, worked or failed.
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const usage = { kind: 'admin_test' as const, userId: req.user?.uid, provider: providerKey, model: effectiveModelName, startedAt: Date.now() };
      const result = streamText({
        model,
        system: String(systemPrompt || ''),
        messages: [{ role: 'user', content: message }],
        temperature: Math.min(1, Math.max(0, Number(temperature) || 0.7)),
        maxOutputTokens: requestedMaxTokens,
      });

      // نسخة مخصّصة من streamTextOrError هنا تحديداً (لا الدالة المشتركة):
      // زر "اختبار" الغرض منه بالذات كشف مشاكل الإعداد قبل الاعتماد عليها
      // فعلياً، فخطأ سقف max_tokens (شائع مع نماذج Groq الصغيرة/التجريبية،
      // انظر extractMaxTokensCeiling) يجب أن يظهر للسوبر أدمن بوضوح ليصحّح
      // الإعداد، لا أن يُخفى أو يُستبدَل صامتاً كما في محادثة الإنتاج.
      // seen-assistant-admin-task.md, phase 3 item 7: «measure» answers at the end, in JSON, with the reply's
      // tokens, time and cost as recorded; without it the reply streams as before.
      const measure = req.body?.measure === true;
      if (!measure) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      let wroteAny = false;
      let text = '';
      try {
        for await (const chunk of result.textStream) {
          wroteAny = true;
          if (measure) text += chunk;
          else res.write(chunk);
        }
        if (!measure) res.end();
        const summary = await recordProviderCall(supabaseAdmin, { ...usage, result: { steps: await Promise.resolve(result.steps).catch(() => []) } });
        if (measure) res.json({ text, ...summary });
      } catch (streamErr: any) {
        logger.error({ err: streamErr }, 'Assistant test stream error');
        await recordProviderCall(supabaseAdmin, { ...usage, failed: true });
        if (wroteAny && !measure) {
          res.write(`\n\n[${streamErr.message || 'حدث خطأ أثناء توليد الرد'}]`);
          res.end();
          return;
        }
        const ceiling = extractMaxTokensCeiling(streamErr.message);
        if (ceiling !== null) {
          return res.status(400).json({
            error: `النموذج "${effectiveModelName}" يسمح بحد أقصى ${ceiling} توكن للإخراج، لكن "الحد الأقصى للتوكنز" هنا مضبوط على ${requestedMaxTokens}. قلّل القيمة إلى ${ceiling} أو أقل ثم أعد الاختبار.`,
          });
        }
        return res.status(502).json({ error: streamErr.message || 'Assistant model call failed' });
      }
    } catch (err: any) {
      logger.error({ err }, "Error in POST /api/super-admin/assistant-settings/test");
      if (!res.headersSent) {
        // Super admin's provider test: the detail is the point of the test, so it goes in `details`.
        res.status(500).json({ ...userErrorBody(req, 'server'), details: String(err?.message || '') });
      }
    }
  });
}
