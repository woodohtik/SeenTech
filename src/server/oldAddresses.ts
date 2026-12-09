/**
 * The local server's answer to one of the site's old Arabic addresses
 * (seen-english-urls-task.md, phase 2): 301 to the English one, in one step,
 * with the query string kept. On Vercel the same table is vercel.json's
 * "redirects" (scripts/site/redirects.ts builds both), and this is never asked.
 *
 * The table is dist/redirects.json, written by the build: old address as
 * text -> new address.
 */
import fs from 'node:fs';

export type OldAddresses = Record<string, string>;

/** Where an address leads now, or null when it is not an old one. It may come as text or encoded, with a slash at its end or without. */
export function newAddressOf(table: OldAddresses, requestPath: string): string | null {
  let address: string;
  try { address = decodeURIComponent(requestPath); } catch { return null; }
  address = address.normalize('NFC');
  if (address.length > 1) address = address.replace(/\/+$/, '');
  return Object.prototype.hasOwnProperty.call(table, address) ? table[address] : null;
}

interface Req { path: string; originalUrl: string }
interface Res { redirect(status: number, to: string): unknown }

export const oldAddressRedirect = (table: OldAddresses) => (req: Req, res: Res, next: () => void): void => {
  const to = newAddressOf(table, req.path);
  if (!to) { next(); return; }
  const query = req.originalUrl.indexOf('?');
  res.redirect(301, query === -1 ? to : to + req.originalUrl.slice(query));
};

/** The table the build wrote; a build without it (a test's empty folder) has no old addresses. */
export function readOldAddresses(file: string): OldAddresses {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) as OldAddresses : {};
}
