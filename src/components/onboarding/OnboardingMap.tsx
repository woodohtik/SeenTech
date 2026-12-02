import React, { useEffect } from 'react';
import { Navigation } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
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

/**
 * The setup screen's map, moved out of Onboarding.tsx as it was
 * (seen-full-live-audit-2026-12-02-task.md, phase 1). T12: it says a place is
 * chosen only after the person chose one.
 */
function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

function LocationMarker({ 
  latitude, 
  longitude, 
  onLocationSelect 
}: { 
  latitude: number | undefined, 
  longitude: number | undefined,
  onLocationSelect: (lat: number, lng: number, address: string, city: string) => void
}) {
  const { i18n } = useTranslation();
  const map = useMapEvents({
    async click(e) {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${e.latlng.lat}&lon=${e.latlng.lng}&accept-language=${i18n.language || 'ar'}`
        );
        const data = await response.json();
        let address = '';
        let city = '';
        if (data && data.display_name) {
          address = data.display_name;
          if (data.address) {
            city = data.address.city || data.address.town || data.address.village || data.address.state || '';
          }
        }
        onLocationSelect(e.latlng.lat, e.latlng.lng, address, city);
      } catch (error) {
        console.warn('Reverse geocoding failed:', error);
        onLocationSelect(e.latlng.lat, e.latlng.lng, '', '');
      }
    },
  });

  return latitude && longitude ? (
    <Marker position={[latitude, longitude]} />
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
  return (
    <div className="h-[240px] sm:h-[320px] w-full rounded-2xl overflow-hidden border-2 border-white bg-white relative z-0 shadow-md group">
      <MapContainer 
        center={[latitude || 24.7136, longitude || 46.6753]} 
        zoom={13} 
        style={{ height: '100%', width: '100%', zIndex: 0 }}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapController center={[latitude || 24.7136, longitude || 46.6753]} />
        <LocationMarker 
          latitude={latitude} 
          longitude={longitude}
          onLocationSelect={onSelect}
        />
      </MapContainer>
      
      <div className={cn(
        "absolute bottom-3 left-3 right-3 sm:bottom-4 z-[10] bg-white/90 backdrop-blur-md p-3 sm:p-4 rounded-xl border border-white shadow-lg space-y-3 sm:max-w-xs md:min-w-[240px]",
        i18n.language === 'en' ? "sm:right-4 sm:left-auto" : "sm:left-4 sm:right-auto"
      )}>
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 bg-brand/10 text-brand rounded-lg flex items-center justify-center shrink-0">
            <Navigation size={16} />
          </div>
          <div className="flex-1 min-w-0">
            {touched ? (
              <>
                <p className="text-sm font-black text-content-muted mb-0.5">{t('onboarding.fields.location_selected')}</p>
                <p className="text-sm font-bold text-content line-clamp-2 leading-snug">
                  {address || t('onboarding.fields.location_manual')}
                </p>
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
