import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { BUSINESS_INFO } from '../constants/businessInfo';
import { LEGAL_DOCUMENTS, LEGAL_KINDS, LEGAL_LANGS, PRIVACY, REFUND, TERMS } from './legalDocuments';
import { allText } from './legalMarkdown';
import { LEAD_RETENTION_MONTHS, TRIAL_IDENTITY_YEARS, WAITLIST_MAX_MONTHS } from './leadRetention';
import { LEGAL_DRAFT_BANNER, LEGAL_UPDATED, COOKIES_VERSION, PRIVACY_VERSION, REFUND_VERSION, TERMS_VERSION } from './legalVersions';
import { FINANCIAL_RECORDS_YEARS, SHOP_DELETE_WITHIN_DAYS, SHOP_EXPORT_DAYS } from './shopRetention';
import { ACTIVATION_BUSINESS_DAYS, REFUND_GUARANTEE_DAYS, RENEWAL_REFUND_DAYS } from './refundTerms';

// seen-legal-final-decisions-2026-12-07.md, phase 3.
const TEXTS_DIR = path.resolve(__dirname, 'texts');
const text = (kind: typeof LEGAL_KINDS[number], lang: typeof LEGAL_LANGS[number]): string => allText(LEGAL_DOCUMENTS[kind][lang].sections).join('\n');

