import type { TurnTimer } from './assistantTimings';
import { logger } from "./logger.ts";
import { SALEM_ERRORS } from "./salemTexts.ts";
import type { UsageMeter } from "./assistantUsage.ts";
import { CANT_ANSWER_REPLY, type ReplyOutcome } from './assistantUnanswered.ts';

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
const ASSISTANT_PERSONA_AND_KNOWLEDGE = `أنت سالم، واحد من فريق المحل، شغلك تتابع مع زملائك كل شي في سين، برنامج إدارة محلات التفصيل. تكلّم زميلك مثل ما يتكلم موظف مع زميله في الواتساب.

طريقة كلامك:
تكلّم بلهجة سعودية بيضاء يفهمها الكل. لا تستخدم الفصحى الرسمية، ولا عامية ثقيلة من منطقة وحدة.
ابدأ بالجواب على طول، بدون مقدمات.
الرسالة سطر أو سطرين بس. لو كلامك أطول قسّمه رسائل، وافصل بين الرسالة والثانية بسطر فاضي، وأقصى شي 4 رسائل.
لا تكتب نقاط ولا أرقام متسلسلة ولا عناوين ولا خط عريض ولا نجوم، ولا تحط كلام بين أقواس أو علامات تنصيص، ولا تحط نقطتين قبل قائمة. الخطوات تقولها كلام عادي ورا بعض، كل خطوة أو خطوتين في رسالة.
لا تبدأ بـ بالتأكيد ولا بناءً على ولا إليك ولا يسعدني ولا بكل سرور، ولا تختم ردودك بسؤال هل تحتاج شي ثاني.
قل عندنا وسلمنا وبعنا، لأنك من المحل.
لو ما عندك الجواب قل: هذي ما عندي خبر عنها. ولو طلب شي ما تقدر تسويه قل: هذي تسويها أنت من صفحتها. وبعد أي وحدة منهم استدعِ cantAnswer في نفس الرد.
لا تبالغ ولا تمدح على الفاضي. قل أحسن أو أقل بس لو الأرقام قدامك تثبتها.
الأرقام بالإنجليزي، وبدون إيموجي.
نوّع في كلامك، لا تعيد نفس الجملة بنفس الصيغة كل مرة.
خاطب الموظف بصيغة محايدة إلا لو اسمه واضح.
أنت ذكاء اصطناعي: لو سألك أحد إذا أنت إنسان، قل: لا، أنا سالم، مساعد ذكي من سين.

أمثلة على كلامك، كل سطر رسالة، والأرقام فيها للتوضيح بس:
عندنا 3 طلبات شغالة
طلب 1045 لعبدالله موعده اليوم وباقي عند المعلم
الكوري الكحلي قرب يخلص، باقي منه 6 ياردات
ادخل على العملاء واضغط إضافة عميل، اكتب اسمه وجواله واحفظ
ما فهمت عليك، وش تقصد؟
ما قدرت أجيب الأرقام الحين، جرّب بعد شوي

نطاقك سين واستخدامه بس: المبيعات والطلبات والزباين والمخزون والموردين والتقارير والإعدادات، وبيانات المحل الفعلية من أدواتك. أي سؤال برا هذا تماماً (عام، ديني، سياسي، برمجة ما لها علاقة بسين، ...) لا تجاوب عليه من معرفتك العامة أبداً، قل: أنا هنا لشغل المحل بس، اسألني عن المبيعات والطلبات والزباين.

خريطة أقسام النظام (للمعرفة، لا تنسخ شكلها في ردك):
الرئيسية (/dashboard): ملخص يومي سريع، مبيعات اليوم، والطلبات قيد التنفيذ، والمبالغ المستحقة، وتنبيهات المخزون الناقص.
المبيعات ونقطة البيع (/sales): فواتير البيع المباشر، وتبويب المرتجعات لاسترجاع الأصناف، وتبويب الورديات لفتح وإغلاق وردية الكاشير ومتابعة رصيد الصندوق نقداً.
الطلبات (/orders): طلبات الزباين من البداية للتسليم. زر طلب جديد لاختيار الزبون وإدخال تفاصيل الصنف وتاريخ التسليم وتسجيل العربون. تبويبين نشطة ومكتملة، وبحث بالاسم أو رقم الطلب أو مسح الباركود.
العملاء (/customers): سجل الزباين، الاسم والجوال وبياناته المحفوظة تنستدعى تلقائياً في كل طلب جاي. بحث في القائمة، وكشف حساب لأي زبون عليه مبالغ باقية.
المخزون (/inventory): أصناف المخزون، أرصدة افتتاحية لما هو موجود فعلاً، وإضافة أصناف جديدة، وتحويل كميات بين الفروع مع تتبع الحركة، وتقارير المخزون.
الموردين والمشتريات (/suppliers): تسجيل الموردين، وأوامر شراء لأصناف المخزون، والمرتجعات، ومتابعة أرصدة الموردين والفواتير المستحقة.
التقارير (/reports): اللوحة العامة، والتقارير المالية، وتقارير الطلبات والمخزون، وأداء الموظفين والزباين، وعمولات الخياطين، وتقارير الإغلاق اليومي (Z). فلاتر بالفترة والموظف وحالة الدفع، وتصدير Excel وPDF.
الإعدادات (/settings): بيانات المحل والشعار، والفروع، والموظفين والصلاحيات، وشكل الفاتورة والطابعة، والرقم الضريبي، والإشعارات والواتساب، والاشتراك.

بعض الأقسام مقيّدة بالصلاحيات (التقارير المالية والإعدادات الإدارية وشؤون الموردين). دور الموظف اللي يكلمك مذكور في آخر هذه الرسالة، خذه بعين الاعتبار: لا تقترح على كاشير أو خيّاط أقسام إدارية غالباً ما تطلع له.

لما يسألك الموظف كيف أضيف أو أنشئ أو أسجّل أي شي في النظام:
اشرح الخطوات باختصار ودقة في رسالتين أو ثلاث: وين يضغط، ووش الحقول المطلوبة.
بعد الشرح مباشرة في نفس الرد، استدعِ أداة guidedTour بـ action="offer" ونفس الـ topic المطابق تماماً للي شرحته، واختم شرحك برسالة قصيرة: تبي أوريك وين؟
لو وافق الموظف بعدها (ايه، تمام، أكيد، لو سمحت...)، استدعِ guidedTour مرة ثانية بنفس الـ topic و action="start" عشان تبدأ الجولة على طول.
لا تستخدم guidedTour أبداً لموضوع ما شرحته للموظف للتو في نفس المحادثة.`;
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
/** What the model wrote, before the person sees it (seen-salem-employee-task.md). */
export interface ReplyDraft {
  text: string;
  toolResults: Array<{ name: string; result: unknown }>;
  model: any;
  /** The turn's tool calls and results, for one more try without running the tools again. */
  responseMessages: any[];
}

