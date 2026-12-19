import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, LocateFixed, Search, X, AlertCircle } from 'lucide-react';
import type { DeliveryLocation } from '../types';

export const DEFAULT_DELIVERY_LOCATION: DeliveryLocation = {
  address: 'Koramangala 4th Block, Bengaluru, Karnataka',
  lat: 12.9352,
  lng: 77.6245,
};

interface GoogleMapLocationPickerProps {
  value: DeliveryLocation;
  onChange: (next: DeliveryLocation) => void;
  heightClass?: string;
  compact?: boolean;
  label?: string;
}

function MapPanController({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const prevRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;
    const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    if (prevRef.current && prevRef.current !== key) {
      map.panTo({ lat, lng });
    }
    prevRef.current = key;
  }, [map, lat, lng]);

  return null;
}

/**
 * Interactive Google Maps location picker using modern Places (New) AutocompleteSuggestion
 * with session-token reuse, browser GPS detection, and draggable AdvancedMarker.
 * No legacy PlacesService, Autocomplete, or google.maps.Marker classes are used.
 */
export function GoogleMapLocationPicker({
  value,
  onChange,
  heightClass = 'h-64 sm:h-72',
  compact = false,
  label = 'Delivery Location on Google Maps',
}: GoogleMapLocationPickerProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [showList, setShowList] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [locating, setLocating] = useState(false);
  const [landmark, setLandmark] = useState(value.landmark || '');

  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastKeyRef = useRef<string>('');
  const skipNextSearchRef = useRef(false);

  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    setLandmark(value.landmark || '');
  }, [value.landmark]);

  useEffect(() => {
    if (!placesLib) return;
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      lastKeyRef.current = '';
      setSuggestions([]);
      setSearching(false);
      setSearchError('');
      return;
    }

    const requestKey = `${trimmed}::${value.lat.toFixed(2)},${value.lng.toFixed(2)}`;
    if (lastKeyRef.current === requestKey) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastKeyRef.current = requestKey;
      setSearching(true);
      setSearchError('');

      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }

      placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        language: 'en',
        region: 'in',
        locationBias: {
          center: { lat: value.lat, lng: value.lng },
          radius: 25000,
        },
      })
        .then((res) => {
          if (cancelled) return;
          setSuggestions(res.suggestions || []);
          setShowList(true);
          setSearching(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setSuggestions([]);
          setSearching(false);
          const msg = String(err);
          if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setSearchError('Could not load address suggestions. You can still click the map pin directly.');
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, query, value.lat, value.lng]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!pred) return;
      setShowList(false);
      setSearchError('');
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        sessionTokenRef.current = null;
        const loc = place.location;
        if (!loc) return;
        const address =
          place.formattedAddress ||
          place.displayName ||
          pred.text?.text ||
          `${loc.lat().toFixed(5)}, ${loc.lng().toFixed(5)}`;
        skipNextSearchRef.current = true;
        setQuery(address);
        onChange({
          address,
          lat: Number(loc.lat().toFixed(6)),
          lng: Number(loc.lng().toFixed(6)),
          placeId: place.id,
          landmark: landmark.trim() || undefined,
        });
      } catch (err) {
        const msg = String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSearchError('Could not fetch place details. Click directly on the map to pin.');
      }
    },
    [landmark, onChange]
  );

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setSearchError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setSearchError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const address = `Current GPS Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        skipNextSearchRef.current = true;
        setQuery(address);
        onChange({
          address,
          lat,
          lng,
          landmark: landmark.trim() || undefined,
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setSearchError('Location permission denied. Search an address or tap the map instead.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleMapClick = (e: { detail: { latLng?: { lat: number; lng: number } | null } }) => {
    const pt = e.detail.latLng;
    if (!pt) return;
    const lat = Number(pt.lat.toFixed(6));
    const lng = Number(pt.lng.toFixed(6));
    onChange({
      address: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      lat,
      lng,
      landmark: landmark.trim() || undefined,
    });
  };

  const handlePinDragEnd = (e: google.maps.MapMouseEvent) => {
    if (!e.latLng) return;
    const lat = Number(e.latLng.lat().toFixed(6));
    const lng = Number(e.latLng.lng().toFixed(6));
    onChange({
      address: `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      lat,
      lng,
      landmark: landmark.trim() || undefined,
    });
  };

  return (
    <div className="space-y-3">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-[#1C1917] inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#FC8019]" />
            <span>{label}</span>
          </label>
          <span className="text-[11px] font-mono text-[#665F57] tabular-nums">
            {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
          </span>
        </div>
      )}

      {/* Search & GPS row */}
      <div className="relative flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#665F57] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => {
              if (suggestions.length > 0) setShowList(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowList(true);
            }}
            placeholder="Search street, area, apartment, or landmark..."
            className="w-full pl-9 pr-8 py-2.5 rounded-lg border border-[#E8E3DC] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSuggestions([]);
                setShowList(false);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#665F57] hover:text-[#1C1917]"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {showList && (suggestions.length > 0 || searching) && (
            <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-xl border border-[#E8E3DC] shadow-xl overflow-hidden max-h-60 overflow-y-auto">
              {searching && (
                <p className="px-3.5 py-2.5 text-xs text-[#665F57]">Searching Google Maps…</p>
              )}
              {suggestions.map((s, idx) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <button
                    key={pred.placeId || idx}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-[#FFF4EB] border-b last:border-b-0 border-[#F0EBE4] transition-colors flex items-start gap-2.5"
                  >
                    <MapPin className="w-4 h-4 text-[#FC8019] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1C1917] truncate">
                        {pred.mainText?.text || pred.text?.text}
                      </p>
                      {pred.secondaryText?.text && (
                        <p className="text-xs text-[#665F57] truncate">{pred.secondaryText.text}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E8E3DC] bg-white hover:border-[#FC8019] hover:text-[#FC8019] text-xs font-semibold text-[#1C1917] whitespace-nowrap shrink-0 transition-colors"
        >
          <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
          <span>{locating ? 'Locating…' : 'Use My Location'}</span>
        </button>
      </div>

      {searchError && (
        <p className="text-xs text-[#B45309] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{searchError}</span>
        </p>
      )}

      {/* Interactive Google Map Canvas */}
      <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-[#E8E3DC] bg-[#F3EFEA]`}>
        {hasApiKey ? (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: value.lat, lng: value.lng }}
            defaultZoom={15}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={!compact}
            onClick={handleMapClick}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full"
          >
            <MapPanController lat={value.lat} lng={value.lng} />
            <AdvancedMarker
              position={{ lat: value.lat, lng: value.lng }}
              draggable
              onDragEnd={handlePinDragEnd}
              title="Drag to set exact delivery drop-off point"
            >
              <Pin
                background="#FC8019"
                borderColor="#9A3412"
                glyphColor="#FFFFFF"
                scale={1.15}
              />
            </AdvancedMarker>
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-[#665F57]">
            Google Maps API key not configured. Add <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> to load the interactive map.
          </div>
        )}
      </div>

      {/* Selected Address + optional flat/landmark input */}
      <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E8E3DC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#FC8019]">Pinned Drop-Off Address</p>
          <p className="text-sm font-semibold text-[#1C1917] truncate">{value.address}</p>
          <p className="text-[11px] text-[#665F57]">
            Tap anywhere on the map or drag the orange pin to adjust your exact spot.
          </p>
        </div>
      </div>

      {!compact && (
        <input
          type="text"
          value={landmark}
          onChange={(e) => {
            const next = e.target.value;
            setLandmark(next);
            onChange({ ...value, landmark: next.trim() || undefined });
          }}
          placeholder="Optional flat / gate / room / landmark (e.g., Gate 2, Floor 3)"
          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
        />
      )}
    </div>
  );
}
