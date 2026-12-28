import { describe, expect, it } from 'vitest';
import { buildAssistantInstructions, replyTokenLimit, NORMAL_REPLY_TOKENS } from './assistantPrompt';

// seen-assistant-speed-task.md, phase 4:
// 1. the fixed part of the instructions (persona, the platform's own text,
//    the tool rules) comes first, word for word the same on every question,
//    so providers can reuse it; who is asking, the date, the page and the
//    shop's activity come after it. Claude marks the fixed part for caching.
// 3. a normal reply is held to about 800 tokens; a long one stays possible
//    when the person asks for it.

const base = { persona: 'PERSONA', platformText: 'PLATFORM', userName: 'سالم', role: 'cashier', page: 'orders', verticalContext: 'نشاط: خياطة رجالية' };

describe('the assistant\'s instructions', () => {
  // seen-salem-actions-inventory-task.md, phase 2 item 3: adding an item is a draft the employee saves.
  it('the inventory draft rules, and never «انضاف» before the employee saves', () => {
    const fixed = buildAssistantInstructions(base)[0].content as string;
    expect(fixed).toContain('draftInventoryItem');
    expect(fixed).toContain('اسأل عنها كلها بسؤال واحد قصير');
    expect(fixed).toContain('لا تقول انضاف أو انحفظ أبداً');
    expect(fixed).toContain('قل جملة قصيرة مثل: جهزته لك');
    expect(fixed).not.toContain('اضغط احفظ');
    expect(fixed).toContain('لو فيه تكرار، اسأل قبل المسودة');
    expect(fixed).toContain('المنتج بمقاسات أو ألوان، والتعديل، والحذف، والكميات');
    expect(fixed).toContain('draftInventoryImport');
    expect(fixed).toContain('ارفق الملف مرة ثانية');
  });

  // seen-salem-employee-task.md, phase 3: no buttons. The system asks «أحفظه؟» and a yes in a word saves it; any
  // other words reach Salem -- a change is a new draft with the old one's data, a no is said in words.
  it('saving by words: the system asks and saves; a change is a new draft; «أحفظه» again redrafts', () => {
    const fixed = buildAssistantInstructions(base)[0].content as string;
    expect(fixed).toContain('النظام يسأل تحتها: أحفظه؟');
    expect(fixed).not.toContain('«عدّل»');
    expect(fixed).toContain('لو طلب تعديل (مثلاً: ايه بس السعر 50)');
    expect(fixed).toContain('بكل بيانات المسودة السابقة نفسها');
    expect(fixed).toContain('لو قال لا أو الغ');
    expect(fixed).toContain('لو جاك احفظه أو ايه منه');
    expect(fixed).toContain('يكتبها النظام بعد ما ينجح الحفظ، مو أنت');
  });

  // seen-salem-employee-task.md, phase 4: reminders he writes himself (asking «أي ساعة؟» when it is not clear),
  // and his own messages in the chat are his, so «أي طلب؟» after one is answered from it.
  it('reminders, and his own messages are his', () => {
    const fixed = buildAssistantInstructions(base)[0].content as string;
    expect(fixed).toContain('setReminder');
    expect(fixed).toContain('أي ساعة؟');
    expect(fixed).toContain('cancelReminder');
    expect(fixed).toContain('رسايلك أنت اللي أرسلتها من نفسك');
  });

  // seen-salem-employee-task.md, phase 1: the lists under the reply are gone; Salem says the data.
  it('Salem says the data in words, the numbers as the tool returned them', () => {
    const fixed = buildAssistantInstructions(base)[0].content as string;
    expect(fixed).toContain('ما فيه قوائم ولا جداول تطلع تحت ردك');
    expect(fixed).toContain('والأرقام زي ما رجعت من الأداة بالضبط');
    expect(fixed).not.toContain('البيانات نفسها تطلع تحتها تلقائياً');
  });

  it('the shop\'s words come right after the persona, in the fixed part', () => {
    const fixed = buildAssistantInstructions({ ...base, terms: 'مصطلحات المحل' })[0].content as string;
    expect(fixed.startsWith('PERSONA\n\nمصطلحات المحل\n\nPLATFORM')).toBe(true);
  });

  it('the fixed part is the same for every person, page and day', () => {
    const a = buildAssistantInstructions(base, new Date('2026-12-13T09:00:00Z'));
    const b = buildAssistantInstructions({ ...base, userName: 'نورة', role: 'owner', page: 'home', verticalContext: '' }, new Date('2026-12-20T09:00:00Z'));
    expect(a[0].content).toBe(b[0].content);
    expect(a[0].content.startsWith('PERSONA\n\nPLATFORM')).toBe(true);
    expect(a[0].content).toContain('عندك أدوات تقرأ بيانات المحل الحقيقية');
    expect(a[0].content).not.toContain('سالم');
    expect(a[0].content).not.toContain('2026-12-13');
  });

  it('who is asking, the day, the page and the activity come after it', () => {
    const [, moment] = buildAssistantInstructions(base, new Date('2026-12-13T09:00:00Z'));
    expect(moment.content).toContain('يتحدث معك الآن: سالم (كاشير).');
    expect(moment.content).toContain('2026-12-13');
    expect(moment.content).toContain('نشاط: خياطة رجالية');
    expect(buildAssistantInstructions({ ...base, role: 'unknown' })[1].content).toContain('(مستخدم)');
  });

  it('only the fixed part is marked for Claude\'s cache', () => {
    const [fixed, moment] = buildAssistantInstructions(base);
    expect(fixed.providerOptions).toEqual({ anthropic: { cacheControl: { type: 'ephemeral' } } });
    expect(moment.providerOptions).toBeUndefined();
    expect(fixed.role).toBe('system');
    expect(moment.role).toBe('system');
  });
});

describe('how long a reply may be', () => {
  it('a normal question: about 800, never above the platform\'s own limit', () => {
    expect(NORMAL_REPLY_TOKENS).toBe(800);
    expect(replyTokenLimit(2000, 'كم مبيعات اليوم؟')).toBe(800);
    expect(replyTokenLimit(500, 'كم مبيعات اليوم؟')).toBe(500);
  });

  it('asked for detail: the platform\'s full limit', () => {
    expect(replyTokenLimit(2000, 'اشرح لي بالتفصيل كيف أقفل الوردية')).toBe(2000);
    expect(replyTokenLimit(2000, 'أبي تقرير مفصل عن الشهر')).toBe(2000);
    expect(replyTokenLimit(2000, 'Explain in detail')).toBe(2000);
  });

  it('no limit set: the normal one', () => {
    expect(replyTokenLimit(0, 'سؤال')).toBe(800);
    expect(replyTokenLimit(undefined, 'سؤال')).toBe(800);
  });
});
