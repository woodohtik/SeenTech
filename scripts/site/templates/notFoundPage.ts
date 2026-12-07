import { SIGNUP_URL } from '../../blog/siteOrigin';
import { BLOG_CLIENT_SCRIPT_TAG, FONTS_PRECONNECT, ICON_LINKS, renderSiteFooter, renderSiteHeader, STYLE_BLOCK } from '../../blog/templates/shared';
import { renderSiteLinks, SITE_STYLE } from './pageShell';

/**
 * dist/404.html (seen-seo-geo-final-gaps-task.md, phase 1): what an address
 * that is neither a file nor one of the app's gets, with status 404 -- Vercel
 * serves the file of this name for it, and the local server does the same
 * (src/server/missingFile.ts). The site pages' look: their header, footer and
 * CSS, the way home, «ابدأ الآن», and the site's pages.
 *
 * It is served under any address, so every link in it starts at the site's
 * root. And it is never indexed, on production too: its robots tag is its own,
 * not the build's.
 */
export function renderNotFoundPage(): string {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${ICON_LINKS}
<title>الصفحة غير موجودة | سين</title>
<meta name="robots" content="noindex">
${FONTS_PRECONNECT}
<style>${STYLE_BLOCK}
${SITE_STYLE}
.not-found .art-h{padding-block:48px 24px}
.not-found .actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:8px}</style>
</head>
<body data-site-page="not-found">
${renderSiteHeader('site')}
<main class="art site-page not-found">
<div class="wrap">
  <header class="art-h">
    <h1>الصفحة اللي تدورها مو موجودة</h1>
    <p class="lede">يمكن الرابط انكتب غلط، أو الصفحة انتقلت لمكان ثاني.</p>
    <p class="actions"><a class="btn btn-ink" href="/">الرئيسية</a><a class="btn btn-cta" href="${SIGNUP_URL}" data-track="cta_404">ابدأ الآن</a></p>
  </header>
</div>
</main>
${renderSiteLinks('/')}
${renderSiteFooter()}
${BLOG_CLIENT_SCRIPT_TAG}
</body>
</html>`;
}
