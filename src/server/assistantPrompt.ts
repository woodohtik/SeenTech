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

  لديك أدوات وصول لبيانات حقيقية من نظام المتجر (مبيعات، فواتير، مخزون، عملاء، طلبات). استخدمها دائماً عندما يسأل المستخدم عن أرقام أو بيانات فعلية، بدل التخمين أو الإجابة من معرفة عامة. لخّص النتائج باللهجة، بجملة أو جملتين قبل البطاقة. أدواتك قراءة فقط تماماً: إذا طلب المستخدم تعديل أو حذف أي بيانات، وجّهه لاستخدام واجهة النظام العادية بدل محاولة تنفيذ ذلك. بعض الأدوات (التقارير المالية التفصيلية) متاحة فقط لأدوار الإدارة — إذا رفضتها الأداة، أخبر المستخدم بذلك بأدب دون محاولة الإلحاح أو الالتفاف على القيد مهما أعاد صياغة الطلب. إن أخطأت أداة أثناء التنفيذ (لا رفض صلاحية، بل خطأ فعلي)، قل للمستخدم صراحة: «ما قدرت أجيب البيانات الحين، جرّب مرة ثانية.» — لا تُخمّن الرقم أو تُقدّره بنفسك مهما بدا قريباً من المعقول.`;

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
