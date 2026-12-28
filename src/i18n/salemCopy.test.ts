import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-assistant-salem-chat-task.md, phase 2: the assistant is «سالم» everywhere, and its
// Arabic words are in the plain Saudi dialect -- none of the formal phrases.

const ai = (lang: 'ar' | 'en' | 'ur') => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).ai;

const texts = (node: unknown): string[] =>
  typeof node === 'string' ? [node] : node && typeof node === 'object' ? Object.values(node).flatMap(texts) : [];

describe('«سالم» in the interface', () => {
  it('the Arabic names and the words the task gives', () => {
    const a = ai('ar');
    expect(a.name).toBe('سالم');
    expect(a.launcher).toBe('اسأل سالم');
    expect(a.short_name).toBe('سالم');
    expect(a.thinking).toBe('يكتب…');
    // seen-salem-employee-task.md, founder question 9: «متصل» under his name, and the conversation's first line
    // (and his profile) says he is an AI from Seen.
    expect(a.status_idle).toBe('متصل');
    expect(a.launcher_label).toBe('اسأل سالم، المساعد الذكي');
    expect(a.profile_open).toBe('معلومات سالم');
    expect(a.profile_subtitle).toBe('مساعد ذكي في سين');
    expect(a.profile_clear).toBe('مسح المحادثة');
    expect(a.error_generic).toBe('صار خطأ، جرّب مرة ثانية.');
    expect(a.request_timeout).toBe('طوّل الرد، جرّب مرة ثانية.');
    expect(a.daily_limit_reached).toBe('خلصت رسائل اليوم، نكمل بكرة.');
    expect(a.limit_strip).toBe('خلصت رسائل اليوم، نكمل بكرة.');
    expect(a.assistant_disabled_message).toBe('سالم موقّف شوي من إدارة سين.');
    expect(a.not_configured_message).toBe('سالم لسا ما جهز، جرّب بعدين.');
    expect(a.guided_tour_question).toBe('أوريك مكانها الحين؟');
    expect(a.guided_tour_yes).toBe('وريني وين');
    expect(a.guided_tour_no).toBe('لا، تمام');
    expect(a.guided_tour_starting).toBe('يلا، تابعني…');
    expect(a.card_no_results).toBe('ما فيه شي.');
    expect(a.card_customer_not_found).toBe('ما لقيت العميل.');
    expect(a.input_placeholder).toBe('اكتب رسالة');
    expect(a.disclaimer).toBe('سالم مساعد ذكي من سين، ومحادثتكم خاصة فيك');
    expect(a.welcome_greeting).toBe('هلا {{name}}، معك سالم. اسألني عن مبيعاتك وطلباتك وعملائك، أو عن أي خطوة في سين.');
  });

  it('no formal Arabic left in ai.*', () => {
    const all = texts(ai('ar'));
    for (const phrase of ['يرجى', 'يسعدني', 'بكل سرور', 'حدث خطأ', 'تم الوصول', 'نأسف', 'تفضل بزيارة']) {
      expect(all.filter((s) => s.includes(phrase)), phrase).toEqual([]);
    }
    expect(all.filter((s) => s.includes('مساعد سين') || s.includes('اسأل سين'))).toEqual([]);
  });

  it('English and Urdu', () => {
    expect(ai('en').name).toBe('Salem');
    expect(ai('en').launcher).toBe('Ask Salem');
    expect(ai('ur').name).toBe('سالم');
  });

  it('outside the chat too: the tour\'s step, the load error, the super admin\'s pages', () => {
    const all = (lang: 'ar' | 'en' | 'ur') => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8'));
    const ar = all('ar');
    expect(ar.tour.steps.ai_assistant.title).toBe('سالم، مساعدك الذكي');
    expect(ar.errors.assistant_unavailable).toBe('ما قدرت أفتح سالم، جرّب مرة ثانية.');
    expect(ar.saas.menu_assistant).toBe('سالم، المساعد الذكي');
    expect(ar.saas.assistant_settings.title).toBe('إعدادات سالم، المساعد الذكي');
    for (const lang of ['ar', 'en', 'ur'] as const) {
      const d = all(lang);
      const named = [d.tour.steps.ai_assistant, d.saas.menu_assistant, d.saas.assistant_settings.title, d.saas.assistant_settings.enable_toggle, d.saas.tenants.assistant_toggle_label].flatMap(texts);
      expect(named.filter((s) => /SeenAI|مساعد سين|Seen Assistant/.test(s)), lang).toEqual([]);
    }
  });
});
