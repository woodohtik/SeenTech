// Who is behind Seen, written into the static pages at build time from the same
// file the app reads (src/constants/businessInfo.ts) -- never typed into a
// template by hand (seen-trust-compliance-task.md, phase 1). With it: the four
// policies, «إعدادات الكوكيز», and the storage notice of decision 17.
import { businessHeading, businessLines, COOKIE_SETTINGS_LABEL, LEGAL_LINKS } from '../../../src/constants/businessLines';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The business's lines and the policies' links, for a static page's footer (Arabic: the static pages are). */
export function renderBusinessBlock(): string {
  const lines = businessLines('ar').map((l) => {
    // A static page has no script to open WhatsApp with: a plain link to the support number.
    const href = l.whatsapp ? `https://wa.me/${l.whatsapp}` : l.href;
    const value = href
      ? `<a href="${esc(href)}"${l.ltr ? ' dir="ltr"' : ''}>${esc(l.value)}</a>`
      : `<span${l.ltr ? ' dir="ltr"' : ''}>${esc(l.value)}</span>`;
    return `<li><b>${esc(l.label)}:</b> ${value}</li>`;
  }).join('');
  const links = LEGAL_LINKS.ar.map((l) => `<a href="${l.href}">${esc(l.label)}</a>`).join('');
  return `<div class="biz" data-business-footer>
  <p class="biz-name">${esc(businessHeading('ar'))}</p>
  <ul>${lines}</ul>
  <nav class="biz-links" aria-label="السياسات">${links}<button type="button" data-cookie-settings>${esc(COOKIE_SETTINGS_LABEL.ar)}</button></nav>
</div>`;
}

// The founder's words (the final texts' section 6, «شريط الكوكيز، الحالة الحالية»).
export const CONSENT_NOTICE_TEXT = 'نستخدم تخزيناً ضرورياً فقط لتشغيل الموقع: الدخول والإعدادات. لا نتتبّعك ولا نعرض إعلانات.';

/**
 * The storage notice of a static page: hidden in the HTML, shown by
 * /assets/consent.js on a first visit. (The pages that React draws use
 * src/components/public/ConsentBanner.tsx; both keep the choice under one key.)
 */
export function renderConsentNotice(): string {
  return `<div class="seen-consent" role="region" aria-label="إشعار التخزين في المتصفح" data-consent-banner hidden>
  <p>${CONSENT_NOTICE_TEXT}</p>
  <button type="button" data-consent-ok>تمام</button><a href="/cookies">التفاصيل</a>
</div>
<script src="/assets/consent.js" defer></script>`;
}

/** For the blog's and the site pages' stylesheet (their footer is dark). */
export const BUSINESS_BLOCK_CSS = `
.biz{grid-column:1/-1;border-top:1px solid rgba(255,255,255,.14);padding-top:16px;font-size:13px;line-height:1.9;text-align:center}
.biz p{margin:0}.biz-name{font-weight:800;color:#fff}
.biz ul{list-style:none;margin:6px 0 0;padding:0}
.biz-links{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:center;margin-top:8px}
.biz-links a,.biz-links button{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:#fff;text-decoration:underline;background:none;border:0;font:inherit;cursor:pointer}
.seen-consent{position:fixed;inset-inline:0;bottom:0;z-index:60;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;padding:12px 16px;background:#fff;color:#0E2A42;border-top:1px solid #d5dee6;box-shadow:0 -4px 16px rgba(14,42,66,.1);font-size:14px;font-weight:700;line-height:1.7}
.seen-consent[hidden]{display:none}
.seen-consent p{margin:0;max-width:62ch}
.seen-consent button{min-height:48px;padding:0 18px;border-radius:12px;border:2px solid #0E2A42;background:#fff;color:#0E2A42;font:inherit;font-weight:800;cursor:pointer}
.seen-consent a{color:#0F6E96;font-weight:800;text-decoration:underline}
@media print{.seen-consent{display:none}}
`;
