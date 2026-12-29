import { blogConfig } from '../../../content/blog.config';
import { SITE_ORIGIN } from '../siteOrigin';
import { FONT_FACES, SITE_CHROME_CSS } from '../../../src/site/siteChrome';

// Content is trusted (git-committed, not user-submitted at runtime), so
// this is a correctness fix, not an XSS one: an ASCII quote or `&` in a
// frontmatter title/description otherwise corrupts the HTML attribute or
// text node it's interpolated into. Safe for both text nodes and
// double-quoted attributes.
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Verbatim from seen-blog-reference/01_المدونة_من_الخارج.html lines 16-184
// (identical to 02_المقالة_من_الداخل.html lines 16-184 -- confirmed by diff,
// both reference files ship the same combined stylesheet for both page
// types, so no union/merge was needed).
export const STYLE_BLOCK = `${FONT_FACES}
:root{
  --ink:#0E2A42;--ink-2:#28445c;--paper:#F6F7F8;--white:#fff;--line:#DDE3E8;--gray:#5B6B79;
  --sky:#33C2F1;            /* على الحبر فقط */
  --cta:#0F6E96;--cta-hover:#0B5A7B;  /* للأزرار فقط */
  --tint:#EAF3F8;           /* خلفية الجواب المختصر */
  --r:14px;--r-sm:10px;--shadow:0 10px 30px rgba(14,42,66,.08);
  --h:'Tajawal',system-ui,sans-serif;--b:'IBM Plex Sans Arabic',system-ui,sans-serif;--ease:cubic-bezier(.16,1,.3,1)
}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:var(--b);color:var(--ink);background:var(--paper);font-size:18px;line-height:1.75;-webkit-font-smoothing:antialiased}
a{color:inherit}
h1,h2,h3{font-family:var(--h);font-weight:800;line-height:1.3}
img{display:block;max-width:100%}
.wrap{width:min(1180px,100% - 36px);margin-inline:auto}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
:focus-visible{outline:3px solid var(--sky);outline-offset:3px;border-radius:6px}
.eyebrow{font-size:15px;font-weight:600;color:var(--ink-2)}
.dot{width:4px;height:4px;border-radius:50%;background:#B8C3CC;display:inline-block}
svg{flex:none}

/* الأزرار */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 22px;border-radius:999px;font-family:var(--b);font-weight:700;font-size:17px;text-decoration:none;border:0;cursor:pointer;transition:background .2s,transform .2s var(--ease)}
.btn-cta{background:var(--cta);color:#fff}
.btn-cta:hover{background:var(--cta-hover);transform:translateY(-1px)}
.btn-ink{background:var(--ink);color:#fff}
.btn-ghost{background:#fff;color:var(--ink);border:1.5px solid var(--line)}
.btn-ghost:hover{border-color:var(--ink)}
.btn-ghost-l{background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.4)}
.btn-sm{min-height:42px;font-size:15px;padding:0 16px}

/* الهيدر */

/* المسطرة */
.ruler{height:20px;margin-top:36px;background:
 repeating-linear-gradient(to left,var(--ink) 0 1.5px,transparent 1.5px 100px) bottom/100% 20px no-repeat,
 repeating-linear-gradient(to left,var(--ink) 0 1px,transparent 1px 50px) bottom/100% 13px no-repeat,
 repeating-linear-gradient(to left,var(--ink) 0 1px,transparent 1px 10px) bottom/100% 7px no-repeat;opacity:.16}

/* ===== صفحة المدونة ===== */
.b-hero{padding:52px 0 0}
.b-hero h1{font-size:clamp(32px,5.2vw,52px);margin:8px 0 12px}
.b-hero .lead{font-size:clamp(17px,2vw,20px);color:var(--ink-2);max-width:36em}
.search{display:flex;gap:8px;margin-top:24px;max-width:620px;background:#fff;border:1.5px solid var(--line);border-radius:999px;padding:6px}
.search input{flex:1;border:0;font:inherit;font-size:17px;padding:0 14px;background:transparent;min-width:0}
.search input:focus{outline:none}
.chips{display:flex;gap:8px;overflow-x:auto;padding:22px 0 6px;scrollbar-width:none}
.chips::-webkit-scrollbar{display:none}
.chip{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:8px 14px;font:inherit;font-size:15px;color:var(--ink);cursor:pointer;text-decoration:none}
.chip.on{background:var(--ink);border-color:var(--ink);color:#fff}
.feat-row{display:grid;gap:18px;margin-top:22px}
@media(min-width:900px){.feat-row{grid-template-columns:1.5fr 1fr}}
.card{background:#fff;border:1px solid var(--line);border-radius:var(--r);transition:border-color .2s,box-shadow .2s}
.card:hover{border-color:#B9C6D0;box-shadow:var(--shadow)}
.card-link{display:flex;flex-direction:column;gap:10px;height:100%;padding:22px;text-decoration:none}
.card h3{font-size:21px}
.card p{color:var(--gray);font-size:16px;line-height:1.7;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.card-top{display:flex;align-items:center;gap:8px}
.pill-ic{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--paper);color:var(--ink)}
.cat{font-size:14px;font-weight:600;color:var(--ink-2)}
.meta{display:flex;align-items:center;gap:8px;margin-top:auto;font-size:14px;color:var(--gray)}
.card-big .card-link{padding:30px;justify-content:flex-end;min-height:300px;background:
 linear-gradient(transparent 60%,#fff 60%),repeating-linear-gradient(to left,#E6ECF0 0 1px,transparent 1px 22px);border-radius:var(--r)}
.card-big h3{font-size:clamp(24px,3vw,32px)}
.card-big .pill-ic{width:52px;height:52px;background:var(--ink);color:#fff}
.start{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px}
.start h2{font-size:22px;margin-bottom:10px}
.start ol{list-style:none}
.start li a{display:flex;gap:14px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line);text-decoration:none}
.start li:first-child a{border-top:0}
.start .num{font-family:var(--h);font-size:22px;color:var(--gray);min-width:22px}
.start b{display:block;font-size:17px;line-height:1.5}
.start small{color:var(--gray);font-size:14px}
.band{margin:44px 0}
.dark{background:var(--ink);color:#fff}
.band-in{display:flex;flex-wrap:wrap;gap:20px;align-items:center;justify-content:space-between;padding:34px 0}
.big-n{font-family:var(--h);font-size:clamp(44px,6vw,64px);color:var(--sky);line-height:1}
.band p{margin-top:8px;font-size:19px;max-width:30em}
.band .src{font-size:13px;color:#B9C7D3}
.sec-h h2{font-size:clamp(26px,3.4vw,34px);margin:6px 0 18px}
.grid{display:grid;gap:16px}
@media(min-width:700px){.grid{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1024px){.grid{grid-template-columns:repeat(3,1fr)}}
.more{text-align:center;margin:26px 0 10px}
.cta-panel{display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;align-items:center;background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:28px;margin:40px 0 56px}
.cta-panel h2{font-size:clamp(22px,3vw,28px);margin-bottom:6px}
.cta-panel p{color:var(--gray)}
.cta-actions{display:flex;gap:10px;flex-wrap:wrap}

/* ===== صفحة المقالة ===== */
.crumbs{display:flex;gap:8px;font-size:14px;color:var(--gray);padding-top:24px}
.crumbs a{text-decoration:none}
.art-h{max-width:820px;padding:18px 0 8px}
.cat-lg{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:600;background:#fff;border:1px solid var(--line);border-radius:999px;padding:4px 12px 4px 14px}
.art-h h1{font-size:clamp(30px,4.6vw,46px);margin:14px 0}
.byline{display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:15px;color:var(--gray)}
.byline span{display:inline-flex;align-items:center;gap:6px}
.summ{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:16px;font-size:14px;color:var(--gray)}
.summ a{border:1px solid var(--line);background:#fff;border-radius:999px;padding:4px 12px;text-decoration:none;color:var(--ink);font-weight:600}
.summ a:hover{border-color:var(--ink)}
.art-grid{display:grid;gap:28px;padding:24px 0 10px}
@media(min-width:1024px){.art-grid{grid-template-columns:230px minmax(0,1fr) 260px;align-items:start}}
.toc{position:relative}
@media(min-width:1024px){.toc,.side-cta{position:sticky;top:98px}}
.toc-box{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:6px 16px}
.toc-box summary{cursor:pointer;font-weight:700;padding:10px 0;list-style:none}
.toc-box summary::-webkit-details-marker{display:none}
.toc-box ol{list-style:none;padding-bottom:10px}
.toc-box li a{display:block;padding:6px 10px;border-inline-start:2px solid var(--line);font-size:15px;color:var(--gray);text-decoration:none;line-height:1.5}
.toc-box li a.cur{border-color:var(--ink);color:var(--ink);font-weight:600}
.prose{min-width:0;max-width:720px}
.prose section{scroll-margin-top:100px}
.prose h2{font-size:clamp(23px,3vw,29px);margin:38px 0 12px}
.prose p{margin:0 0 16px}
.prose ul{margin:0 0 16px;padding-inline-start:22px}
.prose li{margin-bottom:8px}
.prose strong{font-weight:700}
.quick{background:var(--tint);border-radius:var(--r);padding:20px 22px;border-inline-start:4px solid var(--ink)}
.q-label{display:block;font-family:var(--h);font-size:15px;color:var(--ink-2);margin-bottom:4px}
.quick p{margin:0;font-size:19px}
.art-h .answer{margin:0 0 16px}
.byline a{color:inherit;font-weight:700}
.cluster-link{margin:18px 0 0;padding:14px 18px;border:1px solid var(--line);border-radius:var(--r-sm);background:#fff;font-size:17px}
.cluster-link a{font-weight:700}
.tbl{overflow-x:auto;margin:6px 0 18px;border:1px solid var(--line);border-radius:var(--r-sm);background:#fff}
table{width:100%;border-collapse:collapse;font-size:16px;min-width:480px}
th{background:var(--paper);text-align:start;font-weight:700;padding:12px 14px;border-bottom:1px solid var(--line)}
td{padding:11px 14px;border-bottom:1px solid var(--line);vertical-align:top}
tr:last-child td{border-bottom:0}
.template{background:#fff;border:1.5px dashed #B9C6D0;border-radius:var(--r);padding:16px}
.template .tbl{border:0}
.template td{height:44px}
.print{margin-top:10px}
.inline-cta{display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;background:var(--ink);color:#fff;border-radius:var(--r);padding:24px;margin:34px 0}
.inline-cta h2{font-size:22px;margin:0 0 6px;color:#fff}
.inline-cta p{margin:0;color:#D7E1EA;max-width:32em}
.about{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:18px 20px;margin:10px 0 6px;font-size:16px}
.about b{font-family:var(--h);display:block;margin-bottom:4px}
.about p{margin:0;color:var(--ink-2)}
.faq details{background:#fff;border:1px solid var(--line);border-radius:var(--r-sm);margin-bottom:10px}
.faq summary{cursor:pointer;list-style:none;padding:16px 18px;font-weight:700;display:flex;justify-content:space-between;gap:12px}
.faq summary::-webkit-details-marker{display:none}
.faq summary::after{content:"+";color:var(--gray);font-size:22px;line-height:1;transition:transform .2s var(--ease)}
.faq details[open] summary::after{transform:rotate(45deg)}
.faq details p{padding:0 18px 16px;margin:0;color:var(--ink-2)}
.side-card{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px;display:flex;flex-direction:column;gap:10px}
.side-ic{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:14px;background:var(--paper)}
.side-card h3{font-size:20px}
.side-card p{color:var(--gray);font-size:16px}
.side-wa{display:inline-flex;gap:6px;align-items:center;justify-content:center;font-size:15px;color:var(--ink-2)}
@media(max-width:1023px){.side-cta{display:none}}
.related{padding:20px 0 50px}
.related h2{font-size:clamp(24px,3vw,30px);margin-bottom:16px}

/* الترويسة والتذييل: واحد لكل الموقع (src/site/siteChrome.ts) */
${SITE_CHROME_CSS.trim()}

/* زر الجوال الثابت */
.sticky-cta{position:fixed;inset-inline:0;bottom:0;z-index:30;display:flex;gap:10px;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.96);border-top:1px solid var(--line)}
.sticky-cta .btn-cta{flex:1}
/* Room under the footer for the phone's fixed button, where a page has it */
@media(max-width:1023px){body:has(.sticky-cta) .sc-foot{padding-bottom:110px}}
@media(min-width:1024px){.sticky-cta{display:none}}

@media (prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
@media print{body.print-tpl *{visibility:hidden}body.print-tpl #tpl,body.print-tpl #tpl *{visibility:visible}body.print-tpl #tpl{position:absolute;inset:0}body.print-tpl .print{display:none}}`;

