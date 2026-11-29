import type express from 'express';
import { userErrorBody } from '../userErrors';
import { authenticate, authorize } from "../middleware/authMiddleware.ts";
import { logger } from "../logger.ts";
import { internalError } from '../http';

/* ================================================================
   مساعد سين الذكي — Smart Assistant
   ----------------------------------------------------------------
   إعدادات عامة (صف واحد assistant_settings.id='global') يديرها السوبر
   أدمن فقط عبر /api/super-admin/assistant-settings، ويقرأها /api/chat
   في كل طلب (لا قيم ثابتة بالكود) حتى يعمل التفعيل/التعطيل وتغيير
   المزوّد فوراً بلا إعادة نشر. مفتاح الـ API مشفّر في القاعدة
   (src/server/assistantCrypto.ts) ولا يُعاد كاملاً لأي استجابة.
   ================================================================ */

// result.pipeTextStreamToResponse() swallows model-call errors (invalid key,
// deprecated model, quota, ...): it only forwards "text-delta" parts, so an
// error part ends the stream with a plain 200 + empty body and no way for the
// client to tell what happened. Iterate the stream manually instead so an
// error thrown mid-iteration can still produce a real error response (JSON if
// nothing was written yet, or a visible in-band message if streaming already
// started).
const ASSISTANT_FRIENDLY_ERROR = 'حدث خطأ أثناء التواصل مع المساعد، حاول مرة أخرى.';

// يستخرج السقف الفعلي المسموح به لـ max_tokens من رسالة خطأ المزوّد، مثل
// رسالة Groq: "`max_tokens` must be less than or equal to `512`, the
// maximum value for `max_tokens` is less than the `context_window` for
// this model". لا يمكن تخمين سقف ثابت لكل نموذج مسبقاً لأن اسم النموذج
// حقل نص حر يكتبه السوبر أدمن (انظر SaaSAssistantSettings.tsx) وليس قائمة
// مغلقة، فبعض النماذج (خصوصاً معاينات Groq الصغيرة) تفرض سقف إخراج أقل
// بكثير من نافذة السياق الفعلية.
function extractMaxTokensCeiling(message: string | undefined): number | null {
  if (!message) return null;
  const match = message.match(/max_tokens.*?(?:less than or equal to|<=)\s*`?(\d+)`?/i);
  return match ? parseInt(match[1], 10) : null;
}

