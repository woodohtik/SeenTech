import type { Plugin } from 'vite';
import { SITE_ORIGIN } from '../blog/siteOrigin';
import { escapeHtml } from '../blog/templates/shared';
import { renderSitePages } from './buildPages';
import { buildHomeJsonLd, buildSiteFaqJsonLd, jsonLdTag } from './jsonLd';
import { renderHomeLanding } from './templates/homePage';
import type { RenderedSitePage } from './templates/pageShell';

/** Where index.html takes the home page's content, inside #root. */
export const HOME_MARKER = '<!--seen-landing-->';

function swap(html: string, what: RegExp | string, value: string): string {
  const found = typeof what === 'string' ? html.includes(what) : what.test(html);
  if (!found) throw new Error(`index.html: ${String(what)} is missing, the home page cannot be written into it`);
  return html.replace(what, () => value);
}

/**
 * index.html with the home page in it (seen-seo-home-landing-pages-task.md,
 * phase 3): the title, description and Open Graph from content/pages/home.md,
 * Organization + SoftwareApplication + FAQPage in <head>, and the page's
 * content (one H1, its sections, its questions) inside #root -- there before
 * any JavaScript runs.
 */
export function injectHome(indexHtml: string, home: RenderedSitePage): string {
  const title = escapeHtml(home.page.title);
  const description = escapeHtml(home.page.description);
  const meta = (attr: string, name: string, value: string) =>
    [new RegExp(`<meta ${attr}="${name}" content="[^"]*" />`), `<meta ${attr}="${name}" content="${value}" />`] as const;
  let html = swap(indexHtml, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
  for (const [pattern, tag] of [
    meta('name', 'description', description),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:image', `${SITE_ORIGIN}/site-og/home.png`),
    meta('name', 'twitter:card', 'summary_large_image'),
  ]) html = swap(html, pattern, tag);
  const jsonLd = [...buildHomeJsonLd(), buildSiteFaqJsonLd(home.page.faq)].map(jsonLdTag).join('\n    ');
  html = swap(html, '</head>', `  ${jsonLd}\n  </head>`);
  return swap(html, HOME_MARKER, renderHomeLanding(home));
}

/** Vite: the same index.html in `npm run dev` and in the build (before the service worker lists its files). */
export function seenHomePlugin(root: string): Plugin {
  return {
    name: 'seen-home-page',
    transformIndexHtml: {
      order: 'post',
      async handler(html) {
        const { home } = await renderSitePages(`${root}/content/pages`, `${root}/content/blog`);
        return injectHome(html, home);
      },
    },
  };
}
