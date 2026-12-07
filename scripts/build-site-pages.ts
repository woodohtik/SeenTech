import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderOgImagePng } from './blog/ogImage';
import { loadArticles } from './blog/frontmatter';
import { renderSitePages } from './site/buildPages';
import { buildLlmsTxt } from './site/llmsTxt';
import { loadSitePages } from './site/pageContent';
import { renderNotFoundPage } from './site/templates/notFoundPage';

/**
 * Builds the site's static pages after the blog (seen-seo-home-landing-pages-
 * task.md, phase 2): dist/<address>/index.html for each of the six pages and
 * its share image (dist/site-og/<key>.png, the blog's generator), and the
 * home page's share image. And dist/llms.txt (seen-aeo-ai-search-task.md):
 * the pages and the published articles, for AI assistants. And dist/404.html
 * (seen-seo-geo-final-gaps-task.md): the page of an address the site does not have.
 */
export async function buildSitePages(pagesDir: string, blogDir: string, outDir: string): Promise<void> {
  const now = new Date();
  const { pages, home } = await renderSitePages(pagesDir, blogDir, now);
  const ogDir = path.join(outDir, 'site-og');
  mkdirSync(ogDir, { recursive: true });
  for (const page of pages) {
    const file = path.join(outDir, page.outPath);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, page.html);
    writeFileSync(path.join(ogDir, `${page.key}.png`), await renderOgImagePng(page.title));
  }
  // The home page itself is written into index.html by the Vite step (scripts/site/viteHomePlugin.ts).
  writeFileSync(path.join(ogDir, 'home.png'), await renderOgImagePng(home.page.h1));
  writeFileSync(path.join(outDir, 'llms.txt'), buildLlmsTxt(loadSitePages(pagesDir, blogDir), loadArticles(blogDir, now)));
  writeFileSync(path.join(outDir, '404.html'), renderNotFoundPage());
  console.log(`[site-pages] built ${pages.length} pages, llms.txt and 404.html`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildSitePages('content/pages', 'content/blog', 'dist').catch((err) => {
    console.error('[site-pages] build failed:', err.message);
    process.exit(1);
  });
}