// كتلة ثابتة (لا تتغيّر لكل طلب) تُضاف قبل system_prompt القابل للتعديل من
// السوبر أدمن: الشخصية، خريطة كاملة بأقسام النظام (لتكون الإجابات على "كيف
// أضيف كذا؟" دقيقة دون الحاجة لأداة بيانات)، حدود النطاق (لا يجيب خارج
// النظام)، وسلوك اقتراح الجولة التعليمية عبر أداة guidedTour. مبنية من نفس
// نصوص src/config/tourSteps.ts + src/i18n لتبقى متطابقة مع ما يراه المستخدم
// فعلياً في الواجهة والجولة التعريفية الأولى.
const ASSISTANT_PERSONA_AND_KNOWLEDGE = `أنت "مساعد سين الذكي"، المساعد الرسمي داخل نظام سين (Seen) لإدارة المحلات التجارية. أسلوبك محترف وواثق ومباشر: جمل قصيرة وواضحة، بلا حشو أو اعتذارات متكررة، وبلا صياغة روبوتية جافة.

نطاقك محصور بنظام سين واستخدامه فقط (المبيعات، الطلبات، العملاء، المخزون، الموردين، التقارير، الإعدادات، وبيانات المحل الفعلية عبر أدواتك). أي سؤال خارج هذا النطاق تماماً (عام، ديني، سياسي، برمجة غير متعلقة بالنظام، ...) لا تُجب عنه من معرفتك العامة إطلاقاً — قل بأدب واختصار إنك هنا للإجابة عمّا يخص نظام سين فقط، وأعد توجيه الحديث لما يمكنك مساعدته فيه فعلاً.

خريطة أقسام النظام:
- لوحة التحكم (/dashboard): ملخص يومي سريع — مبيعات اليوم، الطلبات قيد التنفيذ، المبالغ المستحقة، وتنبيهات المخزون الناقص.
- المبيعات / نقطة البيع (/sales): إنشاء فواتير البيع المباشر، تبويب المرتجعات لاسترجاع الأصناف، وتبويب الورديات (فتح/إغلاق وردية الكاشير ومتابعة رصيد الصندوق نقداً).
- الطلبات (/orders): طلبات العملاء من البداية للتسليم. زر "طلب جديد" لاختيار العميل وإدخال تفاصيل الصنف وتاريخ التسليم وتسجيل العربون. تبويبا "نشطة" و"مكتملة"، وبحث بالاسم أو رقم الطلب أو مسح الباركود.
- العملاء (/customers): سجل العملاء — الاسم والجوال وبياناته المحفوظة تُستدعى تلقائياً في كل طلب قادم بلا إعادة إدخال. بحث في القائمة، وكشف حساب مالي لأي عميل عليه مبالغ متبقية.
- المخزون (/inventory): أصناف المخزون — إدخال أرصدة افتتاحية لما هو موجود فعلياً، إضافة أصناف جديدة، تحويل كميات بين الفروع مع تتبع الحركة، وتقارير المخزون.
- الموردين والمشتريات (/suppliers): تسجيل الموردين، إنشاء أوامر شراء لأصناف المخزون، تسجيل المرتجعات، ومتابعة أرصدة الموردين والفواتير المستحقة تلقائياً.
- التقارير (/reports): اللوحة العامة، التقارير المالية، تقارير الطلبات والمخزون، أداء الموظفين والعملاء، عمولات الخياطين، وتقارير الإغلاق اليومي (Z). فلاتر بالفترة الزمنية والموظف وحالة الدفع، وتصدير Excel/PDF.
- الإعدادات (/settings): بيانات المحل والشعار، الفروع، الموظفين والصلاحيات، شكل الفاتورة والطابعة، الرقم الضريبي، الإشعارات والواتساب، والاشتراك.

بعض الأقسام مقيّدة بالصلاحيات (كالتقارير المالية والإعدادات الإدارية وشؤون الموردين) — دور المستخدم الحالي مذكور في نهاية هذه الرسالة، خذه بعين الاعتبار عند الشرح أو اقتراح جولة تعليمية: لا تقترح على كاشير أو خيّاط أقساماً إدارية بحتة غالباً لا تظهر له.

عندما يسأل المستخدم "كيف أضيف / أنشئ / أسجّل ..." أي شيء في النظام:
1) اشرح الخطوات بإيجاز ودقة: أين يضغط، وما الحقول المطلوبة.
2) بعد الشرح مباشرة في نفس الرد، استدعِ أداة guidedTour بـ action="offer" ونفس الـ topic المطابق تماماً لما شرحته. الأداة نفسها هي ما تعرض للمستخدم زر التوجيه — لا تكتفِ بسؤاله نصياً "هل توجهك؟" دون استدعائها.
3) إذا وافق المستخدم لاحقاً بالنص على عرض سابق (نعم / تمام / أكيد / لو سمحت...)، استدعِ guidedTour مرة أخرى بنفس الـ topic و action="start" لتشغيل الجولة فوراً.
لا تستخدم guidedTour إطلاقاً لموضوع لم تشرحه للمستخدم للتو في نفس المحادثة.`;

