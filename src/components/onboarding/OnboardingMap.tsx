import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, LocateFixed, Navigation } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, Marker, Circle, ZoomControl, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icons in Leaflet with Vite
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIconRetina from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIconRetina,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;
import { cn } from '../../lib/utils';
import { CurrentLocationError, getCurrentPosition, reverseGeocode, type CurrentLocationErrorCode } from '../../lib/geo/currentLocation';

/**
 * The setup screen's map, moved out of Onboarding.tsx as it was
 * (seen-full-live-audit-2026-12-02-task.md, phase 1). T12: it says a place is
 * chosen only after the person chose one.
 *
 * seen-onboarding-current-location-task.md: «موقعي الحالي» asks the browser (only when pressed), flies there
 * at 17 with a circle for how sure it is, and fills the address and the city like a press on the map. The
 * pin can be dragged. Nothing is saved: the coordinates stay in the setup screen, as before.
 */
const DEFAULT_CENTER: [number, number] = [24.7136, 46.6753];
const ACCURACY_CIRCLE_MAX = 2000;
const at = (lat: number, lng: number) => `${lat},${lng}`;

/** Follows the chosen place at the same zoom -- except right after a flight there, which it would cut short. */
function MapController({ lat, lng, skip }: { lat: number; lng: number; skip: React.MutableRefObject<string | null> }) {
  const map = useMap();
  useEffect(() => {
    if (skip.current === at(lat, lng)) { skip.current = null; return; }
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map, skip]);
  return null;
}

/** Hands the Leaflet map to the button outside it (a press on a button inside the map is a press on the map too). */
function MapHandle({ onMap }: { onMap: (map: L.Map) => void }) {
  const map = useMap();
  useEffect(() => { onMap(map); }, [map, onMap]);
  return null;
}

function LocationMarker({ latitude, longitude, onPick }: {
  latitude: number | undefined;
  longitude: number | undefined;
  onPick: (lat: number, lng: number) => Promise<void>;
}) {
  useMapEvents({
    click(e) { return onPick(e.latlng.lat, e.latlng.lng); },
  });
  return latitude && longitude ? (
    <Marker position={[latitude, longitude]} draggable
      eventHandlers={{ dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); void onPick(p.lat, p.lng); } }} />
  ) : null;
}

export function OnboardingMap({ latitude, longitude, address, touched, onSelect }: {
  latitude: number | undefined;
  longitude: number | undefined;
  address: string | undefined;
  /** The person has pressed the map. */
  touched: boolean;
  onSelect: (lat: number, lng: number, address: string, city: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const map = useRef<L.Map | null>(null);
  const skipRecenter = useRef<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<CurrentLocationErrorCode | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  /** A press on the map, or the pin dropped: that place, its address and city. */
  const pick = async (lat: number, lng: number) => {
    setLocError(null);
    setAccuracy(null);
    const found = await reverseGeocode(lat, lng, i18n.language);
    onSelect(lat, lng, found.address, found.city);
  };

  const locate = async () => {
    setLocError(null);
    setLocating(true);
    try {
      const pos = await getCurrentPosition();
      skipRecenter.current = at(pos.lat, pos.lng);
      map.current?.flyTo([pos.lat, pos.lng], 17);
      setAccuracy(pos.accuracy);
      const found = await reverseGeocode(pos.lat, pos.lng, i18n.language);
      onSelect(pos.lat, pos.lng, found.address, found.city);
    } catch (err) {
      setAccuracy(null);
      setLocError(err instanceof CurrentLocationError ? err.code : 'unavailable');
    } finally {
      setLocating(false);
    }
  };

  const english = i18n.language === 'en';
  // A page that is not https gets no answer from the browser: the same words as a browser without it.
  const errorKey = locError === 'insecure' ? 'unsupported' : locError;
  const buttonText = t(locating ? 'onboarding.location.locating' : 'onboarding.location.use_current');
  return (
    <div className="h-[240px] sm:h-[320px] w-full rounded-2xl overflow-hidden border-2 border-white bg-white relative z-0 shadow-md group">
      <MapContainer
        center={[latitude || DEFAULT_CENTER[0], longitude || DEFAULT_CENTER[1]]}
        zoom={13}
        zoomControl={false}
        style={{ height: '100%', width: '100%', zIndex: 0 }}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {/* The zoom buttons in the corner across from «موقعي الحالي». */}
        <ZoomControl position={english ? 'topright' : 'topleft'} />
        <MapHandle onMap={(m) => { map.current = m; }} />
        <MapController lat={latitude || DEFAULT_CENTER[0]} lng={longitude || DEFAULT_CENTER[1]} skip={skipRecenter} />
        {accuracy != null && accuracy < ACCURACY_CIRCLE_MAX && latitude && longitude && (
          <Circle center={[latitude, longitude]} radius={accuracy}
            pathOptions={{ color: 'var(--brand)', weight: 1.5, opacity: 0.5, fillColor: 'var(--brand)', fillOpacity: 0.12 }} />
        )}
        <LocationMarker latitude={latitude} longitude={longitude} onPick={pick} />
      </MapContainer>

      <button type="button" onClick={() => { void locate(); }} disabled={locating} aria-label={buttonText}
        className="absolute top-3 start-3 z-[10] flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl bg-white px-3 text-sm font-extrabold text-brand shadow-[0_4px_12px_rgb(14_42_66/0.15)] transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[0_8px_18px_rgb(14_42_66/0.19)] disabled:translate-y-0 disabled:text-content-muted cursor-pointer motion-reduce:transition-none motion-reduce:hover:translate-y-0">
        {locating ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={18} aria-hidden="true" />}
        <span className="hidden sm:inline">{buttonText}</span>
      </button>

      <div role={locError ? 'alert' : undefined} className={cn(
        "absolute bottom-3 left-3 right-3 sm:bottom-4 z-[10] bg-white/90 backdrop-blur-md p-3 sm:p-4 rounded-xl border border-white shadow-lg space-y-3 sm:max-w-xs md:min-w-[240px]",
        english ? "sm:right-4 sm:left-auto" : "sm:left-4 sm:right-auto"
      )}>
        <div className="flex items-start gap-3">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
            locError ? "bg-[var(--seen-danger-bg)] text-danger" : "bg-brand/10 text-brand")}>
            {locError ? <AlertCircle size={16} /> : touched && !locating ? <Check size={16} /> : <Navigation size={16} />}
          </div>
          <div className="flex-1 min-w-0">
            {locError ? (
              <>
                <p className="text-sm font-black text-danger leading-snug">{t(`onboarding.location.${errorKey}`)}</p>
                <p className="mt-1 text-sm font-bold text-content leading-snug">{t('onboarding.location.or_tap')}</p>
              </>
            ) : locating ? (
              <p className="text-sm font-bold text-content leading-snug">{t('onboarding.location.asking')}</p>
            ) : touched ? (
              <>
                <p className="text-sm font-black text-content-muted mb-0.5">
                  {t('onboarding.fields.location_selected')}
                  {accuracy != null && <> · {t('onboarding.location.accuracy', { m: Math.round(accuracy) })}</>}
                </p>
                <p className="text-sm font-bold text-content line-clamp-2 leading-snug">
                  {address || t('onboarding.fields.location_manual')}
                </p>
                <p className="mt-1 text-sm font-medium text-content-muted leading-snug">{t('onboarding.location.adjust_hint')}</p>
              </>
            ) : (
              <p className="text-sm font-bold text-content leading-snug" data-testid="onboarding-map-hint">{t('onboarding.fields.location_hint')}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
