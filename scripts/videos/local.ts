/**
 * The customer videos (seen-customer-videos-task.md) are recorded on the local
 * throw-away database only: never staging, never production. Every tool asks
 * this before it touches a URL.
 */
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;

export function isLocalUrl(url: string | undefined | null): boolean {
  return !!url && LOCAL.test(url.trim());
}

/** The URL itself, or a refusal that names it. */
export function assertLocalUrl(url: string | undefined | null, what: string): string {
  if (!isLocalUrl(url)) throw new Error(`${what} must be local (localhost or 127.0.0.1), not ${url || '(empty)'}: the videos never touch staging or production`);
  return url!.trim().replace(/\/$/, '');
}