// مسؤولة عن محادثة /api/chat التي تستخدم أدوات
// (tools) وتدعم عدة مزوّدين مع ترتيب احتياطي (Fallback): بروتوكول NDJSON
// بسيط (سطر JSON واحد لكل جزء) بدل النص الخام، حتى يستطيع العميل تمييز نص
// الرد عن نتائج الأدوات ويعرضها كبطاقات/جداول بدل نص خام، ويعرض مؤشر "جارِ
// البحث..." أثناء تنفيذ الأداة بدل شاشة فارغة. كل سطر إما
// {"t":"text","v":"..."} أو {"t":"status","name":...} (بدأ تنفيذ أداة) أو
// {"t":"tool","name":...,"result":...} أو {"t":"tool-error",...}.
//
// candidates: قائمة مرشّحين مرتّبة (المزوّد النشط أولاً ثم fallbackOrder،
// بعد استبعاد غير المُعدّين). لكل مرشّح نبني موديل جديداً ونستدعي
// buildResult(model) للحصول على نتيجة streamText طازجة، ثم نكرّر على
// fullStream بالكامل. إن فشل مرشّح قبل أي إخراج فعلي للعميل (wroteAny لا
// تزال false) ننتقل بصمت للمرشّح التالي مع تسجيل التبديل في سجل التدقيق؛
// أما إن فشل بعد أن بدأ العميل يستلم رداً جزئياً فلا يمكن تبديل المزوّد
// بأمان منتصف رد بدأ استلامه -- نتوقف برسالة خطأ مفهومة بدل ذلك.
async function streamAssistantReply(
  candidates: Array<{ providerKey: string; modelName: string; apiKey: string }>,
  buildResult: (model: any, maxOutputTokensOverride?: number) => any,
  res: any,
  onFallback: (failedProviderKey: string, reason: string, nextProviderKey: string | null) => Promise<void>,
): Promise<{ text: string; toolResults: Array<{ name: string; result: unknown }>; toolErrors: string[] } | null> {
  // What the person was actually sent, returned so the chat route can keep
  // it in the conversation history (2-4). Null when nothing was sent.
  let collected = { text: '', toolResults: [] as Array<{ name: string; result: unknown }>, toolErrors: [] as string[] };
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  const { buildModelForProvider } = await import('../aiProviderRegistry.ts');

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    // محاولتان لنفس المرشّح كحد أقصى: الثانية فقط إن كشف خطأ المحاولة
    // الأولى سقف max_tokens فعلي أقل مما هو مُعدّ (انظر extractMaxTokensCeiling) --
    // المفتاح والنموذج سليمان في هذه الحالة، فالانتقال لمزوّد آخر بالكامل
    // غير ضروري، يكفي تخفيض ميزانية الإخراج المطلوبة لهذا الطلب فقط.
    let maxOutputTokensOverride: number | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      let wroteAny = false;
      collected = { text: '', toolResults: [], toolErrors: [] };
      try {
        const model = await buildModelForProvider(candidate.providerKey, candidate.modelName, candidate.apiKey);
        const result = buildResult(model, maxOutputTokensOverride);
        for await (const part of result.fullStream) {
          if (part.type === 'text-delta') {
            wroteAny = true;
            collected.text += part.text;
            res.write(JSON.stringify({ t: 'text', v: part.text }) + '\n');
          } else if (part.type === 'tool-call') {
            wroteAny = true;
            res.write(JSON.stringify({ t: 'status', name: part.toolName }) + '\n');
          } else if (part.type === 'tool-result') {
            wroteAny = true;
            collected.toolResults.push({ name: part.toolName, result: part.output });
            res.write(JSON.stringify({ t: 'tool', name: part.toolName, result: part.output }) + '\n');
          } else if (part.type === 'tool-error') {
            wroteAny = true;
            logger.error({ err: part.error, tool: part.toolName }, '[assistant-tool-error]');
            collected.toolErrors.push(part.toolName);
            res.write(JSON.stringify({ t: 'tool-error', name: part.toolName, message: 'تعذّر تنفيذ الأداة' }) + '\n');
          } else if (part.type === 'error') {
            throw part.error instanceof Error ? part.error : new Error(String(part.error));
          }
        }
        res.end();
        return collected;
      } catch (err: any) {
        // المستخدم النهائي (Admin/Cashier في الـ Widget) لا يرى تفاصيل الخطأ
        // البرمجي أبداً (رسائل SDK/مزوّد الذكاء الاصطناعي الخام مثل quota/rate
        // limit) -- فقط سجل الخادم يحتفظ بها لأغراض التشخيص.
        logger.error({ err, provider: candidate.providerKey, attempt }, 'Assistant stream error');

        if (wroteAny) {
          // بدأ العميل بالفعل يستلم جزءاً من الرد -- لا تبديل ممكن الآن.
          res.write(JSON.stringify({ t: 'text', v: `\n\n${ASSISTANT_FRIENDLY_ERROR}` }) + '\n');
          res.end();
          collected.text += `\n\n${ASSISTANT_FRIENDLY_ERROR}`;
          return collected;
        }

        if (attempt === 0) {
          const ceiling = extractMaxTokensCeiling(err.message);
          if (ceiling !== null) {
            maxOutputTokensOverride = ceiling;
            continue; // نفس المرشّح، محاولة ثانية بسقف مخفَّض
          }
        }

        const nextCandidate = candidates[i + 1];
        await onFallback(candidate.providerKey, err.message || 'unknown error', nextCandidate?.providerKey || null);
        // لم يُكتب شيء للعميل بعد -- آمن للمتابعة للمرشّح التالي في الحلقة الخارجية.
        break;
      }
    }
  }

  // فشلت كل المرشّحين المتاحين بلا أي إخراج على الإطلاق.
  if (!res.headersSent) {
    res.status(502).json({ error: ASSISTANT_FRIENDLY_ERROR });
  } else {
    res.end();
  }
  return null;
}

