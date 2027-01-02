// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { printSubscriptionReceipt, subscriptionReceiptHtml } from './subscriptionReceipt';
import { INVOICE_TEXT } from './subscriptionInvoiceText';
import { BUSINESS_INFO } from '../constants/businessInfo';
import { REFUND_GUARANTEE_DAYS, RENEWAL_REFUND_DAYS } from '../legal/refundTerms';
import { amountInWords } from '../shared/amountInWords';

// The subscription invoice, in the founder's layout and words of 1 January 2027: «فاتورة اشتراك», in the reader's
// language with English beside it (Arabic beside English). Seen is not registered for VAT
// (seen-legal-final-decisions-2026-12-07.md, phase 2 item 5): never «فاتورة ضريبية», no VAT number, no tax line.
const LANGS = ['ar', 'en', 'ur'] as const;
type Lang = (typeof LANGS)[number];
const billing = (lang: Lang) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).billing;
const refund = (lang: Lang) => (billing(lang).receipt.refund_summary as string).replace('{{days}}', String(REFUND_GUARANTEE_DAYS)).replace('{{renewalDays}}', String(RENEWAL_REFUND_DAYS));
const p = {
  id: 'x', receipt_number: 'SUB-000042', plan_name: 'الخطة الأساسية', amount: 899.1, original_amount: 999, discount_amount: 99.9,
  payment_method: 'bank_transfer', reference: 'TRX-1', period_start: '2026-11-23T09:00:00Z', period_end: '2027-11-23T09:00:00Z',
  created_at: '2026-11-22T10:00:00Z',
};
const LOCALE = { ar: 'ar-SA-u-ca-gregory-nu-latn', en: 'en-GB', ur: 'ur-PK-u-ca-gregory-nu-latn' };
const html = (lang: Lang = 'ar', over: Partial<typeof p> | { discount_amount: null; original_amount: null } = {}, shopName = 'محل') =>
  subscriptionReceiptHtml({ ...p, ...over }, { shopName, locale: LOCALE[lang], lang, refund: refund(lang), methodLabel: 'تحويل بنكي' });
const textOf = (h: string) => { const d = new DOMParser().parseFromString(h, 'text/html'); d.querySelectorAll('style,title').forEach((e) => e.remove()); return d.body.textContent!.replace(/\s+/g, ' '); };

