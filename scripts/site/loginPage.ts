import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SITE_ORIGIN } from '../blog/siteOrigin';
import { escapeHtml } from '../blog/templates/shared';

/**
 * The page /login answers with (seen-geo-visibility-task.md, phase 1 item 5).
 * /login is one of the app's addresses, so it was answered with index.html --
 * the home page's title, description, structured data and content. A search
 * engine's report read it as a page with no description and no H1 of its own.
 *
 * It is the same app page with its own head and, in #root, the words the login
 * screen greets with as its one H1. The app starts on it exactly as on
 * index.html. The home page's content is still in the file, put away in the
 * <template> the app itself keeps it in while the app shows
 * (src/landing/landingGate.ts): whoever opens /login and then goes to "/"
 * without a reload still gets the home page. It is not one of the site's
 * pages: no sitemap entry, no link from the footer.
 */
export const LOGIN_PAGE = {
  path: '/login',
  /** The file in dist/: vercel.json rewrites /login to it, the local server sends it (src/server/missingFile.ts). */
  file: 'login.html',
  title: 'تسجيل الدخول | سين',
  description: 'دخول أصحاب المحلات وموظفينهم إلى نظام سين لإدارة محلات الخياطة',
  /** src/i18n/locales/ar.json login.welcome_back; loginPage.test.ts holds the two together. */
  h1: 'مرحباً بك مجدداً',
} as const;

const LANDING_OPEN = '<div id="seen-landing"';
/** landingGate.ts's STORE_ID; loginPage.test.ts runs the gate on this page to hold the two together. */
const LANDING_STORE_ID = 'seen-landing-store';
/** index.html hides all of #root but the home page until the app is marked; without JavaScript this greeting is what shows. */
const NO_SCRIPT_STYLE = '<style>html:not([data-app]) #root>#seen-login-static{display:block;max-width:34rem;margin:20vh auto 0;padding:0 24px;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center}</style>';

function swap(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html: ${String(pattern)} is missing, the login page cannot be written from it`);
  return html.replace(pattern, () => value);
}

/** index.html (the home page already written into it) as the page for /login. */
export function loginShell(indexHtml: string): string {
  const title = escapeHtml(LOGIN_PAGE.title);
  const description = escapeHtml(LOGIN_PAGE.description);
  const address = `${SITE_ORIGIN}${LOGIN_PAGE.path}`;
  // The home page's own title, already escaped: the app puts it back when the home page shows again.
  const homeTitle = /<title>([^<]*)<\/title>/.exec(indexHtml)?.[1] ?? '';
  let html = swap(indexHtml, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
  html = swap(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${description}" />`);
  html = swap(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title}" />`);
  html = swap(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${description}" />`);
  html = swap(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${address}" />`);
  html = swap(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${address}" />`);
  // The home page's Organization, SoftwareApplication and FAQPage are not this page's.
  html = html.replace(/[ \t]*<script type="application\/ld\+json">[\s\S]*?<\/script>\r?\n?/g, '');
  html = swap(html, /<\/head>/, `  ${NO_SCRIPT_STYLE}\n  </head>`);
  // The home page's content sits in #root after the splash, up to #root's own closing tag -- the last one before </body>.
  const from = html.indexOf(LANDING_OPEN);
  const to = html.lastIndexOf('</div>', html.lastIndexOf('</body>'));
  if (from === -1 || to <= from) throw new Error('index.html: the home page is not in #root, the login page cannot be written from it');
  const landing = html.slice(from, to).replace(LANDING_OPEN, () => `${LANDING_OPEN} data-title="${homeTitle}"`);
  const greeting = `<div id="seen-login-static" lang="ar" dir="rtl"><h1>${escapeHtml(LOGIN_PAGE.h1)}</h1><p>${description}</p><p><a href="/">سين: الصفحة الرئيسية</a></p></div>`;
  return `${html.slice(0, from)}${greeting}</div><template id="${LANDING_STORE_ID}">${landing}</template>${html.slice(to + '</div>'.length)}`;
}

/** dist/login.html from dist/index.html. A build that has no app page (a test's folder) writes nothing. */
export function writeLoginPage(outDir: string): boolean {
  const index = path.join(outDir, 'index.html');
  if (!existsSync(index)) return false;
  writeFileSync(path.join(outDir, LOGIN_PAGE.file), loginShell(readFileSync(index, 'utf8')));
  return true;
}
