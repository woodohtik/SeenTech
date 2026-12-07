import path from 'node:path';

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

interface Res { status(code: number): Res; type(t: string): Res; send(body: string): unknown; sendFile(file: string): unknown }

/** The local server's last route: the app's page for an app address, 404 for a missing file. */
export const spaFallback = (distPath: string) => (req: { path: string }, res: Res): void => {
  if (isMissingFilePath(req.path)) { res.status(404).type('text/plain').send('Not found'); return; }
  res.sendFile(path.join(distPath, 'index.html'));
};
