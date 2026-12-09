// Who is behind Seen, written into the static pages at build time from the same
// file the app reads (src/constants/businessInfo.ts) -- never typed into a
// template by hand (seen-trust-compliance-task.md, phase 1). With it: the four
// policies, «إعدادات الكوكيز», and the storage notice of decision 17.
import { BUSINESS_INFO, type SocialProfile } from '../../../src/constants/businessInfo';
import { businessHeading, businessLines, COOKIE_SETTINGS_LABEL, LEGAL_LINKS } from '../../../src/constants/businessLines';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The drawing of an account, by its key in businessInfo.ts (24 by 24, one colour). An account with none shows its name. */
const SOCIAL_ICONS: Record<string, string> = {
  x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
};

/**
 * Seen's official accounts under a static page (seen-geo-visibility-task.md,
 * phase 1 item 6): the same list as the structured data's sameAs, each marked
 * rel="me" so an engine reads it as the company's own. No account, no row.
 */
export function renderSocialLinks(profiles: readonly SocialProfile[] = BUSINESS_INFO.socialProfiles): string {
  if (profiles.length === 0) return '';
  const links = profiles.map((p) => {
    const icon = SOCIAL_ICONS[p.key];
    const inside = icon ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="${icon}"/></svg>` : esc(p.name);
    return `<a href="${esc(p.url)}" target="_blank" rel="me noopener" aria-label="سين في ${esc(p.name)}">${inside}</a>`;
  }).join('');
  return `<nav class="biz-social" aria-label="حسابات سين الرسمية">${links}</nav>`;
}

/** The business's lines and the policies' links, for a static page's footer (Arabic: the static pages are). */
export function renderBusinessBlock(info: { socialProfiles: readonly SocialProfile[] } = BUSINESS_INFO): string {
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
  ${renderSocialLinks(info.socialProfiles)}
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
.biz-social{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:8px}
.biz-social a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 10px;border-radius:12px;color:#fff;text-decoration:none;font-weight:800}
.biz-social a:hover,.biz-social a:focus-visible{background:rgba(255,255,255,.12)}
.biz-links{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:center;margin-top:8px}
.biz-links a,.biz-links button{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:#fff;text-decoration:underline;background:none;border:0;font:inherit;cursor:pointer}
.seen-consent{position:fixed;inset-inline:0;bottom:0;z-index:60;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;padding:12px 16px;background:#fff;color:#0E2A42;border-top:1px solid #d5dee6;box-shadow:0 -4px 16px rgba(14,42,66,.1);font-size:14px;font-weight:700;line-height:1.7}
.seen-consent[hidden]{display:none}
.seen-consent p{margin:0;max-width:62ch}
.seen-consent button{min-height:48px;padding:0 18px;border-radius:12px;border:2px solid #0E2A42;background:#fff;color:#0E2A42;font:inherit;font-weight:800;cursor:pointer}
.seen-consent a{color:#0F6E96;font-weight:800;text-decoration:underline}
@media print{.seen-consent{display:none}}
`;
