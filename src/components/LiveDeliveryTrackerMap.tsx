import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Crosshair,
  Store,
  MapPin,
  ShieldCheck,
  Star,
  Navigation,
  Maximize2,
} from 'lucide-react';
import type { DeliveryLocation } from '../types';

interface LiveDeliveryTrackerMapProps {
  destination: DeliveryLocation;
  restaurantName: string;
  restaurantOrigin?: { lat: number; lng: number };
  orderCode?: string;
  orderStage?: string;
  riderName?: string;
  riderVehicle?: string;
  isDelivered?: boolean;
  compact?: boolean;
}

function haversineKm(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const x =
    s1 * s1 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * s2 * s2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function computeBearingDeg(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
  const y = Math.sin(((b.lng - a.lng) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180);
  const x =
    Math.cos((a.lat * Math.PI) / 180) * Math.sin((b.lat * Math.PI) / 180) -
    Math.sin((a.lat * Math.PI) / 180) *
      Math.sin((b.lat * Math.PI) / 180) *
      Math.cos(((b.lng - a.lng) * Math.PI) / 180);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function buildFallbackPath(
  origin: google.maps.LatLngLiteral,
  dest: google.maps.LatLngLiteral,
  steps = 48
): google.maps.LatLngLiteral[] {
  const pts: google.maps.LatLngLiteral[] = [];
  const dLat = dest.lat - origin.lat;
  const dLng = dest.lng - origin.lng;
  const perpLat = -dLng * 0.14;
  const perpLng = dLat * 0.14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const curve = Math.sin(t * Math.PI);
    pts.push({
      lat: origin.lat + dLat * t + perpLat * curve,
      lng: origin.lng + dLng * t + perpLng * curve,
    });
  }
  return pts;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function RouteTrackLayer({
  origin,
  destination,
  onPathReady,
  riderPos,
  riderProgressIdx,
  followRider,
  recenterSignal,
}: {
  origin: google.maps.LatLngLiteral;
  destination: google.maps.LatLngLiteral;
  onPathReady: (pts: google.maps.LatLngLiteral[], distKm: number, durMins: number) => void;
  riderPos: google.maps.LatLngLiteral;
  riderProgressIdx: number;
  followRider: boolean;
  recenterSignal: number;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const fullPathRef = useRef<google.maps.LatLngLiteral[]>([]);
  const basePolylineRef = useRef<google.maps.Polyline | null>(null);
  const donePolylineRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onPathReadyRef = useRef(onPathReady);
  onPathReadyRef.current = onPathReady;

  const originLat = origin.lat;
  const originLng = origin.lng;
  const destLat = destination.lat;
  const destLng = destination.lng;

  useEffect(() => {
    if (!map) return;
    const requestKey = `${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(5)},${destLng.toFixed(5)}`;

    const applyPolylines = (pts: google.maps.LatLngLiteral[]) => {
      fullPathRef.current = pts;
      basePolylineRef.current?.setMap(null);
      donePolylineRef.current?.setMap(null);
      // Remaining road route (clean food-delivery charcoal dashed feel)
      basePolylineRef.current = new google.maps.Polyline({
        path: pts,
        strokeColor: '#334155',
        strokeOpacity: 0.4,
        strokeWeight: 5,
        geodesic: true,
        map,
      });
      // Active covered path (brand orange)
      donePolylineRef.current = new google.maps.Polyline({
        path: pts.slice(0, 1),
        strokeColor: '#FC8019',
        strokeOpacity: 1,
        strokeWeight: 6,
        geodesic: true,
        map,
      });
      const bounds = new google.maps.LatLngBounds();
      pts.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, { top: 68, right: 48, bottom: 56, left: 48 });
    };

    if (!routesLib) {
      const fb = buildFallbackPath({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng });
      const dist = haversineKm({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng }) * 1.25;
      applyPolylines(fb);
      onPathReadyRef.current(fb, dist, Math.max(6, Math.round(dist * 3.8)));
      return;
    }

    if (lastFetchedKeyRef.current === requestKey && fullPathRef.current.length > 0) {
      basePolylineRef.current?.setMap(map);
      donePolylineRef.current?.setMap(map);
      return;
    }

    let cancelled = false;
    const activePromise =
      inFlightRef.current?.key === requestKey
        ? inFlightRef.current.promise
        : routesLib.Route.computeRoutes({
            origin: { lat: originLat, lng: originLng },
            destination: { lat: destLat, lng: destLng },
            travelMode: 'DRIVING',
            fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
          });

    inFlightRef.current = { key: requestKey, promise: activePromise };

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;

        const r = routes?.[0];
        const rawPath = r?.path;
        if (!rawPath || rawPath.length < 2) {
          const fb = buildFallbackPath({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng });
          const dist = haversineKm({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng }) * 1.25;
          applyPolylines(fb);
          onPathReadyRef.current(fb, dist, Math.max(6, Math.round(dist * 3.8)));
          return;
        }

        const pts: google.maps.LatLngLiteral[] = rawPath.map((pt) => {
          if (typeof pt.toJSON === 'function') {
            const j = pt.toJSON();
            return { lat: j.lat, lng: j.lng };
          }
          return { lat: pt.lat, lng: pt.lng };
        });

        applyPolylines(pts);
        const distKm = (r.distanceMeters ?? 0) / 1000 || haversineKm({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng });
        const durMins = Math.max(3, Math.round((r.durationMillis ?? 0) / 60000) || Math.round(distKm * 3.5));
        onPathReadyRef.current(pts, distKm, durMins);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null;
        lastFetchedKeyRef.current = requestKey;
        const msg = String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        const fb = buildFallbackPath({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng });
        const dist = haversineKm({ lat: originLat, lng: originLng }, { lat: destLat, lng: destLng }) * 1.25;
        applyPolylines(fb);
        onPathReadyRef.current(fb, dist, Math.max(6, Math.round(dist * 3.8)));
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    const pts = fullPathRef.current;
    if (!donePolylineRef.current || pts.length < 2) return;
    const trail = pts.slice(0, Math.max(1, riderProgressIdx + 1));
    trail.push(riderPos);
    donePolylineRef.current.setPath(trail);
  }, [riderPos, riderProgressIdx]);

  useEffect(() => {
    if (map && followRider) {
      map.panTo(riderPos);
    }
  }, [map, followRider, riderPos]);

  useEffect(() => {
    if (!map || recenterSignal === 0 || fullPathRef.current.length < 2) return;
    const bounds = new google.maps.LatLngBounds();
    fullPathRef.current.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { top: 68, right: 48, bottom: 56, left: 48 });
  }, [map, recenterSignal]);

  useEffect(() => {
    return () => {
      basePolylineRef.current?.setMap(null);
      donePolylineRef.current?.setMap(null);
    };
  }, []);

  return null;
}

/**
 * Clean food-delivery-app style live Google Maps rider tracker.
 * Runs automatically with no pause/play/speed/restart controls — mirroring real
 * Swiggy/Zomato/Uber Eats delivery tracking with Follow Rider & Fit Route controls.
 */
export function LiveDeliveryTrackerMap({
  destination,
  restaurantName,
  restaurantOrigin,
  orderCode,
  orderStage,
  riderName = 'Rohan Verma',
  riderVehicle = 'EV Scooter · KA-01-EQ-4418',
  isDelivered = false,
  compact = false,
}: LiveDeliveryTrackerMapProps) {
  const origin = useMemo<google.maps.LatLngLiteral>(
    () =>
      restaurantOrigin || {
        lat: Number((destination.lat + 0.017).toFixed(6)),
        lng: Number((destination.lng - 0.021).toFixed(6)),
      },
    [restaurantOrigin, destination.lat, destination.lng]
  );

  const [path, setPath] = useState<google.maps.LatLngLiteral[]>(() =>
    buildFallbackPath(origin, { lat: destination.lat, lng: destination.lng })
  );
  const [totalDistKm, setTotalDistKm] = useState(2.4);
  const [totalDurMins, setTotalDurMins] = useState(11);

  const [progress, setProgress] = useState(isDelivered ? 1 : 0.08);
  const [followRider, setFollowRider] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [showRiderInfo, setShowRiderInfo] = useState(false);

  const hasApiKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    if (isDelivered) {
      setProgress(1);
    }
  }, [isDelivered]);

  // Continuous live delivery movement along the computed road route (no pause/play controls)
  useEffect(() => {
    if (isDelivered || path.length < 2) return;

    let rafId = 0;
    let lastTs = performance.now();
    // Smooth realistic city delivery traversal (~90s across route)
    const ratePerMs = 1 / 90000;

    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTs);
      lastTs = now;
      setProgress((prev) => {
        if (prev >= 1) return 1;
        return Math.min(1, prev + dt * ratePerMs);
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isDelivered, path.length]);

  const { riderPos, segmentIdx, headingDeg } = useMemo(() => {
    if (path.length < 2) {
      return { riderPos: origin, segmentIdx: 0, headingDeg: 0 };
    }
    const maxIdx = path.length - 1;
    const scaled = Math.max(0, Math.min(maxIdx, progress * maxIdx));
    const idx = Math.min(maxIdx - 1, Math.floor(scaled));
    const frac = scaled - idx;
    const a = path[idx];
    const b = path[idx + 1];
    return {
      riderPos: {
        lat: a.lat + (b.lat - a.lat) * frac,
        lng: a.lng + (b.lng - a.lng) * frac,
      },
      segmentIdx: idx,
      headingDeg: computeBearingDeg(a, b),
    };
  }, [path, progress, origin]);

  const distRemainingKm = Math.max(0, totalDistKm * (1 - progress));
  const etaMins = isDelivered || progress >= 1 ? 0 : Math.max(1, Math.ceil(totalDurMins * (1 - progress)));

  const statusHeadline = isDelivered
    ? 'Delivered & OTP Verified'
    : progress >= 1
      ? 'Rider has arrived — Share OTP'
      : progress >= 0.8
        ? 'Arriving shortly at your pin'
        : progress >= 0.12
          ? 'On the way to your location'
          : 'Picked up from kitchen';

  const milestoneStep = isDelivered ? 3 : progress >= 0.85 ? 2 : progress >= 0.12 ? 1 : 0;

  return (
    <div className="cb-card overflow-hidden bg-white">
      {/* Live Food-Delivery Map Viewport */}
      <div className={`relative w-full ${compact ? 'h-64' : 'h-[360px] sm:h-[420px]'} bg-[#F3EFEA]`}>
        {hasApiKey ? (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={riderPos}
            defaultZoom={14}
            gestureHandling="greedy"
            disableDefaultUI
            zoomControl
            clickableIcons={false}
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            rotateControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full"
          >
            <RouteTrackLayer
              origin={origin}
              destination={{ lat: destination.lat, lng: destination.lng }}
              onPathReady={(pts, distKm, durMins) => {
                setPath(pts);
                setTotalDistKm(distKm);
                setTotalDurMins(durMins);
              }}
              riderPos={riderPos}
              riderProgressIdx={segmentIdx}
              followRider={followRider}
              recenterSignal={recenterSignal}
            />

            {/* Hotel / Restaurant Origin Pin */}
            <AdvancedMarker position={origin} title={restaurantName}>
              <div className="flex flex-col items-center">
                <div className="w-9 h-9 rounded-full bg-[#1C1917] text-white border-2 border-white shadow-lg flex items-center justify-center">
                  <Store className="w-4 h-4" />
                </div>
                <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#1C1917] text-white text-[10px] font-semibold shadow whitespace-nowrap max-w-[110px] truncate">
                  {restaurantName}
                </span>
              </div>
            </AdvancedMarker>

            {/* Delivery Destination Pin */}
            <AdvancedMarker
              position={{ lat: destination.lat, lng: destination.lng }}
              title={destination.address}
            >
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-full bg-[#15803D] text-white border-[3px] border-white shadow-lg flex items-center justify-center">
                  <MapPin className="w-4 h-4" />
                </div>
                <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#15803D] text-white text-[10px] font-semibold shadow whitespace-nowrap">
                  Drop-off
                </span>
              </div>
            </AdvancedMarker>

            {/* Continuous Live Rider Marker */}
            <AdvancedMarker
              position={riderPos}
              onClick={() => setShowRiderInfo((v) => !v)}
              title={riderName}
              zIndex={40}
            >
              <div className="relative flex items-center justify-center">
                {!isDelivered && (
                  <span className="absolute w-14 h-14 rounded-full bg-[#FC8019]/25 animate-ping" />
                )}
                <div
                  className={`relative w-11 h-11 rounded-full text-white border-[3px] border-white shadow-[0_8px_24px_rgba(252,128,25,0.5)] flex items-center justify-center transition-transform duration-150 ${
                    isDelivered ? 'bg-[#15803D]' : 'bg-[#FC8019]'
                  }`}
                  style={{
                    transform: isDelivered
                      ? 'none'
                      : `rotate(${Math.min(20, Math.max(-20, (headingDeg - 90) * 0.14))}deg)`,
                  }}
                >
                  {isDelivered ? <ShieldCheck className="w-5 h-5" /> : <Bike className="w-5 h-5" />}
                </div>
              </div>
            </AdvancedMarker>

            {showRiderInfo && (
              <InfoWindow position={riderPos} onCloseClick={() => setShowRiderInfo(false)}>
                <div className="text-xs space-y-0.5 p-0.5 text-[#1C1917]">
                  <p className="font-bold">{riderName}</p>
                  <p className="text-[#665F57]">{riderVehicle}</p>
                  <p className="font-mono text-[11px]">
                    {isDelivered ? 'Handover completed' : `${distRemainingKm.toFixed(2)} km away`}
                  </p>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6 text-sm text-[#665F57] text-center">
            Configure <code className="font-mono mx-1">VITE_GOOGLE_MAPS_API_KEY</code> to view live map tracking.
          </div>
        )}

        {/* Top Floating ETA Card (Food-Delivery App Style) */}
        <div className="absolute top-3.5 left-3.5 right-3.5 flex items-start justify-between gap-2 pointer-events-none">
          <div
            className={`pointer-events-auto px-4 py-2.5 rounded-2xl shadow-lg backdrop-blur-md border ${
              isDelivered
                ? 'bg-[#15803D]/95 border-[#15803D] text-white'
                : 'bg-[#1C1917]/92 border-white/10 text-white'
            }`}
          >
            <p className="text-[11px] font-medium text-white/80 flex items-center gap-1.5">
              <Navigation className="w-3 h-3 text-[#FC8019]" />
              <span>{orderCode ? `Order ${orderCode}` : orderStage || 'Live Delivery'}</span>
            </p>
            <p className="text-base sm:text-lg font-extrabold leading-tight mt-0.5">
              {isDelivered
                ? 'Delivered ✓'
                : etaMins === 0
                  ? 'Arrived at Drop-off'
                  : `Arriving in ${etaMins} min`}
            </p>
            {!isDelivered && (
              <p className="text-[11px] text-white/75 tabular-nums">
                {distRemainingKm.toFixed(2)} km away · {statusHeadline}
              </p>
            )}
          </div>

          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setFollowRider((f) => !f)}
              title="Follow delivery partner"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold shadow-md border backdrop-blur-md transition-colors ${
                followRider
                  ? 'bg-[#FC8019] border-[#FC8019] text-white'
                  : 'bg-white/95 border-[#E8E3DC] text-[#1C1917] hover:bg-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{followRider ? 'Following' : 'Track Rider'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFollowRider(false);
                setRecenterSignal((c) => c + 1);
              }}
              title="Show full route"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold shadow-md border border-[#E8E3DC] bg-white/95 text-[#1C1917] hover:bg-white transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Full Route</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sleek Food-Delivery Rider & Progress Footer (Zero pause/play controls) */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Progress Steps */}
        <div className="grid grid-cols-4 gap-2 text-center">
          {['Picked Up', 'On the Way', 'Arriving', 'Delivered'].map((label, idx) => {
            const done = idx <= milestoneStep;
            return (
              <div key={label} className="space-y-1.5">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    done
                      ? isDelivered
                        ? 'bg-[#15803D]'
                        : 'bg-[#FC8019]'
                      : 'bg-[#E8E3DC]'
                  }`}
                />
                <p
                  className={`text-[11px] font-semibold ${
                    done ? 'text-[#1C1917]' : 'text-[#665F57]'
                  }`}
                >
                  {label}
                </p>
              </div>
            );
          })}
        </div>

        {/* Rider Info Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0EBE4]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center text-white shrink-0 ${
                isDelivered ? 'bg-[#15803D]' : 'bg-[#FC8019]'
              }`}
            >
              <Bike className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-[#1C1917] truncate">{riderName}</p>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-bold text-[#15803D]">
                  <Star className="w-3 h-3 fill-[#15803D]" /> 4.9
                </span>
              </div>
              <p className="text-xs text-[#665F57] truncate">
                {riderVehicle} · Delivering to {destination.address}
              </p>
            </div>
          </div>

          <span
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0 ${
              isDelivered
                ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                : 'bg-[#FFF4EB] text-[#9A3412] border border-[#FFE3CC]'
            }`}
          >
            {isDelivered ? 'Verified Handover ✓' : 'Live GPS Tracking'}
          </span>
        </div>
      </div>
    </div>
  );
}
