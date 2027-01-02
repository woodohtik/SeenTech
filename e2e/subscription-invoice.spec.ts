import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { fitOnePage, subscriptionReceiptHtml } from '../src/lib/subscriptionReceipt';

// The subscription invoice on paper (the founder's layout of 1 January 2027): one A4 page in the three languages,
// with a long shop name and a whole Moyasar reference, in its own fonts and colours. No server and no network:
// the page, the fonts and the logo are this repo's files. INVOICE_SHOTS=<folder> keeps a picture of each.
const BASE = 'http://invoice.test';
const LOCALE = { ar: 'ar-SA-u-ca-gregory-nu-latn', en: 'en-GB', ur: 'ur-PK-u-ca-gregory-nu-latn' };
const PAYMENT = {
  id: 'x', receipt_number: 'SUB-000018', plan_name: 'الخطة الأساسية', amount: 999, original_amount: 999 as number, discount_amount: 0,
  payment_method: 'online', reference: '760878ec-d1d3-5f72-9056-191683f55872', period_start: '2026-05-14T09:00:00Z', period_end: '2027-05-14T09:00:00Z', created_at: '2026-05-14T09:00:00Z',
};
const LONG = {
  shop: 'مؤسسة الأناقة الملكية لخياطة وتفصيل الثياب الرجالية والمشالح الفاخرة وبيع الأقمشة بالجملة والتجزئة - فرع حي الملك عبدالعزيز',
  payment: { ...PAYMENT, plan_name: 'باقة المشاغل الكبيرة متعددة الفروع', amount: 12899.75, original_amount: 13999, discount_amount: 1099.25 },
};

async function show(page: Page, lang: 'ar' | 'en' | 'ur', payment: typeof PAYMENT, shopName: string) {
  const billing = JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).billing;
  const refund = (billing.receipt.refund_summary as string).replace('{{days}}', '30').replace('{{renewalDays}}', '7');
  const html = subscriptionReceiptHtml(payment, { shopName, locale: LOCALE[lang], lang, refund, methodLabel: billing.payment_method_online, base: BASE });
  await page.route(`${BASE}/**`, (route) => {
    const p = new URL(route.request().url()).pathname;
    return p === '/' ? route.fulfill({ contentType: 'text/html', body: html }) : route.fulfill({ path: path.join('public', p) });
  });
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.goto(BASE);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(`(${fitOnePage.toString()})(document)`);
}

for (const lang of ['ar', 'en', 'ur'] as const) {
  for (const [name, payment, shop] of [['plain', PAYMENT, 'خياط الأناقة'], ['long', LONG.payment, LONG.shop], ['longest', { ...LONG.payment, plan_name: LONG.shop }, `${LONG.shop} ${LONG.shop}`]] as const) {
    test(`${lang}, ${name}: one A4 page, nothing cut, its fonts and logo in`, async ({ page }) => {
      await show(page, lang, payment, shop);
      const seen = await page.evaluate(() => {
        const sheet = document.querySelector('.sheet')!.getBoundingClientRect();
        const out = Array.from(document.querySelectorAll('.sheet *:not(.mark)')).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < sheet.left - 1 || r.right > sheet.right + 1); }).map((el) => el.outerHTML.slice(0, 80));
        const spills = Array.from(document.querySelectorAll('.facts > div, .facts dt, td, th, .line-sum, footer')).filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent);
        return { out, spills, logos: Array.from(document.images).every((i) => i.naturalWidth > 0), fonts: [...document.fonts].filter((f) => f.status === 'error').length, plex: document.fonts.check('600 16px "IBM Plex Sans Arabic"') };
      });
      expect(seen).toEqual({ out: [], spills: [], logos: true, fonts: 0, plex: true });
      await expect(page.locator('body')).toContainText(payment.reference);
      await expect(page.locator('body')).toContainText(shop);
      if (process.env.INVOICE_SHOTS) await page.screenshot({ path: path.join(process.env.INVOICE_SHOTS, `invoice-${lang}-${name}.png`), fullPage: true });
      // 297mm is 1122.5px: what is over it goes to a second page.
      expect(await page.evaluate(() => document.querySelector('.sheet')!.getBoundingClientRect().height)).toBeLessThanOrEqual(1122);
      const pdf = await page.pdf({ preferCSSPageSize: true });
      expect(pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g)).toHaveLength(1);
    });
  }
}
