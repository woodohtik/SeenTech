import fs from 'node:fs';
import path from 'node:path';
import { isAppPath } from './appRoutes';
import { oldAddressRedirect, readOldAddresses } from './oldAddresses';

/** What the local server tries before a file: one of the site's old Arabic addresses answers 301 (oldAddresses.ts). */
export const oldAddressesOf = (distPath: string) => oldAddressRedirect(readOldAddresses(path.join(distPath, 'redirects.json')));

/**
 * An address that names a file the site does not have
 * (seen-aeo-ai-search-task.md, phase 1 item 4): /abc.txt, /nothing.json,
 * /feed.xml. It answers 404 instead of the app's page with 200, so a crawler
 * is not handed HTML where it asked for a text file. A file that exists is
 * served before this is ever asked (express.static here, the file system on
 * Vercel). The same rule is the rewrite to /index.html in vercel.json;
 * missingFile.test.ts holds the two together.
 */
export const isMissingFilePath = (requestPath: string): boolean => /\.(?:txt|xml|json)$/.test(requestPath);

/**
 * An address of the app that has a page of its own in dist/, with its own title
 * and description (seen-geo-visibility-task.md, phase 1 item 5): the same app
 * page, written by scripts/site/loginPage.ts. vercel.json rewrites the same
 * address to the same file; missingFile.test.ts holds the two together.
 */
export const OWN_PAGES: Record<string, string> = { '/login': 'login.html' };

interface Res { status(code: number): Res; type(t: string): Res; send(body: string): unknown; sendFile(file: string): unknown }

/**
 * The local server's last route (a file that exists was served before it):
 *  - an address of the app (src/server/appRoutes.ts) that names no file -> the app's page;
 *  - any other address -> 404 with the 404 page (seen-seo-geo-final-gaps-task.md,
 *    phase 1), a missing file's too. Vercel does the same: what its rewrite leaves
 *    and no file answers gets dist/404.html with status 404.
 */
export const spaFallback = (distPath: string) => (req: { path: string }, res: Res): void => {
  if (!isMissingFilePath(req.path) && isAppPath(req.path)) {
    const own = Object.hasOwn(OWN_PAGES, req.path) ? path.join(distPath, OWN_PAGES[req.path]) : '';
    // A build that did not write the page (npm run dev, an older dist) sends the app's page as before.
    res.sendFile(own && fs.existsSync(own) ? own : path.join(distPath, 'index.html'));
    return;
  }
  const notFound = path.join(distPath, '404.html');
  // A build without the site's pages (a test's empty folder) still answers 404.
  if (fs.existsSync(notFound)) res.status(404).sendFile(notFound);
  else res.status(404).type('text/plain').send('Not found');
};
