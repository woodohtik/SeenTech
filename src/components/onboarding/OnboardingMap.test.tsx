// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// seen-onboarding-current-location-task.md: «موقعي الحالي» on the setup's map. Leaflet is drawn by a stand-in
// that keeps what the map was told (flyTo), and lets the test press the map and drag the pin.
const map = { flyTo: vi.fn(), setView: vi.fn(), getZoom: () => 13 };
let mapEvents: { click?: (e: { latlng: { lat: number; lng: number } }) => void } = {};
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));
vi.mock('leaflet', () => ({ default: { icon: () => ({}), Marker: { prototype: { options: {} } } } }));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children?: React.ReactNode }) => <div data-testid="map">{children}</div>,
  TileLayer: () => null,
  ZoomControl: ({ position }: { position: string }) => <span data-testid="zoom" data-position={position} />,
  useMap: () => map,
  useMapEvents: (handlers: typeof mapEvents) => { mapEvents = handlers; return map; },
  Marker: ({ position, draggable, eventHandlers }: { position: [number, number]; draggable?: boolean; eventHandlers?: { dragend?: (e: unknown) => void } }) => (
    <button type="button" data-testid="pin" data-draggable={String(!!draggable)} data-position={position.join(',')}
      onClick={() => eventHandlers?.dragend?.({ target: { getLatLng: () => ({ lat: 24.8, lng: 46.8 }) } })} />
  ),
  Circle: ({ radius }: { radius: number }) => <span data-testid="accuracy-circle" data-radius={radius} />,
}));
const getCurrentPosition = vi.fn();
const reverseGeocode = vi.fn();
vi.mock('../../lib/geo/currentLocation', async (actual) => ({
  ...(await actual<typeof import('../../lib/geo/currentLocation')>()),
  getCurrentPosition: () => getCurrentPosition(),
  reverseGeocode: (...a: unknown[]) => reverseGeocode(...a),
}));

import { OnboardingMap } from './OnboardingMap';
import { CurrentLocationError } from '../../lib/geo/currentLocation';

afterEach(() => { cleanup(); vi.clearAllMocks(); mapEvents = {}; });

/** As Onboarding.tsx holds it: onSelect fills the place and marks the map touched. */
function Step({ onSelect }: { onSelect: (lat: number, lng: number, address: string, city: string) => void }) {
  const [place, setPlace] = useState<{ lat?: number; lng?: number; address?: string }>({});
  const [touched, setTouched] = useState(false);
  return (
    <OnboardingMap latitude={place.lat} longitude={place.lng} address={place.address} touched={touched}
      onSelect={(lat, lng, address, city) => { onSelect(lat, lng, address, city); setPlace({ lat, lng, address }); setTouched(true); }} />
  );
}
const button = () => screen.getByRole('button', { name: /onboarding\.location\.(use_current|locating)/ });

