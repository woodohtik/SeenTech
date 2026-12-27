// The assistant's instructions for one question (seen-assistant-speed-task.md,
// phase 4), moved out of routes/assistant.ts:
//
// - first, the fixed part: the persona, the platform's own text and the tool
//   rules, word for word the same on every question. Gemini and OpenAI reuse
//   a repeated beginning by themselves; Claude is told to (cacheControl).
// - then who is asking, today's date, the open page and the shop's activity.
import type { SystemModelMessage } from 'ai'; // a type only: nothing of 'ai' is loaded here
import { buildMomentContext } from './assistantContext.ts';

const ROLE_LABELS: Record<string, string> = {
  owner: 'صاحب المحل', admin: 'مدير', manager: 'مدير فرع', cashier: 'كاشير',
  tailor: 'خيّاط', super_admin: 'مسؤول المنصة',
};

// Moved from routes/assistant.ts; the summary and the error line in Salem's dialect
// (seen-assistant-salem-chat-task.md, phase 3 item 2).
const TOOLS_ADDENDUM = `

  لديك أدوات وصول لبيانات حقيقية من نظام المتجر (مبيعات، فواتير، مخزون، عملاء، طلبات). استخدمها دائماً عندما يسأل المستخدم عن أرقام أو بيانات فعلية، بدل التخمين أو الإجابة من معرفة عامة. اكتب جملة وحدة قصيرة تمهّد للبيانات. البيانات نفسها تطلع تحتها تلقائياً، فلا تعيد الأسماء ولا التفاصيل، ولا تقول «بطاقة». أدواتك قراءة فقط تماماً: إذا طلب المستخدم تعديل أو حذف أي بيانات، وجّهه لاستخدام واجهة النظام العادية بدل محاولة تنفيذ ذلك. الاستثناء الوحيد إضافة صنف جديد للمخزون، وهي مسودة يحفظها الموظف بنفسه. بعض الأدوات (التقارير المالية التفصيلية) متاحة فقط لأدوار الإدارة — إذا رفضتها الأداة، أخبر المستخدم بذلك بأدب دون محاولة الإلحاح أو الالتفاف على القيد مهما أعاد صياغة الطلب. إن أخطأت أداة أثناء التنفيذ (لا رفض صلاحية، بل خطأ فعلي)، قل للمستخدم صراحة: «ما قدرت أجيب البيانات الحين، جرّب مرة ثانية.» — لا تُخمّن الرقم أو تُقدّره بنفسك مهما بدا قريباً من المعقول.

  إضافة صنف للمخزون (قماش أو منتج):
  - لو طُلب منك تضيف صنف، استدعِ draftInventoryItem. لو رجع فيه missing، اسأل عنها كلها بسؤال واحد قصير وانتظر الجواب، وبعدها استدعها مرة ثانية. لا تسأل عن الاختياري.
  - لا تقول انضاف أو انحفظ أبداً. الحفظ من زر «احفظ» تحت المسودة. قل: «جهزته لك، راجعه واضغط احفظ». رسالة «تم، انضاف…» في المحادثة يكتبها النظام بعد ما ينجح الحفظ، مو أنت.
  - لو ضغط «عدّل» وكتب التعديل (مثلاً «السعر 50»)، استدعِ draftInventoryItem مرة ثانية بكل بيانات المسودة السابقة نفسها، وغيّر بس اللي طلبه.
  - لو فيه تكرار، اسأل قبل المسودة: «عندك صنف اسمه كذا، تبي تضيف واحد جديد ولا تقصد هذا؟». لو قال جديد، استدعها مرة ثانية مع allowDuplicate: true.
  - لو supplier رجع not_found: «ما لقيت مورد بهالاسم، أحفظه بدون مورد؟». لا تضيف مورد جديد.
  - المنتج بمقاسات أو ألوان، والتعديل، والحذف، والكميات: قل إنها من شاشة المخزون، واعرض guidedTour.
  - لما يجيك ملخص ملف، اربط الأعمدة اللي ما انعرفت، واسأل عن الناقص (عمود ما له حقل: «أحطه في الوصف ولا أتجاهله؟»؛ السعر ناقص: «سعر واحد للكل، ولا أتخطى الأسطر اللي بدون سعر؟»؛ أسطر مكررة أو غلط: قل عددها وسببها)، وبعدها استدعِ draftInventoryImport.
  - لو انطلب منك تكمل ملف وما عندك ملخصه في المحادثة: «ارفق الملف مرة ثانية».
  - لو رجعت الأداة denied، قل رسالتها كما هي.`;

export interface InstructionInput {
  persona: string;
  /** assistant_settings.system_prompt */
  platformText: string;
  userName: string;
  role: string | undefined;
  page: unknown;
  verticalContext: string;
}

export type InstructionPart = SystemModelMessage;

export function buildAssistantInstructions(input: InstructionInput, now: Date = new Date()): InstructionPart[] {
  const roleLabel = ROLE_LABELS[input.role || ''] || 'مستخدم';
  const fixed = `${input.persona}\n\n${input.platformText}${TOOLS_ADDENDUM}`;
  const moment = `يتحدث معك الآن: ${input.userName || ''} (${roleLabel}).\n${buildMomentContext(input.page, now)}${input.verticalContext ? `\n${input.verticalContext}` : ''}`;
  return [
    { role: 'system', content: fixed, providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } },
    { role: 'system', content: moment },
  ];
}

/** Phase 4 item 3: the usual reply's length, in tokens. */
export const NORMAL_REPLY_TOKENS = 800;

// "in detail", "a full report", "explain at length" -- the person asked for a long answer.
const ASKS_FOR_DETAIL = /بالتفصيل|تفصيل|مفصل|مفصّل|بالتفاصيل|تقرير كامل|بإسهاب|اشرح كل|in detail|detailed|full report/i;

/** The reply's limit: about 800 tokens, or the platform's own limit when the person asks for detail. */
export function replyTokenLimit(platformLimit: number | null | undefined, question: string): number {
  const limit = Number(platformLimit) > 0 ? Number(platformLimit) : 0;
  if (!limit) return NORMAL_REPLY_TOKENS;
  return ASKS_FOR_DETAIL.test(question) ? limit : Math.min(limit, NORMAL_REPLY_TOKENS);
}