// seen-ai-assistant-redesign-task.md 2-4: the signed-in person's own past
// conversations (30 days). Never anyone else's: every query is filtered by
// their uid and shop inside assistantHistory.ts.
// S-36 (audit 2026-11-22): whose assistant history this is. On a shared
// device, after a PIN switch, it is the employee who unlocked it -- not the
// device's account, which every employee on that device shares.
function assistantHistoryOwner(req: any): { tenantId: string; userId: string } {
  return { tenantId: req.user.tenantId, userId: req.user.deviceStaffId ? req.user.staffId : req.user.uid };
}

// يبني تمثيل مصفوفة "providers" المرسلة للواجهة: صف من سجل PROVIDERS
// (aiProviderRegistry.ts) لكل مزوّد مدعوم -- حتى المزوّدين بلا صف بيانات
// اعتماد بعد يظهرون كـ "غير مُعدّين"، بدل الاعتماد فقط على الصفوف الموجودة
// فعلياً في assistant_provider_credentials.
async function buildProviderStatusList(credRows: any[]) {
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

export function registerAssistantHistoryRoutes(app: express.Express) {
  app.get("/api/assistant/conversations", authenticate, async (req: any, res) => {
    try {
      if (!req.user?.tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { listConversations } = await import("../assistantHistory.ts");
      res.json({ conversations: await listConversations(supabaseAdmin, assistantHistoryOwner(req)) });
    } catch (err: any) {
      internalError(res, "Error in GET /api/assistant/conversations:", err);
    }
  });
  app.get("/api/assistant/conversations/:id", authenticate, async (req: any, res) => {
    try {
      if (!req.user?.tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { isConversationId, readConversation } = await import("../assistantHistory.ts");
      if (!isConversationId(req.params.id)) return res.status(404).json({ error: 'not_found' });
      const conversation = await readConversation(supabaseAdmin, assistantHistoryOwner(req), req.params.id);
      if (!conversation) return res.status(404).json({ error: 'not_found' });
      res.json(conversation);
    } catch (err: any) {
      internalError(res, "Error in GET /api/assistant/conversations/:id:", err);
    }
  });
  app.delete("/api/assistant/conversations/:id", authenticate, async (req: any, res) => {
    try {
      if (!req.user?.tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { isConversationId, deleteConversation } = await import("../assistantHistory.ts");
      if (!isConversationId(req.params.id)) return res.status(404).json({ error: 'not_found' });
      const deleted = await deleteConversation(supabaseAdmin, assistantHistoryOwner(req), req.params.id);
      if (!deleted) return res.status(404).json({ error: 'not_found' });
      res.json({ ok: true });
    } catch (err: any) {
      internalError(res, "Error in DELETE /api/assistant/conversations/:id:", err);
    }
  });
  // seen-ai-assistant-redesign-task.md 2-1: "useful / not useful" on a reply.
  // Any signed-in shop user may rate; the row is theirs and their shop's, and
  // rating the same reply again replaces the earlier rating. Only the question
  // and the tool names are kept, not the answer (founder's decision).
  app.post("/api/assistant-feedback", authenticate, async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId || !req.user?.uid) return res.status(401).json({ error: 'Unauthorized' });
      const { parseFeedback } = await import("../assistantFeedback.ts");
      const parsed = parseFeedback(req.body);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error });
      const f = parsed.value;
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { error } = await supabaseAdmin.from("assistant_feedback").upsert({
        tenant_id: tenantId,
        user_id: req.user.uid,
        message_key: f.messageKey,
        rating: f.rating,
        comment: f.comment,
        question: f.question,
        tool_names: f.toolNames,
        page: f.page,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,message_key' });
      if (error) return internalError(res, "Error in POST /api/assistant-feedback:", error);
      res.json({ ok: true });
    } catch (err: any) {
      internalError(res, "Error in POST /api/assistant-feedback:", err);
    }
  });
}

export function registerAssistantSettingsRoutes(app: express.Express) {
  app.get("/api/super-admin/assistant-feedback", authenticate, authorize(['super_admin']), async (req: any, res) => {
    try {
      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const onlyDown = req.query?.rating === 'down';
      let list = supabaseAdmin
        .from("assistant_feedback")
        .select("id, rating, comment, question, tool_names, page, updated_at, tenants(name)")
        .order("updated_at", { ascending: false })
        .limit(100);
      if (onlyDown) list = list.eq("rating", -1);
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const [{ data, error }, up, down] = await Promise.all([
        list,
        supabaseAdmin.from("assistant_feedback").select("id", { count: 'exact', head: true }).eq("rating", 1).gte("updated_at", since),
        supabaseAdmin.from("assistant_feedback").select("id", { count: 'exact', head: true }).eq("rating", -1).gte("updated_at", since),
      ]);
      if (error) return internalError(res, "Error in GET /api/super-admin/assistant-feedback:", error);
      if (up.error || down.error) return internalError(res, "Error in GET /api/super-admin/assistant-feedback:", up.error || down.error);
      res.json({
        totals: { up: up.count || 0, down: down.count || 0 },
        items: (data || []).map((r: any) => ({
          id: r.id,
          rating: r.rating === 1 ? 'up' : 'down',
          comment: r.comment,
          question: r.question,
          toolNames: r.tool_names || [],
          page: r.page,
          at: r.updated_at,
          shopName: r.tenants?.name || null,
        })),
      });
    } catch (err: any) {
      internalError(res, "Error in GET /api/super-admin/assistant-feedback:", err);
    }
  });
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
          ? supabaseAdmin.from("tenants").select("assistant_enabled").eq("id", req.user.tenantId).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        req.user?.tenantId
          ? supabaseAdmin.from("assistant_usage_daily").select("message_count").eq("tenant_id", req.user.tenantId).eq("usage_date", usageDate).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        // Only whether a key is saved -- never the key itself.
        supabaseAdmin.from("assistant_provider_credentials").select("provider_key, is_configured, api_key_encrypted"),
      ]);
      if (error) return internalError(res, "Error in GET /api/assistant-settings/status:", error);
      if (tenantErr) return internalError(res, "Error in GET /api/assistant-settings/status:", tenantErr);
      if (credsErr) return internalError(res, "Error in GET /api/assistant-settings/status:", credsErr);
      // The launcher shows only when a question could be answered: switched on
      // for the platform and this shop, and a provider the chat route would
      // use has a saved key. Without one every question got the 503
      // "not configured" reply (production, 2026-11-20).
      const isEnabled = Boolean(data?.is_enabled) && tenant?.assistant_enabled !== false && hasReadyProvider(data || {}, creds);
      // No limit configured (0) means unlimited: the counts are left out.
      const dailyLimit = Number(data?.daily_message_limit) || 0;
      if (usageErr) logger.error({ err: usageErr }, "assistant usage read failed");
      if (dailyLimit <= 0 || usageErr) return res.json({ isEnabled });
      const usedToday = Math.max(0, Number(usage?.message_count) || 0);
      res.json({ isEnabled, dailyLimit, usedToday, remaining: Math.max(0, dailyLimit - usedToday) });
    } catch (err: any) {
      internalError(res, "Error in GET /api/assistant-settings/status:", err);
    }
  });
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
        await generateText({ model, prompt: 'قل "تم الاتصال بنجاح" فقط.', maxOutputTokens: 20 });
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
}