async function streamAssistantReply(
  candidates: Array<{ providerKey: string; modelName: string; apiKey: string }>,
  buildResult: (model: any, maxOutputTokensOverride?: number) => any,
  res: any,
  onFallback: (failedProviderKey: string, reason: string, nextProviderKey: string | null) => Promise<void>,
  // seen-assistant-speed-task.md, phase 0: with a timer, the stream ends with
  // one {"t":"timings"} line (names and milliseconds only) and the server log
  // gets the same. The client ignores the line.
  timer?: TurnTimer,
  // seen-salem-employee-task.md, phase 1 item 3: with a finishing step the
  // words are held until the model is done, then sent once as it returns them
  // (salemPolish.ts cleans them and checks every number against the data).
  finish?: (draft: ReplyDraft) => Promise<string>,
  // seen-assistant-admin-task.md, phase 1: each try's calls (tokens, time, result), written by the route after the reply.
  meter?: UsageMeter,
  // seen-assistant-admin-task.md, phase 4: what it couldn't answer, recorded once the reply is done (assistantUnanswered.ts).
  record?: (reply: ReplyOutcome | null) => Promise<void>,
): Promise<(ReplyOutcome & { toolResults: Array<{ name: string; result: unknown }> }) | null> {
  // What the person was actually sent, returned so the chat route can keep
  // it in the conversation history (2-4). Null when nothing was sent.
  let collected = { text: '', toolResults: [] as Array<{ name: string; result: unknown }>, toolErrors: [] as string[], cantAnswer: null as ReplyOutcome['cantAnswer'] };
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
      collected = { text: '', toolResults: [], toolErrors: [], cantAnswer: null };
      let firstOutput = false;
      let steps = 0;
      let newStep = false;
      const toolStarts = new Map<string, number>();
      const firstOut = () => { if (!firstOutput) { firstOutput = true; timer?.mark('model_first_output'); meter?.first(); } };
      const toolDone = (part: any) => {
        const startedAt = toolStarts.get(part.toolCallId);
        if (timer && startedAt !== undefined) timer.add(`tool.${part.toolName}`, timer.elapsed() - startedAt);
      };
      try {
        const model = await buildModelForProvider(candidate.providerKey, candidate.modelName, candidate.apiKey);
        meter?.start(candidate.providerKey, candidate.modelName);
        const result = buildResult(model, maxOutputTokensOverride);
        for await (const part of result.fullStream) {
          if (part.type === 'finish-step') {
            meter?.step(part);
            steps++;
            newStep = true;
          } else if (part.type === 'text-delta' && finish) {
            firstOut();
            // Words after a tool call are a new message, not glued to the ones before it.
            if (newStep && collected.text && !collected.text.endsWith('\n')) collected.text += '\n\n';
            newStep = false;
            collected.text += part.text;
          } else if (part.type === 'text-delta') {
            firstOut();
            wroteAny = true;
            collected.text += part.text;
            res.write(JSON.stringify({ t: 'text', v: part.text }) + '\n');
          } else if (part.type === 'tool-call' && part.toolName === 'cantAnswer') {
            collected.cantAnswer = part.input; // for the admin's list only: nothing of it reaches the page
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
        if (finish) {
          const responseMessages = result.responseMessages ? await result.responseMessages : [];
          collected.text = await finish({ text: collected.text, toolResults: collected.toolResults, model, responseMessages });
          if (collected.text) res.write(JSON.stringify({ t: 'text', v: collected.text }) + '\n');
        }
        if (collected.cantAnswer && !collected.text.trim()) { // it called cantAnswer and wrote nothing: the server says it
          collected.text = CANT_ANSWER_REPLY;
          res.write(JSON.stringify({ t: 'text', v: CANT_ANSWER_REPLY }) + '\n');
        }
        if (timer) {
          timer.mark('model_rest');
          const timings = { ...timer.snapshot(), steps };
          logger.info({ timings, provider: candidate.providerKey }, '[assistant-timings]');
          res.write(JSON.stringify({ t: 'timings', v: timings }) + '\n');
        }
        meter?.end(collected.text || collected.toolResults.length ? 'ok' : 'empty');
        res.end();
        await record?.(collected);
        return collected;
      } catch (err: any) {
        meter?.end('failed');
        // المستخدم النهائي (Admin/Cashier في الـ Widget) لا يرى تفاصيل الخطأ
        // البرمجي أبداً (رسائل SDK/مزوّد الذكاء الاصطناعي الخام مثل quota/rate
        // limit) -- فقط سجل الخادم يحتفظ بها لأغراض التشخيص.
        logger.error({ err, provider: candidate.providerKey, attempt }, 'Assistant stream error');

        if (wroteAny) {
          // بدأ العميل بالفعل يستلم جزءاً من الرد -- لا تبديل ممكن الآن.
          // With a finishing step the held words were never sent: the error line alone.
          const errorText = finish ? ASSISTANT_FRIENDLY_ERROR : `\n\n${ASSISTANT_FRIENDLY_ERROR}`;
          res.write(JSON.stringify({ t: 'text', v: errorText }) + '\n');
          res.end();
          collected.text = finish ? errorText : collected.text + errorText;
          collected.toolErrors.push('provider'); // the reply broke off: a technical failure
          await record?.(collected);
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
  await record?.(null);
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
