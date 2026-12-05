import React, { useCallback, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMapView,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import {
  OFFICIAL_CAMP_LATITUDE,
  OFFICIAL_CAMP_LONGITUDE,
  OFFICIAL_CAMP_MAPS_URL,
} from '../lib/defaults';
import { sanitizeHttpsLink } from '../lib/mediaUrls';
import { LocationContent } from '../types/cms';

interface AmboseliMapProps {
  location: LocationContent;
  heightClass?: string;
}

export function resolveCampCoordinates(location: LocationContent): { lat: number; lng: number } {
  const hasCoords =
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number' &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude);

  if (location.coordinatesVerified && hasCoords) {
    return { lat: location.latitude as number, lng: location.longitude as number };
  }
  return { lat: OFFICIAL_CAMP_LATITUDE, lng: OFFICIAL_CAMP_LONGITUDE };
}

export function resolveCampMapsHref(location: LocationContent): string {
  const safeConfigured = sanitizeHttpsLink(location.mapsUrl);
  if (safeConfigured) return safeConfigured;
  return OFFICIAL_CAMP_MAPS_URL;
}

const MapCanvas: React.FC<{
  location: LocationContent;
  center: { lat: number; lng: number };
  directionsHref: string;
}> = ({ location, center, directionsHref }) => {
  const status = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  const handleCloseInfo = useCallback(() => setInfoOpen(false), []);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#E8E1D3] text-[#1D201D] p-8 text-center">
        <MapPin className="w-8 h-8 text-[#1B3328] mb-3 stroke-[1.5]" aria-hidden="true" />
        <p className="font-serif text-2xl text-[#1B3328] mb-1.5 notranslate" translate="no">
          AMBOSELI MANJARO
        </p>
        <p className="text-xs tracking-[0.16em] uppercase text-[#6C523B] mb-3">
          {location.regionName}
        </p>
        <p className="text-xs font-mono text-[#1D201D]/75 mb-5 tabular-nums notranslate" translate="no">
          {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
        </p>
        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
        >
          <Navigation className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
          <span>Get Directions</span>
          <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      </div>
    );
  }

  return (
    <GoogleMapView
      defaultCenter={center}
      center={center}
      defaultZoom={14}
      mapId="DEMO_MAP_ID"
      gestureHandling="cooperative"
      mapTypeControl={true}
      streetViewControl={false}
      fullscreenControl={true}
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      className="w-full h-full"
    >
      <AdvancedMarker
        ref={markerRef}
        position={center}
        onClick={() => setInfoOpen(true)}
        title="AMBOSELI MANJARO — Game Lodge & Camping Site"
      >
        <Pin background="#1B3328" borderColor="#C5A267" glyphColor="#F6F3EC" scale={1.25} />
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={handleCloseInfo} maxWidth={280}>
          <div className="p-1.5 text-[#1D201D]">
            <p className="font-serif text-base font-semibold text-[#1B3328] notranslate" translate="no">
              AMBOSELI MANJARO
            </p>
            <p className="text-[11px] uppercase tracking-[0.12em] text-[#6C523B]">
              Game Lodge &amp; Camping Site
            </p>
            <p className="text-xs text-[#1D201D]/75 mt-1 leading-relaxed">
              {location.verifiedAddress || location.regionName}
            </p>
            <a
              href={directionsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B3328] underline underline-offset-4 mt-2.5 hover:text-[#6C523B]"
            >
              <Navigation className="w-3 h-3" aria-hidden="true" />
              <span>Get Directions</span>
            </a>
          </div>
        </InfoWindow>
      )}
    </GoogleMapView>
  );
};

export const AmboseliMap: React.FC<AmboseliMapProps> = ({
  location,
  heightClass = 'h-[400px] md:h-[460px]',
}) => {
  const apiKey = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const center = resolveCampCoordinates(location);
  const directionsHref = resolveCampMapsHref(location);

  return (
    <div className="w-full rounded-2xl border border-[#1D201D]/15 bg-[#FAF8F3] overflow-hidden shadow-[0_14px_38px_-18px_rgba(17,33,26,0.22)]">
      {!apiKey ? (
        <div
          className={`w-full ${heightClass} bg-[#E8E1D3]/70 flex flex-col items-center justify-center p-8 text-center`}
        >
          <div className="w-12 h-12 rounded-full bg-[#1B3328] text-[#C5A267] flex items-center justify-center mb-4">
            <MapPin className="w-6 h-6 stroke-[1.5]" aria-hidden="true" />
          </div>
          <p className="font-serif text-2xl text-[#1B3328] mb-1 notranslate" translate="no">
            AMBOSELI MANJARO
          </p>
          <p className="text-xs tracking-[0.18em] uppercase text-[#6C523B] mb-2">
            {location.regionName}
          </p>
          <p className="text-xs font-mono text-[#1D201D]/70 mb-5 tabular-nums notranslate" translate="no">
            GPS: {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
          </p>
          <a
            href={directionsHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors"
          >
            <Navigation className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : (
        <div className={`w-full ${heightClass} bg-[#E8E1D3]`}>
          <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="KE">
            <MapCanvas location={location} center={center} directionsHref={directionsHref} />
          </APIProvider>
        </div>
      )}

      {/* Prominent, accessible directions bar attached directly to the map */}
      <div className="px-5 py-4 bg-[#FAF8F3] border-t border-[#1D201D]/10 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold tracking-[0.12em] uppercase text-[#1B3328] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#C5A267] shrink-0" aria-hidden="true" />
            <span className="truncate notranslate" translate="no">
              AMBOSELI MANJARO — Game Lodge &amp; Camping Site
            </span>
          </p>
          <p className="text-xs text-[#6C523B] font-mono tabular-nums notranslate" translate="no">
            {center.lat.toFixed(5)}, {center.lng.toFixed(5)} · Amboseli, Kenya
          </p>
        </div>
        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B3328] text-[#F6F3EC] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#11211A] transition-colors whitespace-nowrap shrink-0"
        >
          <Navigation className="w-3.5 h-3.5 text-[#C5A267]" aria-hidden="true" />
          <span>Get Directions</span>
          <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
};
