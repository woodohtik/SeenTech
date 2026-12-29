// Who is behind Seen, written into the static pages at build time from the same
// file the app reads (src/constants/businessInfo.ts) -- never typed into a
// template by hand (seen-trust-compliance-task.md, phase 1). With it: the four
// policies, «إعدادات الكوكيز», and the storage notice of decision 17.
import { BUSINESS_INFO, type BusinessLang, type SocialProfile } from '../../../src/constants/businessInfo';
import { businessHeading, businessLines, COOKIE_SETTINGS_LABEL, LEGAL_LINKS } from '../../../src/constants/businessLines';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The drawing of an account, by its key in businessInfo.ts (24 by 24, one colour). An account with none shows its name. */
const SOCIAL_ICONS: Record<string, string> = {
  // LinkedIn's mark (Simple Icons, CC0).
  linkedin: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z',
  x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
};

/**
 * Seen's official accounts under a static page (seen-geo-visibility-task.md,
 * phase 1 item 6): the same list as the structured data's sameAs, each marked
 * rel="me" so an engine reads it as the company's own. No account, no row.
 */
export function renderSocialLinks(profiles: readonly SocialProfile[] = BUSINESS_INFO.socialProfiles, lang: BusinessLang = 'ar'): string {
  if (profiles.length === 0) return '';
  const links = profiles.map((p) => {
    const icon = SOCIAL_ICONS[p.key];
    const inside = icon ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="${icon}"/></svg>` : esc(p.name);
    return `<a href="${esc(p.url)}" target="_blank" rel="me noopener" aria-label="${esc(NAV_NAMES[lang].on(p.name))}">${inside}</a>`;
  }).join('');
  return `<nav class="biz-social" aria-label="${NAV_NAMES[lang].social}">${links}</nav>`;
}

/** «حسابات سين الرسمية» and «السياسات», by language. */
const NAV_NAMES: Record<BusinessLang, { social: string; policies: string; on: (name: string) => string }> = {
  ar: { social: 'حسابات سين الرسمية', policies: 'السياسات', on: (n) => `سين في ${n}` },
  en: { social: "Seen's official accounts", policies: 'Policies', on: (n) => `Seen on ${n}` },
  ur: { social: 'سین کے سرکاری اکاؤنٹس', policies: 'پالیسیاں', on: (n) => `${n} پر سین` },
};

/** A static page's link to a WhatsApp number (it has no script to open WhatsApp with). The app opens it through utils/whatsapp.ts. */
export function staticWhatsAppHref(number: string): string {
  return `https://wa.me/${number}`;
}

/**
 * The business's lines and the policies' links, for the site's footer (src/site/siteChrome.ts): the same
 * lines as BusinessFooter.tsx, in the page's language (the policies' pages are in three).
 */
export function renderBusinessBlock(info: { socialProfiles: readonly SocialProfile[] } = BUSINESS_INFO, lang: BusinessLang = 'ar'): string {
  const lines = businessLines(lang).map((l) => {
    // A static page has no script to open WhatsApp with: a plain link to the support number.
    const href = l.whatsapp ? staticWhatsAppHref(l.whatsapp) : l.href;
    const value = href
      ? `<a href="${esc(href)}"${l.ltr ? ' dir="ltr"' : ''}${l.whatsapp ? ' data-whatsapp' : ''}>${esc(l.value)}</a>`
      : `<span${l.ltr ? ' dir="ltr"' : ''}>${esc(l.value)}</span>`;
    return `<li><b>${esc(l.label)}:</b> ${value}</li>`;
  }).join('');
  const links = LEGAL_LINKS[lang].map((l) => `<a href="${l.href}">${esc(l.label)}</a>`).join('');
  return `<div class="biz" data-business-footer>
  <p class="biz-name">${esc(businessHeading(lang))}</p>
  <ul>${lines}</ul>
  ${renderSocialLinks(info.socialProfiles, lang)}
  <nav class="biz-links" aria-label="${NAV_NAMES[lang].policies}">${links}<button type="button" data-cookie-settings>${esc(COOKIE_SETTINGS_LABEL[lang])}</button></nav>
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

/** The storage notice's CSS, for a static page (the footer's own is in src/site/siteChrome.ts). */
export const CONSENT_NOTICE_CSS = `
.seen-consent{position:fixed;inset-inline:0;bottom:0;z-index:60;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;padding:12px 16px;background:#fff;color:#0E2A42;border-top:1px solid #d5dee6;box-shadow:0 -4px 16px rgba(14,42,66,.1);font-size:14px;font-weight:700;line-height:1.7}
.seen-consent[hidden]{display:none}
.seen-consent p{margin:0;max-width:62ch}
.seen-consent button{min-height:48px;padding:0 18px;border-radius:12px;border:2px solid #0E2A42;background:#fff;color:#0E2A42;font:inherit;font-weight:800;cursor:pointer}
.seen-consent a{color:#0F6E96;font-weight:800;text-decoration:underline}
@media print{.seen-consent{display:none}}
`;