describe('the subscription invoice', () => {
  it('is «فاتورة اشتراك» with its number, in the three languages, and never a receipt', () => {
    expect(textOf(html('ar'))).toMatch(/فاتورة اشتراك.*Subscription Invoice.*رقم الفاتورة.*Invoice no\./);
    expect(textOf(html('en'))).toMatch(/Subscription Invoice.*فاتورة اشتراك.*Invoice no\..*رقم الفاتورة/);
    expect(textOf(html('ur'))).toMatch(/سبسکرپشن انوائس.*Subscription Invoice.*انوائس نمبر.*Invoice no\./);
    for (const lang of LANGS) {
      expect(textOf(html(lang)), lang).toContain('SUB-000042');
      expect(html(lang), lang).not.toMatch(/إيصال|receipt|رسید/i);
    }
  });

  it('the page and the payment result say «فاتورة» too, with the invoice\'s own words; the transfer\'s proof keeps its name', () => {
    for (const lang of LANGS) {
      const b = billing(lang);
      for (const s of [b.receipt_button, b.receipt.number, b.receipt.popup_blocked, b.result.paid_text, b.history.title]) expect(s, lang).not.toMatch(/إيصال|receipt|رسید/i);
      expect(b.receipt.number).toBe(INVOICE_TEXT[lang].number);
      expect(b.receipt.date).toBe(INVOICE_TEXT[lang].date);
      expect(b.receipt.method).toBe(INVOICE_TEXT[lang].method);
      expect(b.receipt.total).toBe(INVOICE_TEXT[lang].paid);
      expect(b.receipt.discount).toBe(INVOICE_TEXT[lang].discount);
      expect(b.shipped_plan_names ?? null).toEqual(INVOICE_TEXT[lang].plans);
    }
    expect(billing('ar').receipt_button).toBe('الفاتورة');
    expect(billing('ar').pay.proof).toBe('إثبات التحويل');
  });

  it('never says «فاتورة ضريبية», in any language, and carries no VAT number or line', () => {
    for (const lang of LANGS) {
      const text = html(lang);
      expect(text, lang).not.toMatch(/فاتورة ضريبية|tax invoice|ٹیکس انوائس/i);
      expect(textOf(text), lang).not.toMatch(/ضريب|\bVAT\b|\btax\b|ٹیکس|15%/i);
      expect(text, lang).not.toContain('معتمد');
    }
  });

  it('names the company as the commercial register does, with its number, address and contacts', () => {
    for (const lang of LANGS) {
      const text = textOf(html(lang));
      for (const s of [BUSINESS_INFO.legalName[lang], BUSINESS_INFO.legalName[lang === 'en' ? 'ar' : 'en'], BUSINESS_INFO.unifiedNumber, BUSINESS_INFO.nationalAddress[lang], BUSINESS_INFO.email, '+966 53 999 7274', 'seentech.io']) expect(text, lang).toContain(s);
    }
  });

  it('the plan, its term and dates, the contract\'s date, the way of payment and its reference', () => {
    const text = textOf(html('ar'));
    for (const s of ['الخطة الأساسية، سنة', 'Basic plan, 1 year', '22 نوفمبر 2026', '23 نوفمبر 2026', '23 نوفمبر 2027', 'تحويل بنكي', 'TRX-1', 'مدفوع بالكامل']) expect(text).toContain(s);
    expect(textOf(html('en'))).toMatch(/Basic plan, 1 year.*الخطة الأساسية، سنة/);
    expect(textOf(html('ar', { period_end: '2026-12-23T09:00:00Z' }))).toMatch(/الخطة الأساسية، شهر.*Basic plan, 1 month/);
    // A name the platform wrote since is shown as stored, once.
    expect(textOf(html('ar', { plan_name: 'باقة النخبة' })).match(/باقة النخبة/g)).toHaveLength(1);
  });

  it('the price, the discount and what was paid, to the halala; no discount line without a discount', () => {
    const text = textOf(html('en'));
    for (const s of ['999.00', '−99.90', '899.10', 'Discount']) expect(text).toContain(s);
    for (const over of [{ amount: 1999, original_amount: 1999, discount_amount: 0 }, { discount_amount: null, original_amount: null }]) {
      expect(textOf(html('en', over))).not.toContain('Discount');
    }
    expect(textOf(html('en', { amount: 1999, original_amount: 1999, discount_amount: 0 }))).toContain('1,999.00');
  });

  it('the amount in words, in Arabic in every language', () => {
    for (const lang of LANGS) expect(textOf(html(lang)), lang).toContain(amountInWords(899.1));
  });

  it('a summary of the right to a refund, as the subscription texts have it', () => {
    for (const lang of LANGS) expect(textOf(html(lang)), lang).toContain(refund(lang));
  });

  it('runs in the reader\'s direction, and prints its colours on one A4 page', () => {
    expect(html('ar')).toContain('<html dir="rtl" lang="ar">');
    expect(html('en')).toContain('<html dir="ltr" lang="en">');
    expect(html('ur')).toContain('<html dir="rtl" lang="ur">');
    expect(html()).toMatch(/@page\{size:A4;margin:0\}/);
    expect(html()).toContain('print-color-adjust:exact');
  });

  it('escapes what the shop typed', () => {
    const text = html('en', { reference: '<img src=x onerror=alert(1)>', plan_name: '<i>p</i>' }, '<b>x</b>');
    for (const s of ['<img src=x', '<b>x</b>', '<i>p</i>', '<script']) expect(text).not.toContain(s);
  });
});

describe('printing', () => {
  afterEach(() => vi.restoreAllMocks());
  const gate = () => { let open!: () => void; const p = new Promise<void>((r) => { open = r; }); return { p, open }; };
  const win = () => {
    const fonts = gate(); const logo = gate();
    const w = {
      closed: false, print: vi.fn(), focus: vi.fn(),
      document: { open: vi.fn(), write: vi.fn(), close: vi.fn(), fonts: { load: vi.fn(() => fonts.p) }, images: [{ decode: () => logo.p }], querySelector: () => null },
    };
    vi.spyOn(window, 'open').mockReturnValue(w as unknown as Window);
    return { w, fonts, logo };
  };
  const tick = () => new Promise((r) => setTimeout(r));

  it('waits for the fonts and the logo', async () => {
    const { w, fonts, logo } = win();
    expect(printSubscriptionReceipt('<p>x</p>')).toBe(true);
    for (const ready of [fonts, logo]) { await tick(); expect(w.print).not.toHaveBeenCalled(); ready.open(); }
    await tick();
    expect(w.print).toHaveBeenCalledTimes(1);
  });

  it('a window closed meanwhile is not printed, and a blocked one is told', async () => {
    const { w, fonts, logo } = win();
    printSubscriptionReceipt('<p>x</p>');
    w.closed = true;
    fonts.open(); logo.open();
    await tick();
    expect(w.print).not.toHaveBeenCalled();
    vi.spyOn(window, 'open').mockReturnValue(null);
    expect(printSubscriptionReceipt('<p>x</p>')).toBe(false);
  });
});
