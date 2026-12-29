import { describe, it, expect } from 'vitest';
import { cleanSalemReply, splitSalemReply } from './salemReplyGuard';

// seen-salem-employee-task.md, phase 1 item 2: the reply is cleaned on the
// server before anyone sees it. Marks go; numbers and names stay.
describe('cleanSalemReply', () => {
  it('takes out bold, headings and stars', () => {
    expect(cleanSalemReply('## الطلبات\n**عندنا 3 طلبات** شغالة *اليوم*')).toBe('الطلبات\nعندنا 3 طلبات شغالة اليوم');
  });

  it('takes out bullets and numbered lines at the start of a line', () => {
    const src = 'عندنا طلبين:\n- طلب 1045 عند المعلم\n• طلب 1044 جاهز\n1. طلب 1043\n2) طلب 1042\n٣- طلب 1041';
    expect(cleanSalemReply(src)).toBe('عندنا طلبين\nطلب 1045 عند المعلم\nطلب 1044 جاهز\nطلب 1043\nطلب 1042\nطلب 1041');
  });

  it('takes out the quote marks « » but keeps the words inside', () => {
    expect(cleanSalemReply('ادخل على «العملاء» واضغط «إضافة عميل»')).toBe('ادخل على العملاء واضغط إضافة عميل');
  });

  it('keeps numbers, commas in numbers, decimals and names as they are', () => {
    const src = 'أمس دخل 4,350.50 من 12 فاتورة، وعبدالله القحطاني عليه 150';
    expect(cleanSalemReply(src)).toBe(src);
  });

  it('keeps a minus sign and a hyphen inside a line', () => {
    expect(cleanSalemReply('الفرق -200 بين 2026-12-27 و2026-12-28')).toBe('الفرق -200 بين 2026-12-27 و2026-12-28');
  });

  it('writes Arabic-Indic digits as English digits', () => {
    expect(cleanSalemReply('عندنا ٣ طلبات، وعليه ١٬٢٥٠')).toBe('عندنا 3 طلبات، وعليه 1,250');
  });

  it('takes out emoji', () => {
    expect(cleanSalemReply('هلا والله 👋 عندنا 3 طلبات ✅')).toBe('هلا والله عندنا 3 طلبات');
  });

  it('drops the banned opener «بالتأكيد»', () => {
    expect(cleanSalemReply('بالتأكيد! عندنا 3 طلبات')).toBe('عندنا 3 طلبات');
    expect(cleanSalemReply('بالتأكيد، عندنا 3 طلبات')).toBe('عندنا 3 طلبات');
  });

  it('keeps a markdown link the page uses to open a screen', () => {
    expect(cleanSalemReply('افتح [الطلبات](/orders) وشوف')).toBe('افتح [الطلبات](/orders) وشوف');
  });

  it('keeps at most one empty line between messages', () => {
    expect(cleanSalemReply('أول\n\n\n\nثاني')).toBe('أول\n\nثاني');
  });

  it('returns an empty string for an empty reply', () => {
    expect(cleanSalemReply('')).toBe('');
    expect(cleanSalemReply('  \n ')).toBe('');
  });
});

describe('splitSalemReply', () => {
  it('makes one message per paragraph', () => {
    expect(splitSalemReply('عندنا 3 طلبات شغالة\n\nطلب 1045 موعده اليوم')).toEqual(['عندنا 3 طلبات شغالة', 'طلب 1045 موعده اليوم']);
  });

  it('keeps at most 4 messages, the rest joins the last one', () => {
    expect(splitSalemReply('1\n\n2\n\n3\n\n4\n\n5')).toEqual(['1', '2', '3', '4\n5']);
  });

  it('gives nothing for an empty reply', () => {
    expect(splitSalemReply('')).toEqual([]);
  });
});