describe('the four legal texts', () => {
  test('nothing is left between square brackets for someone to fill in', () => {
    for (const file of readdirSync(TEXTS_DIR)) {
      expect(readFileSync(path.join(TEXTS_DIR, file), 'utf8'), file).not.toMatch(/\[[^\]]*\]/);
    }
    expect(readFileSync(path.resolve(__dirname, 'legalDocuments.ts'), 'utf8')).not.toMatch(/\[[^\]\s'][^\]]*[؀-ۿ][^\]]*\]/);
    for (const kind of LEGAL_KINDS) for (const lang of LEGAL_LANGS) expect(text(kind, lang), `${kind} ${lang}`).not.toMatch(/[[\]]|\$\{|undefined|null/);
  });

  test('there are four, in three languages, and each has its sections', () => {
    expect(LEGAL_KINDS).toEqual(['privacy', 'terms', 'refund', 'cookies']);
    expect(TERMS.ar.sections).toHaveLength(24);
    for (const kind of LEGAL_KINDS) for (const lang of LEGAL_LANGS) {
      const doc = LEGAL_DOCUMENTS[kind][lang];
      expect(doc.title.length, `${kind} ${lang}`).toBeGreaterThan(3);
      expect(doc.sections.length, `${kind} ${lang}`).toBeGreaterThan(3);
      for (const s of doc.sections) expect(s.blocks.length, `${kind} ${lang}: ${s.heading}`).toBeGreaterThan(0);
    }
  });

  test('a translation follows the Arabic section by section: the same blocks, lists and tables', () => {
    const shape = (kind: typeof LEGAL_KINDS[number], lang: typeof LEGAL_LANGS[number]) => LEGAL_DOCUMENTS[kind][lang].sections.map((s) => s.blocks.map((b) => (
      b.kind === 'p' ? 'p' : b.kind === 'list' ? `${b.ordered ? 'ol' : 'ul'}${b.items.length}` : `table${b.head.length}x${b.rows.length}`
    )));
    for (const kind of LEGAL_KINDS) for (const lang of ['en', 'ur'] as const) expect(shape(kind, lang), `${kind} ${lang}`).toEqual(shape(kind, 'ar'));
  });

  test('a translation keeps every number, address and provider name of the Arabic', () => {
    const facts = (s: string): string[] => (s.match(/\d+|[A-Za-z][A-Za-z@.+-]*[A-Za-z]/g) ?? []).filter((w) => w.length > 2).filter((w) => !/^(the|and|for|you|your|our|with|that|this|from|are|not|may)$/i.test(w));
    for (const kind of LEGAL_KINDS) {
      const arabic = facts(text(kind, 'ar').replace(BUSINESS_INFO.nationalAddress.ar, ''));
      for (const lang of ['en', 'ur'] as const) {
        const translated = text(kind, lang);
        for (const fact of new Set(arabic)) expect(translated, `${kind} ${lang} keeps «${fact}»`).toContain(fact);
      }
    }
  });

  test('the business details come from businessInfo.ts, not from the text', () => {
    for (const file of readdirSync(TEXTS_DIR)) {
      const source = readFileSync(path.join(TEXTS_DIR, file), 'utf8');
      for (const value of [BUSINESS_INFO.unifiedNumber, BUSINESS_INFO.email, BUSINESS_INFO.supportPhone, BUSINESS_INFO.legalName.ar, 'Seen Technology']) {
        expect(source, `${file} does not write «${value}» by hand`).not.toContain(value);
      }
    }
    expect(text('privacy', 'ar')).toContain(`${BUSINESS_INFO.legalName.ar}، الرقم الوطني الموحد ${BUSINESS_INFO.unifiedNumber}`);
    expect(text('terms', 'ar')).toContain(BUSINESS_INFO.supportPhone);
  });

  test('the versions are the day of the final texts, with no «draft» in them', () => {
    for (const v of [TERMS_VERSION, REFUND_VERSION, COOKIES_VERSION]) expect(v).toBe('2026-12-07');
    // seen-leads-sheet-crm-task.md (Q5): the privacy policy alone moved, for Google (Sheets); and again on 29 December
    // for the questions Salem couldn't answer (seen-assistant-admin-task.md, phase 4).
    expect(PRIVACY_VERSION).toBe('2026-12-29');
    for (const kind of LEGAL_KINDS) expect(LEGAL_DOCUMENTS[kind].ar.version).toBe(kind === 'privacy' ? '2026-12-29' : '2026-12-07');
  });

  test('the policy says what is kept of Salem: numbers only, and the unanswered questions 90 days with numbers hidden', () => {
    expect(text('privacy', 'ar')).toContain('الأسئلة التي لم يستطع المساعد الإجابة عنها');
    expect(text('privacy', 'ar')).toMatch(/90 يوماً/);
    expect(text('privacy', 'en')).toContain('Questions the assistant could not answer');
    expect(text('privacy', 'ur')).toContain('وہ سوال جن کا جواب اسسٹنٹ نہ دے سکا');
  });

  test.each(['ar', 'en', 'ur'] as const)('the privacy policy in %s names Google (Sheets) among the processors, outside the Kingdom', (lang) => {
    const rows = allText(LEGAL_DOCUMENTS.privacy[lang].sections);
    const at = rows.findIndex((l) => /^Google \((جداول البيانات|Sheets|اسپریڈشیٹ)\)$/.test(l));
    expect(at, 'its row').toBeGreaterThan(-1);
    expect(rows[at + 3]).toMatch(/Google/);
  });

  test('the texts are on production (pull request 37, 9 December 2026 in Riyadh): no «مسودة» line, and the day they went out', () => {
    // The line said «لم تُنشر بعد»: on a published policy it is a false statement.
    expect(LEGAL_DRAFT_BANNER).toBe(false);
    expect(LEGAL_UPDATED).toEqual({ ar: '9 ديسمبر 2026', en: '9 December 2026', ur: '9 دسمبر 2026' });
  });
});

describe("the texts' numbers are the code's numbers", () => {
  test('the constants are the decisions of 7 December 2026', () => {
    expect([SHOP_EXPORT_DAYS, SHOP_DELETE_WITHIN_DAYS, FINANCIAL_RECORDS_YEARS]).toEqual([90, 30, 10]);
    expect([LEAD_RETENTION_MONTHS, WAITLIST_MAX_MONTHS, TRIAL_IDENTITY_YEARS]).toEqual([12, 24, 3]);
  });

  test('the refund numbers the subscription screen and the receipt repeat are the policy\'s own', () => {
    expect([REFUND_GUARANTEE_DAYS, RENEWAL_REFUND_DAYS, ACTIVATION_BUSINESS_DAYS]).toEqual([30, 7, 3]);
    expect(text('refund', 'ar')).toContain(`اطلب الاسترجاع خلال ${REFUND_GUARANTEE_DAYS} يوماً من تاريخ تفعيل اشتراكك المدفوع الأول`);
    expect(text('refund', 'ar')).toContain('الضمان مرة واحدة لكل محل');
    expect(text('refund', 'ar')).toContain(`خلال ${RENEWAL_REFUND_DAYS} أيام من تاريخ التجديد إذا لم تستخدم الخدمة في المدة الجديدة`);
    expect(text('refund', 'ar')).toContain(`خلال ${ACTIVATION_BUSINESS_DAYS} أيام عمل من استلام إثبات التحويل`);
    expect(text('terms', 'ar')).toContain(`خلال ${ACTIVATION_BUSINESS_DAYS} أيام عمل من استلام إثبات التحويل`);
  });

  test('90 days to export, then deletion within 30: the privacy policy, the terms and the refund policy', () => {
    expect(text('privacy', 'ar')).toContain(`وتبقى البيانات ${SHOP_EXPORT_DAYS} يوماً تستطيع خلالها تصديرها أو تجديد الاشتراك. بعدها نحذفها حذفاً نهائياً خلال ${SHOP_DELETE_WITHIN_DAYS} يوماً`);
    expect(text('terms', 'ar')).toContain(`وتبقى بياناتك محفوظة ${SHOP_EXPORT_DAYS} يوماً`);
    expect(text('terms', 'ar')).toContain(`تُتاح البيانات للتصدير ${SHOP_EXPORT_DAYS} يوماً ثم تُحذف`);
    expect(text('refund', 'ar')).toContain(`تصدير بياناتك خلال ${SHOP_EXPORT_DAYS} يوماً قبل حذفها`);
    expect(text('privacy', 'en')).toContain(`the data stays for ${SHOP_EXPORT_DAYS} days`);
    expect(text('privacy', 'en')).toContain(`within ${SHOP_DELETE_WITHIN_DAYS} days`);
    expect(text('privacy', 'ur')).toContain(`ڈیٹا ${SHOP_EXPORT_DAYS} دن رہتا ہے`);
    expect(text('privacy', 'ur')).toContain(`${SHOP_DELETE_WITHIN_DAYS} دن کے اندر مستقل طور پر حذف`);
  });

  test("a visitor's request: 12 months, 24 at most on a waiting list, and 3 years on the repeat-trial list", () => {
    for (const lang of LEGAL_LANGS) {
      const t = text('privacy', lang);
      for (const n of [LEAD_RETENTION_MONTHS, WAITLIST_MAX_MONTHS]) expect(t, `privacy ${lang}: ${n}`).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`));
    }
    expect(text('privacy', 'ar')).toContain(`ونحذفه منها بعد ${TRIAL_IDENTITY_YEARS} سنوات من تاريخ الطلب`);
    expect(text('privacy', 'en')).toContain(`${TRIAL_IDENTITY_YEARS} years after the date of the request`);
    expect(text('privacy', 'ur')).toContain(`${TRIAL_IDENTITY_YEARS} سال بعد`);
  });

  test('the refund guarantee is 30 days, once per shop, and the receipt is not a tax invoice', () => {
    expect(REFUND.ar.sections.map((s) => s.heading)).toContain('ضمان استرجاع 30 يوماً');
    expect(text('refund', 'ar')).toContain('الضمان مرة واحدة لكل محل');
    expect(text('terms', 'ar')).toContain('والإيصال الصادر ليس فاتورة ضريبية');
    expect(PRIVACY.ar.sections.map((s) => s.heading)).toContain('نقل البيانات خارج المملكة');
  });
});

// The founder's reference stays outside git (docs/tasks/ is ignored: the repository
// is public). Where it is present -- on the machine the texts are edited on -- the
// Arabic in the code is held to it word for word.
const REFERENCE = path.resolve(__dirname, '../../docs/tasks/reference/seen-legal-drafts-ar.md');
describe.skipIf(!existsSync(REFERENCE))('the Arabic is the reference, word for word', () => {
  const reference = existsSync(REFERENCE) ? readFileSync(REFERENCE, 'utf8').replace(/\r\n/g, '\n') : '';
  const plain = (s: string): string => s.split('**').join('');

  test.each([['privacy', '## 2) '], ['terms', '## 3) '], ['refund', '## 4) '], ['cookies', '## 5) ']] as const)('%s', (kind, marker) => {
    const start = reference.indexOf(`\n${marker}`) + 1;
    const body = reference.slice(start, reference.indexOf('\n---\n', start)).split('\n').slice(1)
      .map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('**آخر تحديث:**') && !/^\|(\s*-{3,}\s*\|)+$/.test(l));
    const expected = body.map((l) => plain(l.replace(/^### /, '').replace(/^- /, '').replace(/^\d+\. /, '')));
    const cells = (l: string): string[] => (l.startsWith('|') ? l.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()) : [l]);
    const got = allText(LEGAL_DOCUMENTS[kind].ar.sections).map((l) => l.replace(/^\d+\. /, ''));
    expect(got).toEqual(expected.flatMap(cells).map((l) => l.replace(/^\d+\. /, '')));
  });
});
