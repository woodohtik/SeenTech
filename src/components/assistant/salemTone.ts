/**
 * Salem's tone for the platform's own text (assistant_settings.system_prompt), edited by the
 * super admin (seen-assistant-salem-chat-task.md, items 16 and 21).
 */

/** The new default, word for word the same as the migration 20270311000000_salem_platform_text.sql. */
export const PLATFORM_TEXT_DEFAULT =
  'سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.';

/**
 * Formal phrases (item 16's list, the words the interface dropped, and the old default's own
 * voice): a text with one of them was written in formal Arabic, while Salem answers in the dialect.
 */
const FORMAL_PHRASES = [
  'يسعدني', 'بكل سرور', 'تفضل بزيارة', 'نأسف', 'يرجى', 'حدث خطأ', 'تم الوصول',
  'مساعد سين الذكي', 'بأسلوب ودود ومهني',
];

export function soundsFormal(text: string): boolean {
  return FORMAL_PHRASES.some((phrase) => text.includes(phrase));
}
