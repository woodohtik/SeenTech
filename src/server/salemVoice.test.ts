import { describe, expect, it } from 'vitest';
import { ASSISTANT_PERSONA_AND_KNOWLEDGE, ASSISTANT_FRIENDLY_ERROR } from './assistantReply';
import { buildAssistantInstructions } from './assistantPrompt';
import { SALEM_ERRORS } from './salemTexts';

// seen-assistant-salem-chat-task.md, phase 3: the assistant is «سالم», speaks plain Saudi
// dialect (no formal Arabic), says it is an AI when asked, and its tools, limits and
// permissions stay as they were.

const FORMAL = ['يسعدني', 'بكل سرور', 'تفضل بزيارة', 'نأسف للإزعاج', 'يرجى', 'حدث خطأ', 'تم الوصول'];

describe('سالم: the persona', () => {
  // seen-salem-employee-task.md, phase 1: one of the shop's team, short chat messages, no marks.
  it('is سالم, one of the shop\'s team, in the dialect, an AI when asked', () => {
    const p = ASSISTANT_PERSONA_AND_KNOWLEDGE;
    expect(p.startsWith('أنت سالم، واحد من فريق المحل')).toBe(true);
    expect(p).toContain('تكلّم بلهجة سعودية بيضاء يفهمها الكل');
    expect(p).toContain('لا تستخدم الفصحى الرسمية');
    expect(p).toContain('ابدأ بالجواب على طول، بدون مقدمات.');
    expect(p).toContain('خاطب الموظف بصيغة محايدة إلا لو اسمه واضح.');
    expect(p).toContain('قل: لا، أنا سالم، مساعد ذكي من سين.');
    expect(p).toContain('أنا هنا لشغل المحل بس');
    expect(p).not.toContain('مساعد سين الذكي');
    expect(p).not.toContain('المساعد الرسمي');
  });

  it('the language rules of the task: short messages split by an empty line, no lists or marks, «عندنا»', () => {
    const p = ASSISTANT_PERSONA_AND_KNOWLEDGE;
    expect(p).toContain('الرسالة سطر أو سطرين بس');
    expect(p).toContain('افصل بين الرسالة والثانية بسطر فاضي، وأقصى شي 4 رسائل');
    expect(p).toContain('لا تكتب نقاط ولا أرقام متسلسلة ولا عناوين ولا خط عريض ولا نجوم');
    expect(p).toContain('لا تبدأ بـ بالتأكيد ولا بناءً على ولا إليك ولا يسعدني');
    expect(p).toContain('قل عندنا وسلمنا وبعنا');
    expect(p).toContain('هذي ما عندي خبر عنها');
    expect(p).toContain('هذي تسويها أنت من صفحتها');
    expect(p).toContain('الأرقام بالإنجليزي، وبدون إيموجي');
    expect(p).toContain('تبي أوريك وين؟');
    expect(p).not.toContain('خلّها نقاط');
    // The model copies what it sees: no quote marks and no list dashes in the persona.
    expect(p).not.toMatch(/[«»]/);
    expect(p).not.toMatch(/^- /m);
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

  it('the tool rules: Salem says the data himself, from the tools only, and the error line', () => {
    const [fixed] = buildAssistantInstructions({ persona: 'P', platformText: 'X', userName: '', role: 'owner', page: 'home', verticalContext: '' });
    expect(fixed.content).toContain('فأنت اللي تقول البيانات بكلامك');
    expect(fixed.content).toContain('لا تجمع ولا تطرح ولا تحسب نسبة أو متوسط بنفسك');
    expect(fixed.content).toContain('ما قدرت أجيب البيانات الحين، جرّب مرة ثانية.');
    expect(fixed.content).toContain('أدواتك قراءة فقط');
    expect(fixed.content).toContain('لأدوار الإدارة');
    expect(fixed.content).not.toContain('تطلع تحتها تلقائياً');
    // From the 40 questions on staging: answers with no tool, and a refusal to the owner with no tool.
    expect(fixed.content).toContain('استدعها كل مرة، حتى لو جاوبت نفس السؤال قبل في المحادثة');
    expect(fixed.content).toContain('ولا تقول إنها ما تطلع له إلا لو الأداة نفسها رجعت denied');
    // A supplier's balance is what the shop owes him («لنا للمورد» was said on staging).
    expect(fixed.content).toContain('رصيد المورد هو اللي علينا له');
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
