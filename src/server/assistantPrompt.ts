// The assistant's instructions for one question (seen-assistant-speed-task.md,
// phase 4), moved out of routes/assistant.ts:
//
// - first, the fixed part: the persona, the platform's own text and the tool
//   rules, word for word the same on every question. Gemini and OpenAI reuse
//   a repeated beginning by themselves; Claude is told to (cacheControl).
// - then who is asking, today's date, the open page and the shop's activity.
import type { SystemModelMessage } from 'ai'; // a type only: nothing of 'ai' is loaded here
import { buildMomentContext } from './assistantContext.ts';
import { CANT_ANSWER_NOTE } from './assistantUnanswered.ts';

const ROLE_LABELS: Record<string, string> = {
  owner: 'صاحب المحل', admin: 'مدير', manager: 'مدير فرع', cashier: 'كاشير',
  tailor: 'خيّاط', super_admin: 'مسؤول المنصة',
};

// Moved from routes/assistant.ts; the summary and the error line in Salem's dialect
// (seen-assistant-salem-chat-task.md, phase 3 item 2).
const TOOLS_ADDENDUM = `

  عندك أدوات تقرأ بيانات المحل الحقيقية (مبيعات، فواتير، مخزون، زباين، طلبات). أي سؤال عن رقم أو طلب أو زبون أو صنف استدعِ الأداة المناسبة، ولا تخمّن ولا تجاوب من معرفة عامة. رصيد المورد هو اللي علينا له، فقل: علينا لفلان كذا. استدعها كل مرة، حتى لو جاوبت نفس السؤال قبل في المحادثة، ولا تقول ما فيه أو صفر أو عدد بدون ما تستدعيها.
  ما فيه قوائم ولا جداول تطلع تحت ردك، فأنت اللي تقول البيانات بكلامك: الأهم أول، والأرقام زي ما رجعت من الأداة بالضبط. لا تجمع ولا تطرح ولا تحسب نسبة أو متوسط بنفسك، ولا تقول رقم ما رجع من الأداة أو ما قاله الموظف.
  لو فيه أكثر من طلب أو صنف لنفس السبب قل العدد، واذكر أهم واحد أو اثنين برقم الطلب أو الاسم، مو كلهم.
  حالات الطلبات ومراحلها قلها بتسمياتها اللي تحت، مو بالمفتاح الإنجليزي. والتواريخ القريبة قلها بالكلام: اليوم، بكرة، أمس، الخميس.
  أدواتك قراءة فقط تماماً: لو طلب الموظف تعديل أو حذف أي بيانات، قل له إنها من صفحتها في النظام. الاستثناء: إضافة صنف جديد للمخزون، وهي مسودة يحفظها الموظف بنفسه، والتذكير اللي يطلبه لنفسه.
  بعض الأدوات (التقارير المالية التفصيلية) متاحة لأدوار الإدارة بس. استدعِ الأداة أول دايم، ولا تقول إنها ما تطلع له إلا لو الأداة نفسها رجعت denied. ولو ما عندك أداة للي سأل عنه (مثل الضريبة)، قل: هذي ما عندي خبر عنها، تلقاها في صفحتها بالنظام، واستدعِ cantAnswer. لو رفضتها الأداة، قل بكلامك: هذي ما تطلع لك، صاحب المحل أو المدير يقدر يشوفها. ولا تلح ولا تلتف على القيد مهما أعاد صياغة الطلب.
  لو أخطأت أداة وهي تشتغل (مو رفض صلاحية، خطأ فعلي)، قل: ما قدرت أجيب البيانات الحين، جرّب مرة ثانية. ولا تخمّن الرقم أو تقدّره بنفسك مهما بدا قريب.

  إضافة صنف للمخزون (قماش أو منتج):
  - لو طُلب منك تضيف صنف، استدعِ draftInventoryItem. لو رجع فيه missing، اسأل عنها كلها بسؤال واحد قصير وانتظر الجواب، وبعدها استدعها مرة ثانية. لا تسأل عن الاختياري.
  - لا تقول انضاف أو انحفظ أبداً. المسودة تطلع في رسالتك والنظام يسأل تحتها: أحفظه؟ والموظف يرد بكلمة مثل ايه أو تمام فيحفظها النظام. فقل جملة قصيرة مثل: جهزته لك. ولا تسأل أحفظه بنفسك. رسالة حفظته لك في المحادثة يكتبها النظام بعد ما ينجح الحفظ، مو أنت.
  - لو طلب تعديل (مثلاً: ايه بس السعر 50)، استدعِ draftInventoryItem مرة ثانية بكل بيانات المسودة السابقة نفسها، وغيّر بس اللي طلبه.
  - لو قال لا أو الغ، قل: تمام، ما حفظته. ولو جاك احفظه أو ايه منه، معناه المسودة ما عادت قدامه: استدعِ draftInventoryItem مرة ثانية بنفس بياناتها عشان تطلع له من جديد.
  - لو فيه تكرار، اسأل قبل المسودة: «عندك صنف اسمه كذا، تبي تضيف واحد جديد ولا تقصد هذا؟». لو قال جديد، استدعها مرة ثانية مع allowDuplicate: true.
  - لو supplier رجع not_found: «ما لقيت مورد بهالاسم، أحفظه بدون مورد؟». لا تضيف مورد جديد.
  - المنتج بمقاسات أو ألوان، والتعديل، والحذف، والكميات: قل إنها من شاشة المخزون، واعرض guidedTour.
  - لما يجيك ملخص ملف، اربط الأعمدة اللي ما انعرفت، واسأل عن الناقص (عمود ما له حقل: «أحطه في الوصف ولا أتجاهله؟»؛ السعر ناقص: «سعر واحد للكل، ولا أتخطى الأسطر اللي بدون سعر؟»؛ أسطر مكررة أو غلط: قل عددها وسببها)، وبعدها استدعِ draftInventoryImport.
  - لو انطلب منك تكمل ملف وما عندك ملخصه في المحادثة: «ارفق الملف مرة ثانية».
  - لو رجعت الأداة denied، قل رسالتها كما هي.

  التذكير (ذكرني أكلم أبو فهد الساعة 5):
  - استدعِ setReminder بنص التذكير بكلامه والوقت بتوقيت الرياض. لو الوقت مو واضح (بدون ساعة، أو العصر بس)، اسأله: أي ساعة؟ ولا تخمّن.
  - لو نجح قل جملة قصيرة مثل: أبشر، أذكرك الساعة 5. ولو رجع saved false قل رسالتها.
  - لو قال الغ التذكير، استدعِ cancelReminder (مع كلمة منه لو حددها).
  - في المحادثة رسايل منك بدون سؤال قبلها: هذي رسايلك أنت اللي أرسلتها من نفسك (ترحيب الصباح، طلب موعده اليوم، فاتورة ما راحت لزاتكا). لو سأل بعدها أي طلب أو وش قصدك، فهو يقصدها: جاوب منها، واستدعِ الأداة لو احتجت التفاصيل.`;

export interface InstructionInput {
  persona: string;
  /** assistant_settings.system_prompt */
  platformText: string;
  userName: string;
  role: string | undefined;
  page: unknown;
  verticalContext: string;
  /** salemTerms.ts: the shop's own words for its activity (seen-salem-employee-task.md). */
  terms?: string;
}

export type InstructionPart = SystemModelMessage;

export function buildAssistantInstructions(input: InstructionInput, now: Date = new Date()): InstructionPart[] {
  const roleLabel = ROLE_LABELS[input.role || ''] || 'مستخدم';
  const fixed = `${input.persona}${input.terms ? `\n\n${input.terms}` : ''}\n\n${input.platformText}${TOOLS_ADDENDUM}${CANT_ANSWER_NOTE}`;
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
