// The site's one header and one footer (seen-site-chrome-unify-task.md, phase 1).
// The home page's own top bar and dark footer, as they were, written once here and
// used by every page of the site: the home page, the blog, the activity pages, the
// price and «عن سين», 404, and the four policies (React draws those, from the same
// strings: src/components/public/SiteChrome.tsx). Plain TypeScript, no DOM and no
// library, so the static build and the app both import it. The menu button works
// through /assets/site-nav.js (no script in the page: the CSP is script-src 'self').
import { blogConfig } from '../../content/blog.config';
import { SITE_PAGES } from '../../scripts/site/clusterLinks';
import { renderBusinessBlock, renderConsentNotice, staticWhatsAppHref, CONSENT_NOTICE_CSS } from '../../scripts/site/templates/businessBlock';

export type SiteLang = 'ar' | 'en' | 'ur';
/** The open page's tab: «المدونة» on the blog, «لمن سين» on an activity's page; the others mark none. */
export type SiteCurrent = 'home' | 'blog' | 'activity' | 'legal' | 'other';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The logo, as the home page has it (the same file on every page). */
export const SITE_LOGO = '/assets/logo-with-text.png';

const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const GIFT = svg('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>');
const USER = svg('<circle cx="12" cy="8" r="3.4"/><path d="M5.5 20c0-3.7 3-5.7 6.5-5.7s6.5 2 6.5 5.7"/>');

type Tab = 'problem' | 'solution' | 'industries' | 'how' | 'pricing' | 'faq' | 'blog';
/** The Arabic words are the home page's own; English and Urdu are for the policies' pages. */
const WORDS: Record<SiteLang, {
  tabs: Record<Tab, string>; main: string; home: string; partners: string; login: string; menu: string;
  links: string; pages: string; whatsapp: string; copy: string; logo: string;
}> = {
  ar: {
    tabs: { problem: 'المشكلة', solution: 'الحل', industries: 'لمن سين', how: 'كيف نبدأ', pricing: 'السعر', faq: 'أسئلة', blog: 'المدونة' },
    main: 'الرئيسية', home: 'سين، الصفحة الرئيسية', partners: 'برنامج الشركاء', login: 'تسجيل الدخول', menu: 'القائمة',
    links: 'روابط سين', pages: 'صفحات سين', whatsapp: 'تواصل عبر واتساب', copy: '© 2026 سين', logo: 'سين',
  },
  en: {
    tabs: { problem: 'The problem', solution: 'The solution', industries: 'Who it is for', how: 'Getting started', pricing: 'Price', faq: 'Questions', blog: 'Blog' },
    main: 'Main', home: 'Seen, home page', partners: 'Partner program', login: 'Sign in', menu: 'Menu',
    links: 'Seen links', pages: 'Seen pages', whatsapp: 'Contact us on WhatsApp', copy: '© 2026 Seen', logo: 'Seen',
  },
  ur: {
    tabs: { problem: 'مسئلہ', solution: 'حل', industries: 'سین کس کے لیے', how: 'آغاز کیسے کریں', pricing: 'قیمت', faq: 'سوالات', blog: 'بلاگ' },
    main: 'مرکزی', home: 'سین، مرکزی صفحہ', partners: 'پارٹنر پروگرام', login: 'سائن ان', menu: 'مینو',
    links: 'سین کے روابط', pages: 'سین کے صفحات', whatsapp: 'واٹس ایپ پر رابطہ کریں', copy: '© 2026 سین', logo: 'سین',
  },
};

