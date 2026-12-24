import { describe, expect, it } from 'vitest';
import { ASSISTANT_PERSONA_AND_KNOWLEDGE, ASSISTANT_FRIENDLY_ERROR } from './assistantReply';
import { buildAssistantInstructions } from './assistantPrompt';
import { SALEM_ERRORS } from './salemTexts';

// seen-assistant-salem-chat-task.md, phase 3: the assistant is «سالم», speaks plain Saudi
// dialect (no formal Arabic), says it is an AI when asked, and its tools, limits and
// permissions stay as they were.

const FORMAL = ['يسعدني', 'بكل سرور', 'تفضل بزيارة', 'نأسف للإزعاج', 'يرجى', 'حدث خطأ', 'تم الوصول'];

describe('سالم: the persona', () => {
  it('is «سالم», in the dialect, an AI when asked -- not «مساعد سين الذكي» nor «المساعد الرسمي»', () => {
    const p = ASSISTANT_PERSONA_AND_KNOWLEDGE;
    expect(p.startsWith('أنت «سالم»، المساعد الذكي داخل سين، برنامج إدارة محلات التفصيل.')).toBe(true);
    expect(p).toContain('تكلّم بلهجة سعودية بيضاء يفهمها الكل');
    expect(p).toContain('لا تستخدم الفصحى الرسمية');
    expect(p).toContain('ابدأ بالجواب على طول، بدون مقدمات.');
    expect(p).toContain('خاطب المستخدم بصيغة محايدة إلا لو اسمه واضح.');
    expect(p).toContain('قل «لا، أنا سالم، مساعد ذكي داخل سين»');
    expect(p).toContain('أنا هنا لسين بس. اسألني عن محلك ومبيعاتك وطلباتك.');
    expect(p).not.toContain('مساعد سين الذكي');
    expect(p).not.toContain('المساعد الرسمي');
  });

  it('keeps the map of the sections and the guided tour\'s rules', () => {
    const p = ASSISTANT_PERSONA_AND_KNOWLEDGE;
    for (const route of ['/dashboard', '/sales', '/orders', '/customers', '/inventory', '/suppliers', '/reports', '/settings']) {
      expect(p).toContain(`(${route})`);
    }
    expect(p).toContain('guidedTour');
    expect(p).toContain('action="offer"');
    expect(p).toContain('action="start"');
  });

  it('the tool rules: the same rules, one short sentence before the data, and the error line', () => {
    const [fixed] = buildAssistantInstructions({ persona: 'P', platformText: 'X', userName: '', role: 'owner', page: 'home', verticalContext: '' });
    // seen-salem-chat-round2-task.md, item 5: one short sentence; the data shows under it by itself.
    expect(fixed.content).toContain('اكتب جملة وحدة قصيرة تمهّد للبيانات.');
    expect(fixed.content).toContain('ما قدرت أجيب البيانات الحين، جرّب مرة ثانية.');
    expect(fixed.content).toContain('أدواتك قراءة فقط');
    expect(fixed.content).toContain('لأدوار الإدارة');
  });
});

describe('سالم: what the server says when it cannot answer', () => {
  it('in the dialect, with none of the formal phrases', () => {
    expect(ASSISTANT_FRIENDLY_ERROR).toBe('صار خطأ، جرّب مرة ثانية.');
    expect(SALEM_ERRORS.dailyLimit).toBe('خلصت رسائل اليوم، نكمل بكرة.');
    expect(SALEM_ERRORS.disabled).toBe('سالم موقّف شوي من إدارة سين.');
    expect(SALEM_ERRORS.notConfigured).toBe('سالم لسا ما جهز، جرّب بعدين.');
    for (const text of Object.values(SALEM_ERRORS)) {
      for (const phrase of FORMAL) expect(text, `«${text}»`).not.toContain(phrase);
    }
  });
});