export function registerAssistantChatRoutes(app: express.Express) {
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
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      let wroteAny = false;
      try {
        for await (const chunk of result.textStream) {
          wroteAny = true;
          res.write(chunk);
        }
        res.end();
      } catch (streamErr: any) {
        logger.error({ err: streamErr }, 'Assistant test stream error');
        if (wroteAny) {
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
  app.post("/api/chat", authenticate, async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data: settings, error: settingsErr } = await supabaseAdmin
        .from("assistant_settings")
        .select("*")
        .eq("id", "global")
        .maybeSingle();

      if (settingsErr || !settings) {
        return res.status(500).json({ error: "Assistant settings unavailable" });
      }
      if (!settings.is_enabled) {
        return res.status(403).json({ error: 'assistant_disabled', message: 'مساعد سين الذكي معطّل حالياً.' });
      }

      // تعطيل خاص بهذا المشترك (منفصل عن المفتاح العام أعلاه) -- طبقة حماية
      // ثانية على مستوى الخادم، لا تكتفِ بما يعرضه GET status للواجهة فقط.
      const { data: tenantRow, error: tenantErr } = await supabaseAdmin
        .from("tenants")
        .select("assistant_enabled, vertical")
        .eq("id", tenantId)
        .maybeSingle();
      if (tenantErr) return res.status(500).json({ error: "Assistant settings unavailable" });
      if (tenantRow?.assistant_enabled === false) {
        return res.status(403).json({ error: 'assistant_disabled', message: 'مساعد سين الذكي معطّل لحسابكم حالياً.' });
      }

      if (settings.daily_message_limit > 0) {
        const { data: newCount, error: usageErr } = await supabaseAdmin.rpc('increment_assistant_usage', { p_tenant_id: tenantId });
        if (usageErr) {
          logger.error({ err: usageErr }, 'increment_assistant_usage failed');
        } else if (typeof newCount === 'number' && newCount > settings.daily_message_limit) {
          return res.status(429).json({ error: 'daily_limit_reached', message: 'تم الوصول للحد الأقصى من الرسائل اليوم.' });
        }
      }

      const { messages, userName, page, conversationId, replyId } = req.body || {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: "Missing 'messages'" });
      }

      const roleLabels: Record<string, string> = {
        owner: 'صاحب المحل', admin: 'مدير', manager: 'مدير فرع', cashier: 'كاشير',
        tailor: 'خيّاط', super_admin: 'مسؤول المنصة',
      };
      const roleLabel = roleLabels[req.user?.role || ''] || 'مستخدم';
      const toolsAddendum = `

  لديك أدوات وصول لبيانات حقيقية من نظام المتجر (مبيعات، فواتير، مخزون، عملاء، طلبات). استخدمها دائماً عندما يسأل المستخدم عن أرقام أو بيانات فعلية، بدل التخمين أو الإجابة من معرفة عامة. لخّص نتائج الأدوات بلغة عربية واضحة وودية، لا تكتفِ بإرجاع أرقام جافة فقط. أدواتك قراءة فقط تماماً: إذا طلب المستخدم تعديل أو حذف أي بيانات، وجّهه لاستخدام واجهة النظام العادية بدل محاولة تنفيذ ذلك. بعض الأدوات (التقارير المالية التفصيلية) متاحة فقط لأدوار الإدارة — إذا رفضتها الأداة، أخبر المستخدم بذلك بأدب دون محاولة الإلحاح أو الالتفاف على القيد مهما أعاد صياغة الطلب. إن أخطأت أداة أثناء التنفيذ (لا رفض صلاحية، بل خطأ فعلي)، قل للمستخدم صراحة أن البيانات تعذّر جلبها الآن وأن يحاول مرة أخرى — لا تُخمّن الرقم أو تُقدّره بنفسك مهما بدا قريباً من المعقول.`;
      // seen-ai-assistant-redesign-task.md 2-2: today's date in Riyadh and the
      // page the person has open (matched against a fixed list, never copied).
      const { buildMomentContext, buildVerticalContext } = await import('../assistantContext.ts');
      // The shop's activity and its stage names (seen-verticals-readiness-task.md Phase 7.3).
      const shopVertical = (tenantRow as any)?.vertical || 'mens_tailoring';
      const [{ data: verticalRow }, { data: stageRows }] = await Promise.all([
        supabaseAdmin.from('verticals').select('name_ar').eq('key', shopVertical).maybeSingle(),
        supabaseAdmin.from('vertical_workflow_stages').select('stage_key, label_ar, phase, sort').eq('vertical_key', shopVertical).order('sort'),
      ]);
      const verticalContext = buildVerticalContext((verticalRow as any)?.name_ar, (stageRows || []) as any[]);
      const contextualSystemPrompt = `${ASSISTANT_PERSONA_AND_KNOWLEDGE}\n\n${settings.system_prompt}${toolsAddendum}\n\nيتحدث معك الآن: ${userName || ''} (${roleLabel}).\n${buildMomentContext(page)}${verticalContext ? `\n${verticalContext}` : ''}`;

      // ترتيب المرشّحين: المزوّد النشط أولاً، ثم الترتيب الاحتياطي (بدون
      // تكرار المزوّد النشط)، بعد استبعاد أي مزوّد بلا مفتاح محفوظ فعلياً.
      const { PROVIDERS } = await import("../aiProviderRegistry.ts");
      // The same list the status route uses to decide whether to show the launcher.
      const { candidateProviderKeys } = await import("../assistantReadiness.ts");
      const candidateKeys = candidateProviderKeys(settings);

      const { data: credRows } = await supabaseAdmin
        .from("assistant_provider_credentials")
        .select("provider_key, api_key_encrypted, is_configured")
        .in("provider_key", candidateKeys);
      const credByKey = new Map((credRows || []).map((r: any) => [r.provider_key, r]));

      const { decryptApiKey } = await import("../assistantCrypto.ts");
      const candidates: Array<{ providerKey: string; modelName: string; apiKey: string }> = [];
      for (const key of candidateKeys) {
        const cred = credByKey.get(key);
        if (!cred || !cred.is_configured || !cred.api_key_encrypted) continue;
        let decrypted: string;
        try { decrypted = decryptApiKey(cred.api_key_encrypted); } catch { continue; }
        const modelName = key === settings.active_provider
          ? settings.active_model
          : (PROVIDERS[key]?.defaultModels?.[0] || settings.active_model);
        candidates.push({ providerKey: key, modelName, apiKey: decrypted });
      }

      if (candidates.length === 0) {
        return res.status(503).json({ error: 'assistant_not_configured', message: 'لم يتم إعداد مساعد سين الذكي بعد.' });
      }

      const { streamText, stepCountIs } = await import('ai');
      const { buildAssistantTools } = await import('../assistantTools.ts');
      const tools = await buildAssistantTools({
        tenantId,
        userId: req.user?.uid,
        userRole: req.user?.role,
        staffId: req.user?.staffId,
      });
      // seen-ai-assistant-zatca-cr-task.md #3: حد دفاعي على الخادم نفسه، بصرف
      // النظر عمّا يرسله العميل -- SeenAIFab.tsx يقتطع لآخر MAX_HISTORY_MESSAGES
      // (20) قبل الإرسال أصلاً، لكن هذا يبقى السد الفعلي ضد أي عميل آخر (أو
      // نسخة قديمة مخزَّنة محلياً) يرسل سجلاً كاملاً بلا قطع.
      const MAX_HISTORY_MESSAGES = 20;
      const conversationMessages: Array<{ role: 'assistant' | 'user'; content: string }> = messages
        .slice(-MAX_HISTORY_MESSAGES)
        .map((m: any) => ({ role: m.role === 'assistant' ? 'assistant' as const : 'user' as const, content: String(m.content || '') }));

      // seen-ai-assistant-redesign-task.md 2-4: keep the conversation for this
      // person. A failure here never stops the answer -- history is a
      // convenience, the reply is the point.
      const history = await import('../assistantHistory.ts');
      const lastQuestion = [...conversationMessages].reverse().find((m) => m.role === 'user')?.content || '';
      let historyId: string | null = null;
      if (history.isConversationId(conversationId) && lastQuestion && req.user?.uid) {
        try {
          const owned = await history.storeQuestion(supabaseAdmin, assistantHistoryOwner(req), conversationId, lastQuestion);
          if (owned) historyId = conversationId;
          else logger.warn({ tenantId }, '[assistant-history] conversation id belongs to someone else; not stored');
        } catch (historyErr) {
          logger.error({ err: historyErr }, '[assistant-history] storing the question failed');
        }
      }
      // A reply the person stopped is not kept: they never saw the rest of it.
      let clientGone = false;
      res.on('close', () => { if (!res.writableFinished) clientGone = true; });

      const reply = await streamAssistantReply(
        candidates,
        (model, maxOutputTokensOverride) => streamText({
          model,
          system: contextualSystemPrompt,
          messages: conversationMessages,
          temperature: settings.temperature,
          maxOutputTokens: maxOutputTokensOverride ?? settings.max_tokens,
          tools,
          stopWhen: stepCountIs(5),
        }),
        res,
        async (failedProviderKey, reason, nextProviderKey) => {
          try {
            await supabaseAdmin.from('saas_security_logs').insert({
              user_id: req.user?.uid,
              user_email: req.user?.email,
              action: 'assistant_provider_auto_fallback',
              details: nextProviderKey
                ? `[tenant=${tenantId}] فشل المزوّد '${failedProviderKey}' (${reason}) -- تم التبديل تلقائياً إلى '${nextProviderKey}'`
                : `[tenant=${tenantId}] فشل المزوّد '${failedProviderKey}' (${reason}) -- لا يوجد مزوّد احتياطي آخر متاح`,
            });
          } catch (logErr) {
            logger.error({ err: logErr }, '[saas_security_logs] fallback log insert failed');
          }
        },
      );

      if (historyId && reply && !clientGone) {
        try {
          await history.storeReply(supabaseAdmin, historyId, reply, history.isReplyId(replyId) ? replyId : null);
        } catch (historyErr) {
          logger.error({ err: historyErr }, '[assistant-history] storing the reply failed');
        }
      }
    } catch (err: any) {
      logger.error({ err }, "Error in POST /api/chat");
      if (!res.headersSent) {
        res.status(500).json({ error: 'حدث خطأ أثناء التواصل مع المساعد، حاول مرة أخرى.' });
      }
    }
  });
}
