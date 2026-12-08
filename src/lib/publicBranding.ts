import { apiUrl } from './apiBase';
import { DEFAULT_BRANDING, publicBranding, type PublicBranding } from '../shared/branding';

/**
 * «يعمل بنظام سين» for a page with no session (seen-home-order-login-polish-task.md, phase 5): the
 * public route, read once a page load and shared by whoever asks. A failed read gives the default and
 * is tried again by the next asker.
 */
let reading: Promise<PublicBranding> | null = null;

export function readPublicBranding(): Promise<PublicBranding> {
  reading ??= fetch(apiUrl('/api/public/branding'), { headers: { Accept: 'application/json' } })
    .then((response) => {
      if (!response.ok) throw new Error(`branding ${response.status}`);
      return response.json();
    })
    .then(publicBranding)
    .catch(() => {
      reading = null;
      return DEFAULT_BRANDING;
    });
  return reading;
}

/** Tests only: forget the read. */
export function forgetPublicBranding() {
  reading = null;
}
