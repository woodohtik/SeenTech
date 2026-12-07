import { SIGNUP_URL, SITE_ORIGIN } from '../../blog/siteOrigin';
import {
  BLOG_CLIENT_SCRIPT_TAG, escapeHtml, FONTS_PRECONNECT, ICON_LINKS, renderRobotsMetaTag, renderSiteFooter, renderSiteHeader, STYLE_BLOCK,
} from '../../blog/templates/shared';
import { renderRelatedCard } from '../../blog/templates/articlePage';
import type { LoadedArticle } from '../../blog/frontmatter';
import { SITE_PAGES, type SitePageKey } from '../clusterLinks';
import { buildBreadcrumbJsonLd, buildPageExtraJsonLd, buildSiteFaqJsonLd, jsonLdTag } from '../jsonLd';
import type { SitePageContent } from '../pageContent';

/**
 * What the two page templates share (seen-seo-home-landing-pages-task.md,
 * phase 2): the blog's header, footer and CSS, one H1, the sections, the
 * questions, the related articles, canonical, Open Graph and JSON-LD.
 */
export interface RenderedSitePage {
  key: SitePageKey;
  page: SitePageContent;
  introHtml: string;
  sections: Array<{ id: string; heading: string; html: string }>;
  faq: Array<{ q: string; aHtml: string; cta: boolean }>;
  related: LoadedArticle[];
  /** The home page only (scripts/site/homeContent.ts): its fields that are Markdown, as HTML. */
  home?: RenderedHome;
}

/** A point of a section: its title (it may be a link) and its text. */
export interface RenderedItem { titleHtml: string; textHtml: string }
export interface RenderedHome {
  heroNoteHtml: string;
  /** The points of the body's first three sections, in their order. */
  items: RenderedItem[][];
  /** The fourth section's paragraph, without its wrapping <p>. */
  priceLeadHtml: string;
}

/** Added to the blog's CSS: what only these pages have. */
export const SITE_STYLE = `.site-page .lede{font-size:20px;color:var(--ink-2);max-width:40em;margin:0 0 20px}
.site-page .prose section{margin:34px 0}
.site-page .prose h2{font-size:clamp(22px,3vw,28px);margin:0 0 12px}
.site-page .prose a{color:var(--cta);font-weight:600}
.site-page .prose .btn-cta{color:#fff}
.site-page .prose a[href^="https://x.com/"]{direction:ltr;unicode-bidi:isolate;display:inline-block}
.site-page .faq details p{padding:0 18px 16px}
.site-source{font-size:15px;color:var(--gray)}
.site-form{background:#fff;border:1px solid var(--line);border-radius:var(--r);padding:22px;max-width:520px}
.site-form .field{margin-bottom:14px}
.site-form label{display:block;font-weight:700;font-size:16px;margin-bottom:6px}
.site-form input,.site-form select{width:100%;min-height:48px;border:1.5px solid var(--line);border-radius:var(--r-sm);padding:0 14px;font:inherit;font-size:16px;background:#fff;color:var(--ink)}
.site-form .err{display:none;color:#b42318;font-size:14px;margin-top:4px}
.site-form .field.invalid .err{display:block}
.site-form .field.invalid input,.site-form .field.invalid select{border-color:#b42318}
.site-form .btn{width:100%;border:0;cursor:pointer}
.site-form .btn[disabled]{opacity:.7;cursor:progress}
.site-form .form-note{font-size:14px;color:var(--gray);margin-top:12px}
.site-form .lead-trap{position:absolute;width:1px;height:1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);opacity:0;pointer-events:none}
.site-form .lead-error{color:#b42318;font-size:15px;margin:0 0 10px}
.site-form .success{display:none;font-weight:700;font-size:18px;padding:10px 0}
.site-form .success.show{display:block}
.site-links{border-top:1px solid var(--line);margin-top:40px;padding:22px 0}
.site-links ul{list-style:none;display:flex;flex-wrap:wrap;gap:8px 22px;font-size:16px}
.site-links a{text-decoration:none;color:var(--ink-2)}
.site-links a:hover{text-decoration:underline}`;

/** Links to the site's other pages and the blog (every page's footer). */
export function renderSiteLinks(currentPath: string): string {
  const items = Object.values(SITE_PAGES)
    .filter((p) => p.path !== currentPath)
    .map((p) => `<li><a href="${p.path}">${p.kind === 'home' ? 'الرئيسية' : escapeHtml(p.name)}</a></li>`);
  return `<nav class="wrap site-links" aria-label="صفحات سين"><ul>${items.join('')}<li><a href="/blog/">المدونة</a></li></ul></nav>`;
}

export function renderFaqSection(faq: RenderedSitePage['faq']): string {
  const items = faq.map((f) => {
    const button = f.cta ? `<p><a class="btn btn-cta btn-sm" href="${SIGNUP_URL}" data-track="cta_faq">ابدأ الآن</a></p>` : '';
    return `<details><summary>${escapeHtml(f.q)}</summary><p>${f.aHtml}</p>${button}</details>`;
  });
  return `<section id="faq" aria-labelledby="faq-h"><h2 id="faq-h">أسئلة شائعة</h2><div class="faq">${items.join('')}</div></section>`;
}

export function renderSiteShell(r: RenderedSitePage, parts: { headerButton: string; middle: string; scripts?: string }): string {
  const { page } = r;
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const canonical = `${SITE_ORIGIN}${page.path}`;
  const ogImage = `${SITE_ORIGIN}/site-og/${r.key}.png`;
  const sections = r.sections.map((s) => `<section aria-labelledby="${s.id}"><h2 id="${s.id}">${escapeHtml(s.heading)}</h2>${s.html}</section>`).join('\n');
  const source = page.source
    ? `<p class="site-source">المصدر: <a href="${escapeHtml(page.source.url)}" rel="noopener" target="_blank">${escapeHtml(page.source.label)}</a></p>`
    : '';
  const related = r.related.length > 0
    ? `<section class="wrap related" aria-labelledby="rel-h"><h2 id="rel-h">مقالات قريبة</h2><div class="grid">${r.related.map(renderRelatedCard).join('')}</div></section>`
    : '';
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${ICON_LINKS}
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="سين">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImage}">
<meta property="og:locale" content="ar_SA">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${ogImage}">
${renderRobotsMetaTag()}
${FONTS_PRECONNECT}
<style>${STYLE_BLOCK}
${SITE_STYLE}</style>
${jsonLdTag(buildBreadcrumbJsonLd(SITE_PAGES[r.key].name, page.path))}
${[buildSiteFaqJsonLd(page.faq), ...buildPageExtraJsonLd(r.key)].map(jsonLdTag).join('\n')}
</head>
<body data-site-page="${page.kind}">
${renderSiteHeader('site')}
<main class="art site-page">
<div class="wrap">
  <nav class="crumbs" aria-label="مسار الصفحة"><a href="/">الرئيسية</a><span>/</span><span>${escapeHtml(SITE_PAGES[r.key].name)}</span></nav>
  <header class="art-h">
    <h1>${escapeHtml(page.h1)}</h1>
    <p class="lede">${r.introHtml}</p>
    ${parts.headerButton}
  </header>
</div>
<div class="wrap">
  <article class="prose">
    ${sections}
    ${parts.middle}
    ${renderFaqSection(r.faq)}
    ${source}
  </article>
</div>
${related}
</main>
${renderSiteLinks(page.path)}
${renderSiteFooter()}
${BLOG_CLIENT_SCRIPT_TAG}
${parts.scripts ?? ''}
</body>
</html>`;
}
