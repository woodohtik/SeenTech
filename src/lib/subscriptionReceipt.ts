import { BUSINESS_INFO, type BusinessLang } from '../constants/businessInfo';
import { amountInWords } from '../shared/amountInWords';
import { RIYAL_PATHS, RIYAL_TRANSFORM } from '../shared/riyalSign';
import { shippedPlanKey } from '../utils/planText';
import { INVOICE_TEXT, type InvoiceText } from './subscriptionInvoiceText';

/**
 * «فاتورة اشتراك»: the printed invoice of a subscription payment to Seen, one A4 page, in the founder's layout and
 * name of 1 January 2027 (it was «إيصال اشتراك»). The reader's language, with English beside it -- Arabic beside
 * English.
 *
 * Seen is not registered for VAT (seen-legal-final-decisions-2026-12-07.md, phase 2 item 5), so it carries no VAT
 * number and no tax line, and the words «فاتورة ضريبية» do not appear on it, not even to deny them. When Seen
 * registers, this is where a real tax invoice would replace it.
 */
export type SubscriptionPayment = {
  id: string;
  receipt_number: string;
  plan_name: string | null;
  amount: number | string;
  original_amount?: number | string | null;
  discount_amount?: number | string | null;
  payment_method: string | null;
  reference: string | null;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
};

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const digits = (v: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const ltr = (v: unknown) => `<bdi dir="ltr">${esc(v)}</bdi>`;
/** +966539997274 as it is read: +966 53 999 7274. */
const phone = BUSINESS_INFO.supportPhone.replace(/^(\+\d{3})(\d{2})(\d{3})(\d{4})$/, '$1 $2 $3 $4');
const site = BUSINESS_INFO.website.replace(/^https?:\/\/(www\.)?/, '');

// The fonts are the app's own files (index.css). Tajawal has no Urdu letters, so Urdu's headings stay in IBM Plex.
const FACES = [['IBM Plex Sans Arabic', 400, 'IBMPlexSansArabic-Regular'], ['IBM Plex Sans Arabic', 500, 'IBMPlexSansArabic-Medium'], ['IBM Plex Sans Arabic', 600, 'IBMPlexSansArabic-SemiBold'], ['Tajawal', 700, 'Tajawal-Bold'], ['Tajawal', 800, 'Tajawal-ExtraBold']] as const;

const css = (base: string) => `${FACES.map(([name, weight, file]) => `@font-face{font-family:"${name}";src:url("${base}/fonts/${file}.woff2") format("woff2"),url("${base}/fonts/${file}.ttf") format("truetype");font-weight:${weight}}`).join('\n')}
@page{size:A4;margin:0}
*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{margin:0;background:#F6F7F8;--head:Tajawal,"IBM Plex Sans Arabic",Tahoma,sans-serif}
:lang(ur) body{--head:"IBM Plex Sans Arabic",Tahoma,sans-serif}
h1,h2,p,dl,dd{margin:0}bdi{white-space:nowrap}
.sheet{width:210mm;min-height:296.5mm;margin:0 auto;background:#fff;color:#0E2A42;font:400 16px/1.6 "IBM Plex Sans Arabic",Tahoma,sans-serif;font-variant-numeric:tabular-nums;display:flex;flex-direction:column}
.two{font-size:12px;font-weight:400;color:#5F656B}.soft{font-size:14px;color:#5F656B}.any{overflow-wrap:anywhere}
header{position:relative;height:176px;flex:none;padding:0 56px;background:#0E2A42;color:#fff;display:flex;justify-content:space-between;align-items:center;overflow:hidden}
header>*{position:relative}.mark{position:absolute;inset-inline-end:150px;top:-70px;height:400px;opacity:.06}.logo{height:104px}
h1{font:800 42px/1.2 var(--head)}header p{margin-top:4px;font-size:17px;color:#C9D6E0}
main{flex:1;padding:32px 56px 16px;display:flex;flex-direction:column}
.facts{display:flex;border:1px solid #D6D9DD;border-radius:8px}.facts>div{flex:1 1 0;min-width:0;padding:14px 16px}.facts>div+div{border-inline-start:1px solid #D6D9DD}
.pair{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.facts dd{margin-top:6px;font-weight:600}
.sides{margin-top:26px;display:flex;gap:40px}.sides section{flex:1 1 0;min-width:0;font-size:14px}.sides section>p+p{margin-top:4px}
.sides h2{padding-bottom:8px;border-bottom:2px solid #0F6E96;font-size:14px;font-weight:600;color:#0F6E96}.sides h2 .two{color:#0F6E96}.sides .name{margin-top:10px;font:700 20px/1.4 var(--head)}
table{margin-top:26px;width:100%;border-collapse:collapse}th{padding:10px 16px;background:#E8F1F5;text-align:start;font-size:14px;font-weight:600;line-height:1.4}th .two{color:#3F5568}
td{padding:18px 16px;border-bottom:1px solid #D6D9DD;vertical-align:top}th span:first-child,td span.line,.paid>span>span:first-child{display:block}.day{width:138px}.sum{width:130px;text-align:end}
.money{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;line-height:1.2;font-weight:500}.money svg{width:13px;height:15px;flex:none}td .money{font-weight:600}
.end{margin-top:20px;display:flex;justify-content:space-between;align-items:flex-start;gap:32px}.end>div:first-child{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:14px}.end>div:last-child{width:336px;flex:none}
.done{display:inline-flex;align-items:center;gap:10px;padding:7px 18px;border-radius:6px;background:#EAFCF2;color:#017A50;font-weight:600}.done .two{color:#017A50}.end p{margin-top:2px}
.line-sum{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 16px}
.paid{margin-top:6px;padding:14px 16px;border-radius:8px;background:#0E2A42;color:#fff;line-height:1.35;font-weight:600}.paid .two{color:#C9D6E0}.paid .money{gap:7px;font:800 30px/1.2 Tajawal,"IBM Plex Sans Arabic",Tahoma,sans-serif}.paid svg{width:23px;height:26px;margin-top:-6px}
.refund{margin-top:26px;padding:16px 20px;background:#F6F7F8;border-radius:8px}.refund h2{margin-bottom:4px;font-size:15px;font-weight:600}.refund p{font-size:14px;line-height:1.75}
footer{margin:0 56px;padding:16px 0 28px;border-top:1px solid #D6D9DD;display:flex;justify-content:space-between;align-items:center;gap:24px;font-size:14px;font-weight:600}footer .links{display:inline-flex;gap:22px;color:#5F656B;font-weight:400}
@media print{body{background:#fff}}`;

/** A receipt's term, from its own dates: a month, or a year (as PaymentsHistory reads it). */
const term = (p: SubscriptionPayment, T: InvoiceText): string | null =>
  p.period_start && p.period_end ? (new Date(p.period_end).getTime() - new Date(p.period_start).getTime() < 45 * 86_400_000 ? T.month : T.year) : null;

/** As HTML: an Arabic name in the English invoice keeps to its own side of the comma. */
function planLine(p: SubscriptionPayment, T: InvoiceText, second: boolean): string {
  const key = shippedPlanKey(p.plan_name);
  // A name the platform wrote since has no translation: it is written once, and only the term beside it.
  const name = key ? T.plans?.[key] ?? p.plan_name : second ? null : p.plan_name?.trim() || '—';
  return [name && `<bdi style="white-space:normal">${esc(name)}</bdi>`, esc(term(p, T))].filter(Boolean).join(T.comma);
}

export function subscriptionReceiptHtml(
  p: SubscriptionPayment,
  opts: { shopName: string; locale: string; lang: BusinessLang; /** billing.receipt.refund_summary, with the policy's numbers in it. */ refund: string; methodLabel: string; /** Where the fonts and the logo are served. */ base?: string },
): string {
  const { lang, base = '' } = opts;
  const other: BusinessLang = lang === 'en' ? 'ar' : 'en';
  const T = INVOICE_TEXT[lang];
  const O = INVOICE_TEXT[other];
  const day = (v: string | null) => (v ? esc(new Date(v).toLocaleDateString(opts.locale, { year: 'numeric', month: 'long', day: 'numeric' })) : '—');
  const beside = (safe: string) => `<span class="two" dir="${other === 'ar' ? 'rtl' : 'ltr'}" lang="${other}">${safe}</span>`;
  const inOther = (v: string) => beside(esc(v));
  const pair = (k: keyof InvoiceText) => `<span>${esc(T[k])}</span>${inOther(String(O[k]))}`;
  const money = (v: number, sign = '') => `<span class="money" dir="ltr"><svg viewBox="0 0 3000 3353" role="img" aria-label="${esc(T.riyal)}"><use href="#sar"/></svg>${sign}${digits(v)}</span>`;
  const fact = (k: keyof InvoiceText, v: string) => `<div><dt class="pair soft">${pair(k)}</dt><dd class="any">${v}</dd></div>`;
  const sum = (k: keyof InvoiceText, v: string) => `<div class="line-sum"><span>${esc(T[k])} ${inOther(String(O[k]))}</span>${v}</div>`;
  const amount = Number(p.amount ?? 0);
  const discount = Math.max(0, Number(p.discount_amount ?? 0));
  const price = discount > 0 ? Number(p.original_amount ?? 0) || amount + discount : amount;
  const refund = esc(opts.refund).replace(/seentech\.io\/refund/g, '<bdi dir="ltr">$&</bdi>');
  return `<!doctype html><html dir="${lang === 'en' ? 'ltr' : 'rtl'}" lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=794"><title>${esc(T.title)} ${esc(p.receipt_number)}</title>
<style>${css(esc(base))}</style></head><body>
<svg width="0" height="0" aria-hidden="true" style="position:absolute"><symbol id="sar" viewBox="0 0 3000 3353"><g transform="${RIYAL_TRANSFORM}" fill="currentColor">${RIYAL_PATHS.map((d) => `<path d="${d}"/>`).join('')}</g></symbol></svg>
<div class="sheet">
<header><img class="mark" src="${esc(base)}/assets/seen-swoosh-white.png" alt=""><div><h1>${esc(T.title)}</h1><p><bdi lang="${other}">${esc(O.title)}</bdi></p></div><img class="logo" src="${esc(base)}/assets/seen-logo-white.png" alt="${esc(BUSINESS_INFO.siteName)}"></header>
<main>
<dl class="facts">${fact('number', ltr(p.receipt_number))}${fact('date', day(p.created_at))}${fact('method', esc(opts.methodLabel))}</dl>
<div class="sides">
<section><h2 class="pair">${pair('from')}</h2><p class="name">${esc(BUSINESS_INFO.legalName[lang])}</p>${inOther(BUSINESS_INFO.legalName[other])}<p>${esc(T.unifiedNumber)} ${ltr(BUSINESS_INFO.unifiedNumber)}</p><p>${esc(BUSINESS_INFO.nationalAddress[lang])}</p></section>
<section><h2 class="pair">${pair('to')}</h2><p class="name any"><bdi style="white-space:normal">${esc(opts.shopName)}</bdi></p></section>
</div>
<table><thead><tr><th scope="col">${pair('item')}</th><th scope="col" class="day">${pair('start')}</th><th scope="col" class="day">${pair('end')}</th><th scope="col" class="sum">${pair('amount')}</th></tr></thead>
<tbody><tr><td class="any"><span class="line" style="font-weight:600">${planLine(p, T, false)}</span>${beside(planLine(p, O, true))}</td><td>${day(p.period_start)}</td><td>${day(p.period_end)}</td><td class="sum">${money(price)}</td></tr></tbody></table>
<div class="end">
<div><span class="done"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>${pair('paidInFull')}</span>
<div><span class="soft">${esc(T.inWords)}</span><p style="font-weight:500"><bdi lang="ar" dir="rtl" style="white-space:normal">${esc(amountInWords(amount))}</bdi></p></div>
${p.reference ? `<div><span class="soft">${esc(T.reference)}</span><p class="any" style="font-size:14px"><bdi dir="ltr" style="white-space:normal">${esc(p.reference)}</bdi></p></div>` : ''}</div>
<div>${sum('price', money(price))}${discount > 0 ? sum('discount', money(discount, '−')) : ''}<div class="line-sum paid"><span><span>${esc(T.paid)}</span>${inOther(O.paid)}</span>${money(amount)}</div></div>
</div>
<section class="refund"><h2>${esc(T.refundTitle)}</h2><p>${refund}</p></section>
</main>
<footer><span>${esc(T.thanks)}</span><span class="links" dir="ltr"><span>${esc(site)}</span><span>${esc(BUSINESS_INFO.email)}</span><span>${esc(phone)}</span></span></footer>
</div></body></html>`;
}

/**
 * However long the shop's name, the plan's or the reference, it is one A4 page: what does not fit is drawn a little
 * smaller, the header and the footer as they are. Self-contained: the browser test runs it inside the page.
 */
export function fitOnePage(doc: Document): void {
  const sheet = doc.querySelector<HTMLElement>('.sheet');
  const main = doc.querySelector<HTMLElement>('main');
  if (!sheet || !main) return;
  const A4 = (297 / 25.4) * 96 - 1;
  for (let zoom = 0.98; zoom >= 0.5 && sheet.getBoundingClientRect().height > A4; zoom -= 0.02) main.style.zoom = zoom.toFixed(2);
}

/** The fonts and the logo are in, or could not come (offline): either way there is nothing left to wait for. */
async function invoiceReady(doc: Document): Promise<void> {
  await Promise.allSettled([
    ...FACES.map(([name, weight]) => doc.fonts.load(`${weight} 16px "${name}"`, 'سين Seen 0')),
    ...Array.from(doc.images).map((img) => img.decode()),
  ]);
}

/** False when the browser blocked the window. It prints once the page is whole. */
export function printSubscriptionReceipt(html: string): boolean {
  // Every value in html went through esc(); the window is ours (about:blank).
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  void invoiceReady(w.document).then(() => { if (w.closed) return; fitOnePage(w.document); w.print(); });
  return true;
}
