// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-onboarding-current-location-task.md: the settings' location window now asks through
// src/lib/geo/currentLocation.ts -- and behaves exactly as before. Written against the old code first.
const toastError = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: toastError }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }) }));
vi.mock('motion/react', () => ({ motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: Record<string, unknown> & { children?: React.ReactNode }) => <div {...rest}>{children}</div> } }));
vi.mock('leaflet', () => ({ default: { icon: () => ({}), Marker: { prototype: { options: {} } } } }));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children?: React.ReactNode }) => <div data-testid="map">{children}</div>,
  TileLayer: () => null,
  Marker: () => <span data-testid="pin" />,
  useMap: () => ({ setView: vi.fn(), getZoom: () => 6 }),
  useMapEvents: () => null,
}));

import LocationPickerModal from './LocationPickerModal';

const realGeo = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
const setGeo = (value: unknown) => Object.defineProperty(navigator, 'geolocation', { value, configurable: true });
const fetchMock = vi.fn(async () => ({ json: async () => ({ display_name: 'حي العليا، الرياض', address: { city: 'الرياض' } }) }));

beforeEach(() => { vi.stubGlobal('fetch', fetchMock); });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  toastError.mockReset();
  fetchMock.mockClear();
  if (realGeo) Object.defineProperty(navigator, 'geolocation', realGeo);
  else delete (navigator as { geolocation?: unknown }).geolocation;
});

const open = (onConfirm = vi.fn()) => {
  render(<LocationPickerModal onConfirm={onConfirm} onClose={() => {}} />);
  return onConfirm;
};
const useCurrent = () => fireEvent.click(screen.getByRole('button', { name: 'location_picker.use_current_location' }));

it('found: the pin, the address, and «تأكيد» gives the address and the city', async () => {
  setGeo({ getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 24.69, longitude: 46.68, accuracy: 30 } } as GeolocationPosition) });
  const onConfirm = open();
  useCurrent();
  expect(await screen.findByText('حي العليا، الرياض')).toBeTruthy();
  expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('lat=24.69&lon=46.68');
  fireEvent.click(screen.getByRole('button', { name: 'common.confirm' }));
  expect(onConfirm).toHaveBeenCalledWith({ address: 'حي العليا، الرياض', city: 'الرياض' });
});

it('refused: the «denied» toast, the button back, nothing looked up', async () => {
  setGeo({ getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError) });
  open();
  useCurrent();
  await waitFor(() => expect(toastError).toHaveBeenCalledWith('location_picker.geolocation_denied'));
  expect((screen.getByRole('button', { name: 'location_picker.use_current_location' }) as HTMLButtonElement).disabled).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('any other failure (a timeout) is the same «denied» toast', async () => {
  setGeo({ getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 3 } as GeolocationPositionError) });
  open();
  useCurrent();
  await waitFor(() => expect(toastError).toHaveBeenCalledWith('location_picker.geolocation_denied'));
});

it('no geolocation in the browser: the «unsupported» toast', async () => {
  setGeo(undefined);
  open();
  useCurrent();
  await waitFor(() => expect(toastError).toHaveBeenCalledWith('location_picker.geolocation_unsupported'));
});