// Verbatim from seen-blog-reference/01_المدونة_من_الخارج.html lines 638-652,
// CTA anchor text/href replaced with blogConfig, WhatsApp number replaced
// with blogConfig.whatsappNumber.
export function renderStickyMobileCta(): string {
  // blogConfig.whatsappNumber is an intentionally-empty "fill in later"
  // value (content/blog.config.ts) -- rendering the WhatsApp button
  // against it unconditionally produced a dead `https://wa.me/` link with
  // no number on every page until someone supplies it.
  const whatsappLink = blogConfig.whatsappNumber
    ? `<a class="btn btn-ghost" href="https://wa.me/${blogConfig.whatsappNumber}" aria-label="واتساب" data-track="whatsapp_sticky"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" /><path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" /></svg></a>`
    : '';
  return `<div class="sticky-cta"><a class="btn btn-cta" href="${blogConfig.ctaUrl}" data-track="cta_sticky">${blogConfig.ctaLabel}</a>${whatsappLink}</div>`;
}

// The click-tracking, chip-filter, TOC-scrollspy/print and search-page
// scripts (previously four separate inline <script> blocks) are now one
// external, same-origin file -- vercel.json's CSP ships
// `script-src 'self'` with no `unsafe-inline`, which silently blocked
// every inline <script> on every blog page in production. Every template
// includes this single tag once; scripts/build-blog.ts copies the source
// file to dist/blog/blog.js verbatim.
export const BLOG_CLIENT_SCRIPT_TAG = '<script src="/blog/blog.js" defer></script>';