/** The site's own pages' names in the footer (the pages are Arabic; their names are given in the reader's language). */
const PAGE_NAMES: Record<Exclude<SiteLang, 'ar'>, Record<string, string>> = {
  en: { mens: "Men's tailoring software", zatca: 'ZATCA invoices for a tailor', riyadh: 'Tailor software in Riyadh', jeddah: 'Tailor software in Jeddah', womens: "Women's workshop system", readyMade: 'Ready-made clothing shop software', pricing: 'Prices', about: 'About Seen' },
  ur: { mens: 'مردانہ درزی سافٹ ویئر', zatca: 'درزی کے لیے زاتکا انوائس', riyadh: 'ریاض میں درزی سافٹ ویئر', jeddah: 'جدہ میں درزی سافٹ ویئر', womens: 'خواتین کی ورکشاپ کا نظام', readyMade: 'ریڈی میڈ کپڑوں کی دکان کا سافٹ ویئر', pricing: 'قیمتیں', about: 'سین کے بارے میں' },
};

const TABS: Tab[] = ['problem', 'solution', 'industries', 'how', 'pricing', 'faq', 'blog'];
const CURRENT_TAB: Partial<Record<SiteCurrent, Tab>> = { blog: 'blog', activity: 'industries' };
const dirOf = (lang: SiteLang) => (lang === 'en' ? 'ltr' : 'rtl');
/** On the home page a section is `#x`; elsewhere `/#x`. The blog is a page of its own (a real page load from the home page). */
const section = (id: string, onHome: boolean) => (onHome ? `#${id}` : `/#${id}`);

export interface SiteHeaderOptions { current: SiteCurrent; onHome?: boolean; lang?: SiteLang }

/** The top bar: the logo, the seven tabs, the gift (the partner program), «تسجيل الدخول», and the phone's menu button. */
export function renderSiteHeader({ current, onHome = false, lang = 'ar' }: SiteHeaderOptions): string {
  const w = WORDS[lang];
  const mark = CURRENT_TAB[current];
  const tabs = TABS.map((tab) => {
    const href = tab === 'blog' ? '/blog/' : section(tab, onHome);
    const page = tab === 'blog' && onHome ? ' data-page' : '';
    return `<a href="${href}"${page}${tab === mark ? ' aria-current="page"' : ''}>${esc(w.tabs[tab])}</a>`;
  }).join('');
  const lang_ = lang === 'ar' ? '' : ` lang="${lang}"`;
  return `<header class="sc-head" data-site-header dir="${dirOf(lang)}"${lang_}>
  <div class="sc-wrap"><nav class="sc-nav" aria-label="${esc(w.main)}">
    <a class="sc-logo" href="${onHome ? '#top' : '/'}" aria-label="${esc(w.home)}"><img src="${SITE_LOGO}" alt="${esc(w.logo)}" width="57" height="56"${onHome ? ' loading="lazy"' : ''}></a>
    <div class="sc-links">${tabs}</div>
    <div class="sc-cta">
      <a href="/partner/login" class="sc-btn sc-partner" aria-label="${esc(w.partners)}" title="${esc(w.partners)}">${GIFT}</a>
      <a href="/login" class="sc-btn sc-login">${USER} <span>${esc(w.login)}</span></a>
      <button class="sc-burger" type="button" data-sc-burger aria-label="${esc(w.menu)}" aria-expanded="false"><span></span><span></span><span></span></button>
    </div>
  </nav></div>
</header>`;
}

export interface SiteFooterOptions {
  onHome?: boolean; lang?: SiteLang;
  /**
   * A static page (the blog, the site's pages, 404): the storage notice (/assets/consent.js) and the menu's
   * script follow the footer. The app's pages (the home page, the policies) have both already: false.
   */
  staticPage?: boolean;
}

/** The menu's script, for a static page (the app's index.html loads it in its head). */
export const SITE_NAV_SCRIPT = '<script src="/assets/site-nav.js" defer></script>';

