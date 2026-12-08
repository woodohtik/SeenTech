import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { subscriptionReceiptHtml, type ReceiptLabels } from './subscriptionReceipt';
import { BUSINESS_INFO } from '../constants/businessInfo';
import { REFUND_GUARANTEE_DAYS, RENEWAL_REFUND_DAYS } from '../legal/refundTerms';

// seen-readiness-fixes-task.md P5 (PLATFORM-06; founder question 7), and
// seen-legal-final-decisions-2026-12-07.md, phase 2 item 5: the receipt carries
// the company's name, the plan and its term, the contract's date, the total, the
// way of payment and a summary of the right to a refund -- and never the words
// «فاتورة ضريبية».
const locale = (lang: string) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).billing.receipt as Record<string, string>;
const labels = (lang: string): ReceiptLabels => {
  const r = locale(lang);
  return {
    title: r.title, receiptNo: r.number, date: r.date, shop: r.shop, plan: r.plan, period: r.period, method: r.method,
    reference: r.reference, discount: r.discount, total: r.total,
    refund: r.refund_summary.replace('{{days}}', String(REFUND_GUARANTEE_DAYS)).replace('{{renewalDays}}', String(RENEWAL_REFUND_DAYS)),
  };
};
const p = {
  id: 'x', receipt_number: 'SUB-000042', plan_name: 'الخطة الأساسية', amount: 899.1, original_amount: 999, discount_amount: 99.9,
  payment_method: 'bank_transfer', reference: 'TRX-1', period_start: '2026-11-23T00:00:00Z', period_end: '2027-11-23T00:00:00Z',
  created_at: '2026-11-23T10:00:00Z',
};
const html = (lang: 'ar' | 'en' | 'ur' = 'ar') => subscriptionReceiptHtml(p, {
  shopName: 'محل', locale: lang === 'ar' ? 'ar-SA' : lang, dir: lang === 'en' ? 'ltr' : 'rtl', lang, labels: labels(lang), methodLabel: 'تحويل بنكي',
});

describe('the subscription receipt', () => {
  it('never says «فاتورة ضريبية», in any language, and carries no VAT line', () => {
    for (const lang of ['ar', 'en', 'ur'] as const) {
      const text = html(lang);
      expect(text, lang).not.toMatch(/فاتورة ضريبية|tax invoice|ٹیکس انوائس/i);
      expect(text, lang).not.toMatch(/ضريبة القيمة المضافة|VAT|الرقم الضريبي|15%/);
      expect(text, lang).not.toContain('معتمد');
    }
  });

  it('names the company as the commercial register does, with its number and address', () => {
    for (const lang of ['ar', 'en', 'ur'] as const) {
      const text = html(lang);
      expect(text, lang).toContain(BUSINESS_INFO.legalName[lang]);
      expect(text, lang).toContain(BUSINESS_INFO.unifiedNumber);
      expect(text, lang).toContain(BUSINESS_INFO.nationalAddress[lang]);
    }
  });

  it('the plan and its term, the contract\'s date, the total and the way of payment', () => {
    const text = html('ar');
    expect(text).toContain('الخطة الأساسية');
    expect(text).toContain('تاريخ التعاقد');
    expect(text).toContain('فترة الاشتراك');
    expect(text).toContain('تحويل بنكي');
    expect(text).toContain('899.10 SAR');
  });

  it('a summary of the right to a refund, with the policy\'s own numbers and where to read it', () => {
    const text = html('ar');
    expect(text).toContain(`ضمان استرجاع ${REFUND_GUARANTEE_DAYS} يوماً`);
    expect(text).toContain(`${RENEWAL_REFUND_DAYS} أيام`);
    expect(text).toContain('seentech.io/refund');
    expect(html('en')).toContain(`${REFUND_GUARANTEE_DAYS}-day`);
  });

  it('shows the receipt number, what was paid and the discount, to the halala', () => {
    const text = html('en');
    expect(text).toContain('SUB-000042');
    expect(text).toContain('899.10 SAR');
    expect(text).toContain('99.90 SAR');
  });

  it('escapes what the shop typed', () => {
    const text = subscriptionReceiptHtml({ ...p, reference: '<img src=x onerror=alert(1)>' }, { shopName: '<b>x</b>', locale: 'en', dir: 'ltr', lang: 'en', labels: labels('en'), methodLabel: 'Bank' });
    expect(text).not.toContain('<img src=x');
    expect(text).not.toContain('<b>x</b>');
    expect(text).not.toContain('<script');
  });
});