// Loader tags for GA4/Snapchat/Meta -- external <script src>/<noscript>
// elements only, so nothing here needs CSP's script-src to allow inline
// script. The actual init calls (which DO need the real IDs) are baked at
// build time into dist/blog/blog-config.js by scripts/blog/analytics.ts,
// never inlined on the page. Returns '' per-provider when its id is unset.
export function renderAnalyticsLoaderTags(): string {
  const tags: string[] = [];
  if (blogConfig.ga4MeasurementId) {
    tags.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${blogConfig.ga4MeasurementId}"></script>`);
  }
  if (blogConfig.metaPixelId) {
    tags.push(`<noscript><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${blogConfig.metaPixelId}&ev=PageView&noscript=1" alt=""></noscript>`);
  }
  return tags.join('\n');
}

export function renderAnalyticsConfigScriptTag(): string {
  const anyConfigured = !!(blogConfig.ga4MeasurementId || blogConfig.snapchatPixelId || blogConfig.metaPixelId);
  return anyConfigured ? '<script src="/blog/blog-config.js" defer></script>' : '';
}

// Vercel sets VERCEL_ENV to 'production' only on the project's actual
// Production target -- every other deploy (a preview/branch deployment
// like staging, or a local/CI build with the var unset) must not read as
// production. Staging isn't the canonical copy of this content, so its
// build must never invite search engines to index it.
export function isProductionBuild(): boolean {
  return process.env.VERCEL_ENV === 'production';
}