describe('«موقعي الحالي»', () => {
  it('is on the map, named for a screen reader, and asks nothing until it is pressed', () => {
    render(<Step onSelect={vi.fn()} />);
    expect(button().getAttribute('aria-label')).toBe('onboarding.location.use_current');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    // The zoom buttons on the other side: Leaflet's own corner is the button's in English.
    expect(screen.getByTestId('zoom').getAttribute('data-position')).toBe('topleft');
  });

  it('while asking: the button waits and says so, the card says to allow it', async () => {
    getCurrentPosition.mockReturnValue(new Promise(() => {}));
    render(<Step onSelect={vi.fn()} />);
    fireEvent.click(button());
    expect((button() as HTMLButtonElement).disabled).toBe(true);
    expect(button().textContent).toContain('onboarding.location.locating');
    expect(screen.getByText('onboarding.location.asking')).toBeTruthy();
  });

  it('found: the map flies there at 17, the place is chosen with its address and city, and how sure it is shows', async () => {
    getCurrentPosition.mockResolvedValue({ lat: 24.7743, lng: 46.7386, accuracy: 18.4 });
    reverseGeocode.mockResolvedValue({ address: 'شارع العليا، الرياض', city: 'الرياض' });
    const onSelect = vi.fn();
    render(<Step onSelect={onSelect} />);
    fireEvent.click(button());
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(24.7743, 46.7386, 'شارع العليا، الرياض', 'الرياض'));
    expect(map.flyTo).toHaveBeenCalledWith([24.7743, 46.7386], 17);
    expect(reverseGeocode).toHaveBeenCalledWith(24.7743, 46.7386, 'ar');
    expect(screen.getByText(/onboarding\.location\.accuracy:\{"m":18\}/)).toBeTruthy();
    expect(screen.getByText('onboarding.location.adjust_hint')).toBeTruthy();
    expect(screen.getByTestId('accuracy-circle').getAttribute('data-radius')).toBe('18.4');
    expect(screen.getByTestId('pin').getAttribute('data-draggable')).toBe('true');
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });

  it('a 2km guess draws no circle', async () => {
    getCurrentPosition.mockResolvedValue({ lat: 24.7, lng: 46.7, accuracy: 2500 });
    reverseGeocode.mockResolvedValue({ address: '', city: '' });
    render(<Step onSelect={vi.fn()} />);
    fireEvent.click(button());
    await screen.findByText(/onboarding\.location\.accuracy/);
    expect(screen.queryByTestId('accuracy-circle')).toBeNull();
  });

  it.each(['denied', 'unavailable', 'timeout', 'unsupported', 'insecure'] as const)('«%s»: a red card says why and what to do, and nothing is chosen', async (code) => {
    getCurrentPosition.mockRejectedValue(new CurrentLocationError(code));
    const onSelect = vi.fn();
    render(<Step onSelect={onSelect} />);
    fireEvent.click(button());
    const card = await screen.findByRole('alert');
    // On a page that is not https the browser says nothing; the person can still press the map.
    expect(card.textContent).toContain(`onboarding.location.${code === 'insecure' ? 'unsupported' : code}`);
    expect(card.textContent).toContain('onboarding.location.or_tap');
    expect(onSelect).not.toHaveBeenCalled();
    expect((button() as HTMLButtonElement).disabled).toBe(false);
  });

  it('pressing the map after a refusal still chooses the place, and the red card goes', async () => {
    getCurrentPosition.mockRejectedValue(new CurrentLocationError('denied'));
    reverseGeocode.mockResolvedValue({ address: 'حي الملز', city: 'الرياض' });
    const onSelect = vi.fn();
    render(<Step onSelect={onSelect} />);
    fireEvent.click(button());
    await screen.findByRole('alert');
    await act(async () => { await mapEvents.click!({ latlng: { lat: 24.66, lng: 46.73 } }); });
    expect(onSelect).toHaveBeenCalledWith(24.66, 46.73, 'حي الملز', 'الرياض');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the pin', () => {
  it('dragged: the place, its address and city follow it, and the old accuracy goes', async () => {
    getCurrentPosition.mockResolvedValue({ lat: 24.7743, lng: 46.7386, accuracy: 18.4 });
    reverseGeocode.mockResolvedValueOnce({ address: 'شارع العليا، الرياض', city: 'الرياض' }).mockResolvedValueOnce({ address: 'حي الصحافة', city: 'الرياض' });
    const onSelect = vi.fn();
    render(<Step onSelect={onSelect} />);
    fireEvent.click(button());
    await screen.findByText(/onboarding\.location\.accuracy/);
    fireEvent.click(screen.getByTestId('pin')); // the stand-in drags it to 24.8, 46.8
    await waitFor(() => expect(onSelect).toHaveBeenLastCalledWith(24.8, 46.8, 'حي الصحافة', 'الرياض'));
    expect(screen.queryByText(/onboarding\.location\.accuracy/)).toBeNull();
    expect(screen.queryByTestId('accuracy-circle')).toBeNull();
  });
});