/** The dark footer: the white logo, the sections, the site's pages, who is behind Seen and the policies, then ©. */
export function renderSiteFooter({ onHome = false, lang = 'ar', staticPage = !onHome }: SiteFooterOptions = {}): string {
  const w = WORDS[lang];
  const page = onHome ? ' data-page' : '';
  // The site publishes no WhatsApp number yet (content/blog.config.ts): until it does, the link asks through the home page's form.
  const whatsapp = blogConfig.whatsappNumber ? staticWhatsAppHref(blogConfig.whatsappNumber) : section('demo', onHome);
  const links = (['solution', 'industries', 'pricing', 'faq'] as const).map((id) => `<a href="${section(id, onHome)}">${esc(w.tabs[id])}</a>`).join('')
    + `<a href="/blog/"${page}>${esc(w.tabs.blog)}</a><a href="/partner/login">${esc(w.partners)}</a><a href="${whatsapp}">${esc(w.whatsapp)}</a>`;
  const pages = (Object.entries(SITE_PAGES) as Array<[string, { path: string; name: string; kind: string }]>)
    .filter(([, p]) => p.kind !== 'home')
    .map(([key, p]) => `<a href="${p.path}"${page}>${esc(lang === 'ar' ? p.name : PAGE_NAMES[lang][key] ?? p.name)}</a>`).join('');
  const lang_ = lang === 'ar' ? '' : ` lang="${lang}"`;
  return `<footer class="sc-foot" data-site-footer dir="${dirOf(lang)}"${lang_}>
  <div class="sc-wrap">
    <div class="sc-foot-top">
      <a class="sc-logo" href="${onHome ? '#top' : '/'}"><img src="${SITE_LOGO}" alt="${esc(w.logo)}" width="57" height="56" loading="lazy"></a>
      <nav class="sc-foot-links" aria-label="${esc(w.links)}">${links}</nav>
    </div>
    <nav class="sc-foot-pages" aria-label="${esc(w.pages)}">${pages}</nav>
    ${renderBusinessBlock(undefined, lang)}
    <p class="sc-copy">${esc(w.copy)}</p>
  </div>
</footer>${staticPage ? `\n${renderConsentNotice()}\n${SITE_NAV_SCRIPT}` : ''}`;
}

const FACES: Array<[string, string, number]> = [['Tajawal', 'Tajawal-Bold', 700], ['Tajawal', 'Tajawal-ExtraBold', 800], ['Tajawal', 'Tajawal-Black', 900],
  ['IBM Plex Sans Arabic', 'IBMPlexSansArabic-Regular', 400], ['IBM Plex Sans Arabic', 'IBMPlexSansArabic-Medium', 500], ['IBM Plex Sans Arabic', 'IBMPlexSansArabic-SemiBold', 600]];
/** The site's fonts, from its own files (decision 5: nothing from Google Fonts). */
export const FONT_FACES = FACES.map(([family, file, weight]) => `@font-face{font-family:"${family}";src:url("/fonts/${file}.woff2") format("woff2");font-weight:${weight};font-display:swap}`).join('');

const INK = '#0E2A42';
const LINE = '#e3eaf1';
/**
 * The header's and footer's CSS: the home page's rules (landingCss.ts) under `sc-`
 * names, in pixels (the home page's rem at 16px), with their own font and colours,
 * so the blog's stylesheet, the app's and the home page's leave them as they are.
 */
