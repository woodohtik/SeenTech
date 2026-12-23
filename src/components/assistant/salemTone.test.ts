import { describe, expect, it } from 'vitest';
import { PLATFORM_TEXT_DEFAULT, soundsFormal } from './salemTone';

// seen-assistant-salem-chat-task.md, item 21: the platform's text kept by a super admin who
// wrote their own -- the settings page warns when it is in formal Arabic.
describe('the platform text\'s tone', () => {
  it('formal phrases from the task\'s list are caught', () => {
    expect(soundsFormal('أنت مساعد سين. يسعدني خدمتك.')).toBe(true);
    expect(soundsFormal('بكل سرور نساعدك.')).toBe(true);
    expect(soundsFormal('نأسف للإزعاج، تفضل بزيارة التقارير.')).toBe(true);
    expect(soundsFormal('يرجى الإجابة باختصار.')).toBe(true);
    // The old default the migration replaces.
    expect(soundsFormal('أنت مساعد سين الذكي، نظام نقاط بيع لمحلات الخياطة. مهمتك مساعدة صاحب المحل أو الكاشير بأسلوب ودود ومهني، الإجابة باختصار، وتوجيههم لكيفية إنشاء فواتير أو جرد المخزون.')).toBe(true);
  });

  it('the new default, in the dialect, is not', () => {
    expect(PLATFORM_TEXT_DEFAULT).toBe('سين برنامج لإدارة محلات التفصيل (رجالي ونسائي وستائر وتنجيد). ساعد صاحب المحل والموظفين بإجابات قصيرة باللهجة، ودلّهم على مكان كل شي في النظام.');
    expect(soundsFormal(PLATFORM_TEXT_DEFAULT)).toBe(false);
    expect(soundsFormal('')).toBe(false);
  });
});
