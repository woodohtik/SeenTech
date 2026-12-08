/**
 * «يعمل بنظام سين»: what a visitor may know of the platform's identity settings
 * (seen-home-order-login-polish-task.md, phase 5) -- the name and the site's link, nothing else of the
 * `branding` row. One function for the server's public route and for the browser, so a value arriving
 * by any road (the route, a signed-in read, realtime) is cleaned the same way.
 */
export type PublicBranding = { companyName: string; websiteUrl: string };

export const DEFAULT_BRANDING: PublicBranding = { companyName: 'سين', websiteUrl: 'https://seentech.io' };

const NAME_MAX = 60;

/** An https link only: a `javascript:` or `http:` one written in the settings never reaches a page. */
function httpsLink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^https:\/\//i.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function publicBranding(value: unknown): PublicBranding {
  const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const name = typeof row.companyName === 'string' ? row.companyName.trim().slice(0, NAME_MAX) : '';
  return {
    companyName: name || DEFAULT_BRANDING.companyName,
    websiteUrl: httpsLink(row.websiteUrl) ?? DEFAULT_BRANDING.websiteUrl,
  };
}
