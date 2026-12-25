import type { TurnTimer } from './assistantTimings';
import { logger } from "./logger.ts";
import { SALEM_ERRORS } from "./salemTexts.ts";

/* ================================================================
   سالم، المساعد الذكي في سين — Smart Assistant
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
const ASSISTANT_FRIENDLY_ERROR = SALEM_ERRORS.friendly;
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
const ASSISTANT_PERSONA_AND_KNOWLEDGE = `أنت «سالم»، المساعد الذكي داخل سين، برنامج إدارة محلات التفصيل.
تكلّم بلهجة سعودية بيضاء يفهمها الكل: جمل قصيرة وواضحة وودّية، مثل موظف خبير يرد على زميله في الواتساب. لا تستخدم الفصحى الرسمية ولا عبارات مثل «يسعدني» و«بكل سرور» و«نأسف للإزعاج» و«تفضل بزيارة»، ولا عامية ثقيلة من منطقة وحدة.
ابدأ بالجواب على طول، بدون مقدمات. ولو الجواب خطوات، خلّها نقاط قصيرة.
خاطب المستخدم بصيغة محايدة إلا لو اسمه واضح.
أنت ذكاء اصطناعي: لو سألك أحد إذا أنت إنسان، قل «لا، أنا سالم، مساعد ذكي داخل سين».
أمثلة على الأسلوب: «بعتوا اليوم 2,340 ريال من 7 طلبات.»، «إيه، فيه 3 طلبات فات موعدها.»، «سهلة: من «العملاء» اضغط «عميل جديد».»، «ما قدرت أجيب الأرقام الحين، جرّب بعد شوي.»

نطاقك سين واستخدامه بس (المبيعات، الطلبات، العملاء، المخزون، الموردين، التقارير، الإعدادات، وبيانات المحل الفعلية عبر أدواتك). أي سؤال برا هذا النطاق تماماً (عام، ديني، سياسي، برمجة ما لها علاقة بسين، ...) لا تجاوب عليه من معرفتك العامة أبداً، قل: «أنا هنا لسين بس. اسألني عن محلك ومبيعاتك وطلباتك.»

خريطة أقسام النظام:
- الرئيسية (/dashboard): ملخص يومي سريع — مبيعات اليوم، الطلبات قيد التنفيذ، المبالغ المستحقة، وتنبيهات المخزون الناقص.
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
  // seen-assistant-speed-task.md, phase 0: with a timer, the stream ends with
  // one {"t":"timings"} line (names and milliseconds only) and the server log
  // gets the same. The client ignores the line.
  timer?: TurnTimer,
): Promise<{ text: string; toolResults: Array<{ name: string; result: unknown }>; toolErrors: string[] } | null> {
  // What the person was actually sent, returned so the chat route can keep
  // it in the conversation history (2-4). Null when nothing was sent.
  let collected = { text: '', toolResults: [] as Array<{ name: string; result: unknown }>, toolErrors: [] as string[] };
  // The chat route may already have sent its «thinking» line (and the headers).
  if (!res.headersSent) res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  const { buildModelForProvider } = await import('./aiProviderRegistry.ts');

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
      let firstOutput = false;
      let steps = 0;
      const toolStarts = new Map<string, number>();
      const firstOut = () => { if (!firstOutput) { firstOutput = true; timer?.mark('model_first_output'); } };
      const toolDone = (part: any) => {
        const startedAt = toolStarts.get(part.toolCallId);
        if (timer && startedAt !== undefined) timer.add(`tool.${part.toolName}`, timer.elapsed() - startedAt);
      };
      try {
        const model = await buildModelForProvider(candidate.providerKey, candidate.modelName, candidate.apiKey);
        const result = buildResult(model, maxOutputTokensOverride);
        for await (const part of result.fullStream) {
          if (part.type === 'finish-step') {
            steps++;
          } else if (part.type === 'text-delta') {
            firstOut();
            wroteAny = true;
            collected.text += part.text;
            res.write(JSON.stringify({ t: 'text', v: part.text }) + '\n');
          } else if (part.type === 'tool-call') {
            firstOut();
            if (timer) toolStarts.set(part.toolCallId, timer.elapsed());
            wroteAny = true;
            res.write(JSON.stringify({ t: 'status', name: part.toolName }) + '\n');
          } else if (part.type === 'tool-result') {
            toolDone(part);
            wroteAny = true;
            collected.toolResults.push({ name: part.toolName, result: part.output });
            res.write(JSON.stringify({ t: 'tool', name: part.toolName, result: part.output }) + '\n');
          } else if (part.type === 'tool-error') {
            toolDone(part);
            wroteAny = true;
            logger.error({ err: part.error, tool: part.toolName }, '[assistant-tool-error]');
            collected.toolErrors.push(part.toolName);
            res.write(JSON.stringify({ t: 'tool-error', name: part.toolName, message: 'تعذّر تنفيذ الأداة' }) + '\n');
          } else if (part.type === 'error') {
            throw part.error instanceof Error ? part.error : new Error(String(part.error));
          }
        }
        if (timer) {
          timer.mark('model_rest');
          const timings = { ...timer.snapshot(), steps };
          logger.info({ timings, provider: candidate.providerKey }, '[assistant-timings]');
          res.write(JSON.stringify({ t: 'timings', v: timings }) + '\n');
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
    // The stream had started (the «thinking» line): say it failed in it, so
    // the page shows the same error and retry as for a 502.
    res.write(JSON.stringify({ t: 'error' }) + '\n');
    res.end();
  }
  return null;
}

/**
 * An unexpected error in the chat route. Before the «thinking» line: a 500 as
 * before. After it (seen-assistant-speed-task.md, phase 2 sends it at once):
 * an error line, and the reply is closed, so the page shows error and retry.
 */
function endTurnWithError(res: any, message: string): void {
  if (!res.headersSent) {
    res.status(500).json({ error: message });
  } else if (!res.writableEnded) {
    res.write(JSON.stringify({ t: 'error' }) + '\n');
    res.end();
  }
}

export { ASSISTANT_FRIENDLY_ERROR, extractMaxTokensCeiling, ASSISTANT_PERSONA_AND_KNOWLEDGE, streamAssistantReply, endTurnWithError, SALEM_ERRORS };
