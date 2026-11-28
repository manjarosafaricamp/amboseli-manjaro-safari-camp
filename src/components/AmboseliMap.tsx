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
import { MapPin, Navigation } from 'lucide-react';
import { LocationContent } from '../types/cms';

interface AmboseliMapProps {
  location: LocationContent;
  heightClass?: string;
}

const DEFAULT_AMBOSELI_CENTER = { lat: -2.6527, lng: 37.2606 };

const MapCanvas: React.FC<{ location: LocationContent }> = ({ location }) => {
  const status = useApiLoadingStatus();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  const hasCoords =
    typeof location.latitude === 'number' &&
    typeof location.longitude === 'number' &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude);

  const center =
    location.coordinatesVerified && hasCoords
      ? { lat: location.latitude as number, lng: location.longitude as number }
      : DEFAULT_AMBOSELI_CENTER;

  const handleCloseInfo = useCallback(() => setInfoOpen(false), []);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#E8E1D3] text-[#1D201D] p-8 text-center">
        <MapPin className="w-7 h-7 text-[#1B3328] mb-3 stroke-[1.5]" />
        <p className="font-serif text-xl text-[#1B3328] mb-2">Amboseli Region Map</p>
        <p className="text-sm text-[#1D201D]/70 max-w-md">
          Interactive map tiles are currently unavailable. {location.regionName}
        </p>
      </div>
    );
  }

  return (
    <GoogleMapView
      defaultCenter={center}
      center={center}
      defaultZoom={location.coordinatesVerified ? 13 : 10}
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
        title={
          location.coordinatesVerified
            ? 'Amboseli Manjaro Safari Camp'
            : 'Amboseli Region Overview'
        }
      >
        <Pin background="#1B3328" borderColor="#C5A267" glyphColor="#F6F3EC" scale={1.25} />
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={handleCloseInfo} maxWidth={260}>
          <div className="p-1 text-[#1D201D]">
            <p className="font-serif text-base font-semibold text-[#1B3328]">
              {location.coordinatesVerified
                ? 'Amboseli Manjaro Safari Camp'
                : 'Amboseli Ecosystem, Kenya'}
            </p>
            <p className="text-xs text-[#1D201D]/75 mt-1 leading-relaxed">
              {location.coordinatesVerified
                ? location.verifiedAddress || location.regionName
                : 'Amboseli Ecosystem, Kenya · Exact camp pin shared upon enquiry.'}
            </p>
            {location.coordinatesVerified && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${center.lat},${center.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B3328] underline underline-offset-4 mt-2"
              >
                <Navigation className="w-3 h-3" />
                Open Directions
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </GoogleMapView>
  );
};

export const AmboseliMap: React.FC<AmboseliMapProps> = ({
  location,
  heightClass = 'h-[440px] md:h-[520px]',
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div
        className={`w-full ${heightClass} bg-[#E8E1D3]/70 border border-[#1D201D]/15 flex flex-col items-center justify-center p-8 text-center`}
      >
        <MapPin className="w-8 h-8 text-[#1B3328] mb-3 stroke-[1.5]" />
        <p className="font-serif text-2xl text-[#1B3328] mb-2">{location.regionName}</p>
        <p className="text-sm text-[#1D201D]/75 max-w-md leading-relaxed">
          {location.coordinatesVerified && location.latitude !== null && location.longitude !== null
            ? `Coordinates: ${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
            : 'Amboseli Ecosystem, southern Kenya. Contact our camp desk for direct airstrip and road transfer directions.'}
        </p>
      </div>
    );
  }

  return (
    <div className={`w-full ${heightClass} border border-[#1D201D]/15 overflow-hidden bg-[#E8E1D3]`}>
      <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="KE">
        <MapCanvas location={location} />
      </APIProvider>
    </div>
  );
};