export const SITE_CHROME_CSS = `
.sc-head,.sc-foot{font-family:'IBM Plex Sans Arabic','Tajawal',system-ui,sans-serif;font-size:16px;line-height:1.75;-webkit-font-smoothing:antialiased;text-align:start}
.sc-head *,.sc-foot *{box-sizing:border-box;margin:0;padding:0}
.sc-head a,.sc-foot a{color:inherit;text-decoration:none}.sc-head img,.sc-foot img{max-width:100%;display:block}
.sc-wrap{max-width:1180px;margin:0 auto;padding:0 22px}
.sc-head{position:sticky;top:0;z-index:60;background:rgba(255,255,255,.88);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid ${LINE};color:${INK}}
.sc-nav{display:flex;align-items:center;justify-content:space-between;height:74px}
.sc-logo{display:inline-flex;align-items:center;line-height:1}
.sc-logo img{height:56px;width:auto}
.sc-links{display:flex;gap:24px;align-items:center}
.sc-links a{color:${INK};font-weight:500;font-size:15.52px;opacity:.85;display:inline-flex;align-items:center;min-height:44px;position:relative}
.sc-links a:hover{opacity:1;color:#005E83}
.sc-links a[aria-current]{opacity:1;color:#005E83;font-weight:600}
.sc-links a[aria-current]::after{content:"";position:absolute;inset-inline:0;bottom:6px;height:2px;border-radius:2px;background:#0F6E96}
.sc-cta{display:flex;align-items:center;gap:12px}
.sc-btn{background:#fff;color:${INK};border:1px solid ${LINE};padding:9px 18px;font-size:15.2px;border-radius:999px;display:inline-flex;gap:7px;align-items:center;font-family:'Tajawal','IBM Plex Sans Arabic',sans-serif;font-weight:700;cursor:pointer;min-height:44px;line-height:1.75}
.sc-btn:hover{border-color:#0F6E96;color:#005E83}
.sc-head .sc-partner{width:44px;height:44px;padding:0;justify-content:center}
.sc-burger{display:none;background:none;border:0;cursor:pointer;width:44px;height:44px;padding:0;color:${INK}}
.sc-burger span{display:block;width:22px;height:2px;background:${INK};margin:5px auto}
.sc-foot{background:#08202f;color:#9fc2da;padding:46px 0 30px}
.sc-foot-top{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;align-items:center}
.sc-foot-top a{opacity:.85}.sc-foot-top a:hover{opacity:1;color:#fff}
.sc-foot-top .sc-logo img{filter:brightness(0) invert(1)}
.sc-foot-links{display:flex;gap:10px 22px;flex-wrap:wrap}
.sc-foot-pages{display:flex;flex-wrap:wrap;gap:8px 20px;justify-content:center;padding:18px 0;border-top:1px solid rgba(255,255,255,.1);margin-top:18px}
.sc-foot-pages a{color:#9fc2da;font-size:14.08px}.sc-foot-pages a:hover{color:#fff}
.sc-foot .biz{border-top:1px solid rgba(255,255,255,.1);margin-top:18px;padding-top:18px;font-size:13.44px;line-height:1.9;text-align:center;color:#9fc2da}
.sc-foot .biz-name{font-weight:800;color:#fff}
.sc-foot .biz ul{list-style:none;margin:6px 0 0;padding:0}
.sc-foot .biz a{color:#fff}
.sc-foot .biz ul a{display:inline-block;padding:10px 2px;margin:-10px 0}
.sc-foot .biz-social{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:8px}
.sc-foot .biz-social a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 10px;border-radius:12px;color:#fff;text-decoration:none;font-weight:800}
.sc-foot .biz-social a:hover,.sc-foot .biz-social a:focus-visible{background:rgba(255,255,255,.12)}
.sc-foot .biz-links{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:center;margin-top:8px}
.sc-foot .biz-links a,.sc-foot .biz-links button{display:inline-flex;align-items:center;min-height:44px;padding:0 4px;color:#fff;text-decoration:underline;background:none;border:0;font:inherit;cursor:pointer}
.sc-copy{margin-top:26px;padding-top:20px;border-top:1px solid rgba(255,255,255,.1);font-size:13.44px;text-align:center;color:#6f93ac}
@media(max-width:980px){
  .sc-links{display:none}.sc-burger{display:block}
  .sc-nav.open .sc-links{display:flex;position:absolute;inset-inline:0;top:74px;flex-direction:column;align-items:stretch;background:#fff;padding:10px 22px 14px;border-bottom:1px solid ${LINE};gap:0}
  .sc-nav.open .sc-links a[aria-current]::after{display:none}
}
@media(max-width:640px){.sc-foot-top{justify-content:center}.sc-foot-links{justify-content:center}}
@media print{.sc-head,.sc-foot{display:none}}
${CONSENT_NOTICE_CSS.trim()}`;