export function renderRobotsMetaTag(): string {
  return isProductionBuild() ? '' : '<meta name="robots" content="noindex, nofollow">';
}

// Internal navigation links (header, chips nav, breadcrumbs, search form)
// must stay on whichever origin served this build -- a staging reader
// clicking the logo or a category chip should never get bounced to
// production. SEO-facing URLs (canonical, JSON-LD, sitemap, og:image)
// intentionally keep the opposite rule and stay pinned to the production
// domain regardless of build env; renderRobotsMetaTag/isProductionBuild
// above are what keep those non-production builds out of search results,
// so a fixed canonical target there doesn't cost anything.
export function getSiteUrl(): string {
  if (isProductionBuild()) return SITE_ORIGIN;
  return process.env.BLOG_SITE_URL || SITE_ORIGIN;
}

/**
 * The site's icons, the same lines as index.html (seen-search-appearance-
 * task.md): /favicon.ico first (where Bing and older browsers look), the SVG
 * for modern browsers, a 96px PNG for Google, the touch icon for iOS.
 */
export const ICON_LINKS = `<link rel="icon" href="/favicon.ico?v=2" sizes="48x48">
<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
<link rel="icon" href="/favicon-96x96.png?v=2" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2">
<meta name="theme-color" content="#0E2A42">`;

// Verbatim from seen-blog-reference/02_المقالة_من_الداخل.html lines 371-393,
// aria-label and CTA anchor text/href replaced with blogConfig. Only used by
// the article template -- hidden on mobile by its own `.side-cta` CSS
// (@media(max-width:1023px)) already in STYLE_BLOCK.
export function renderSideCta(): string {
  const whatsappLink = blogConfig.whatsappNumber
    ? `<a class="side-wa" href="https://wa.me/${blogConfig.whatsappNumber}" data-track="whatsapp_side"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" /><path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" /></svg> أو راسلنا واتساب</a>`
    : '';
  return `<aside class="side-cta" aria-label="${blogConfig.ctaLabel}">
    <div class="side-card">
      <span class="side-ic"><svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2"/><path d="M12 3v4"/><path d="M9 14h6"/><path d="M9 17h3"/><path d="M12 10.5h.01"/></svg></span>
      <h3>كل طلب بمرحلته وموعده</h3>
      <p>نوريك سين على طلباتك أونلاين، ونزورك إذا احتجت.</p>
      <a class="btn btn-cta" href="${blogConfig.ctaUrl}" data-track="cta_side">${blogConfig.ctaLabel}</a>
      ${whatsappLink}
    </div>
  </aside>`;
}
