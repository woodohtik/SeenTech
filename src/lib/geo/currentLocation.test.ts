// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCurrentPosition, reverseGeocode } from './currentLocation';

// seen-onboarding-current-location-task.md: one place asks the browser where the person is, and turns a
// point into an address -- the setup's map and the settings' window both use it.
const realGeo = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
const setGeo = (value: unknown) => Object.defineProperty(navigator, 'geolocation', { value, configurable: true });

beforeEach(() => { vi.stubGlobal('isSecureContext', true); });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (realGeo) Object.defineProperty(navigator, 'geolocation', realGeo);
  else delete (navigator as { geolocation?: unknown }).geolocation;
});

describe('getCurrentPosition', () => {
  it('gives the point and how sure it is, asking for the precise one (10s at most, a minute-old answer is fine)', async () => {
    const ask = vi.fn((ok: PositionCallback) => ok({ coords: { latitude: 24.7743, longitude: 46.7386, accuracy: 18.4 } } as GeolocationPosition));
    setGeo({ getCurrentPosition: ask });
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 24.7743, lng: 46.7386, accuracy: 18.4 });
    expect((ask.mock.calls[0] as unknown[])[2]).toEqual({ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });

  it.each([[1, 'denied'], [2, 'unavailable'], [3, 'timeout']] as const)('the browser\'s code %i is «%s»', async (code, expected) => {
    setGeo({ getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code } as GeolocationPositionError) });
    await expect(getCurrentPosition()).rejects.toMatchObject({ code: expected });
  });

  it('no geolocation in the browser: «unsupported», and nothing is asked', async () => {
    setGeo(undefined);
    await expect(getCurrentPosition()).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('a page that is not https: «insecure», and nothing is asked', async () => {
    const ask = vi.fn();
    setGeo({ getCurrentPosition: ask });
    vi.stubGlobal('isSecureContext', false);
    await expect(getCurrentPosition()).rejects.toMatchObject({ code: 'insecure' });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('reverseGeocode (moved from the settings window as it was)', () => {
  it('the address and the city, in the page\'s language', async () => {
    const fetchMock = vi.fn(async () => ({ json: async () => ({ display_name: 'شارع الملك فهد، الرياض', address: { town: 'الرياض' } }) }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(reverseGeocode(24.7, 46.7, 'en')).resolves.toEqual({ address: 'شارع الملك فهد، الرياض', city: 'الرياض' });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('lat=24.7&lon=46.7&accept-language=en');
  });

  it('no answer: empty, never an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await expect(reverseGeocode(24.7, 46.7, '')).resolves.toEqual({ address: '', city: '' });
  });
});
