/**
 * Where the person is, and what is there (seen-onboarding-current-location-task.md): one copy for the setup's
 * map and the settings' location window, which each had their own. Nothing here is saved anywhere -- the
 * coordinates stay in the screen that asked, as before.
 */

export type CurrentLocationErrorCode = 'unsupported' | 'insecure' | 'denied' | 'unavailable' | 'timeout';

export class CurrentLocationError extends Error {
  constructor(public readonly code: CurrentLocationErrorCode) {
    super(`current location: ${code}`);
    this.name = 'CurrentLocationError';
  }
}

export type CurrentPosition = { lat: number; lng: number; accuracy: number };

const BY_BROWSER_CODE: Record<number, CurrentLocationErrorCode> = { 1: 'denied', 2: 'unavailable', 3: 'timeout' };

/**
 * Asks the browser (only when called -- the person pressed «موقعي الحالي»). The precise answer, 10 seconds at
 * most, one up to a minute old is fine. Fails with a CurrentLocationError whose code says why: no geolocation
 * in this browser, a page that is not https, or the browser's own denied / unavailable / timeout.
 */
export function getCurrentPosition(): Promise<CurrentPosition> {
  return new Promise((resolve, reject) => {
    const geo = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (!geo) { reject(new CurrentLocationError('unsupported')); return; }
    if (typeof isSecureContext !== 'undefined' && !isSecureContext) { reject(new CurrentLocationError('insecure')); return; }
    geo.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => reject(new CurrentLocationError(BY_BROWSER_CODE[err?.code] ?? 'unavailable')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/** A point's address and city from OpenStreetMap (Nominatim), in the page's language. Empty when there is no answer. */
export async function reverseGeocode(lat: number, lng: number, lang: string): Promise<{ address: string; city: string }> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=${lang || 'ar'}`
    );
    const data = await res.json();
    const address = data?.display_name || '';
    const city = data?.address
      ? (data.address.city || data.address.town || data.address.village || data.address.state || '')
      : '';
    return { address, city };
  } catch {
    return { address: '', city: '' };
  }
}
