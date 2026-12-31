/// <reference types="google.maps" />
import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  MapCameraChangedEvent,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { Check, Layers, X } from 'lucide-react';
import { ComputedRoute, LatLng, LiveNavigationState } from '../types/navigation';

interface GoogleMapCanvasProps {
  apiKey: string;
  isDark?: boolean;
  origin: LatLng;
  destination: LatLng;
  routes: ComputedRoute[];
  selectedRouteIndex: number;
  onSelectRoute: (index: number) => void;
  navState: LiveNavigationState;
  onMapClickPick?: (point: LatLng) => void;
  onMapLongPress?: (point: LatLng) => void;
  onOriginDragEnd?: (point: LatLng) => void;
  originAccuracyMeters?: number | null;
  focusOriginTrigger?: number;
  pickTarget: 'origin' | 'destination' | null;
  centerPinMode?: boolean;
  onCancelCenterPin?: () => void;
  onConfirmCenterPin?: (point: LatLng) => void;
  onFallbackToOsm?: (reason: string) => void;
  baseLayer: 'street' | 'satellite';
  onToggleBaseLayer: () => void;
}

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const RouteAndCameraController: React.FC<{
  origin: LatLng;
  routes: ComputedRoute[];
  selectedRouteIndex: number;
  onSelectRoute: (index: number) => void;
  navState: LiveNavigationState;
  originAccuracyMeters: number | null;
  focusOriginTrigger: number;
  centerPinMode: boolean;
}> = ({
  origin,
  routes,
  selectedRouteIndex,
  onSelectRoute,
  navState,
  originAccuracyMeters,
  focusOriginTrigger,
  centerPinMode,
}) => {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const accuracyCircleRef = useRef<google.maps.Circle | null>(null);
  const lastCenteredRouteIdRef = useRef<string | null>(null);
  const onSelectRouteRef = useRef(onSelectRoute);

  useEffect(() => {
    onSelectRouteRef.current = onSelectRoute;
  }, [onSelectRoute]);

  const activeRoute = routes[selectedRouteIndex] ?? null;
  const activeRouteId = activeRoute?.id ?? '';

  // Render route polylines imperatively via useRef (no DirectionsService / no useState overlays)
  useEffect(() => {
    if (!map) return;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    // Draw inactive alternatives first
    routes.forEach((route, idx) => {
      if (idx === selectedRouteIndex || route.geometry.length < 2) return;
      const altLine = new google.maps.Polyline({
        path: route.geometry.map((pt) => ({ lat: pt.lat, lng: pt.lng })),
        strokeColor: '#64748B',
        strokeOpacity: 0.55,
        strokeWeight: 5,
        zIndex: 1,
        map,
      });
      altLine.addListener('click', () => onSelectRouteRef.current(idx));
      polylinesRef.current.push(altLine);
    });

    // Draw active route with blue glow halo
    if (activeRoute && activeRoute.geometry.length >= 2) {
      const path = activeRoute.geometry.map((pt) => ({ lat: pt.lat, lng: pt.lng }));
      const glow = new google.maps.Polyline({
        path,
        strokeColor: '#0EA5E9',
        strokeOpacity: 0.28,
        strokeWeight: 12,
        zIndex: 2,
        clickable: false,
        map,
      });
      const core = new google.maps.Polyline({
        path,
        strokeColor: '#2563EB',
        strokeOpacity: 0.96,
        strokeWeight: 6,
        zIndex: 3,
        clickable: false,
        map,
      });
      polylinesRef.current.push(glow, core);

      if (
        navState.status === 'idle' &&
        !centerPinMode &&
        lastCenteredRouteIdRef.current !== activeRouteId
      ) {
        lastCenteredRouteIdRef.current = activeRouteId;
        const bounds = new google.maps.LatLngBounds();
        path.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
      }
    }

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routes, selectedRouteIndex, activeRoute, activeRouteId, navState.status, centerPinMode]);

  // Draw GPS accuracy circle via useRef
  useEffect(() => {
    if (!map) return;

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.setMap(null);
      accuracyCircleRef.current = null;
    }

    if (originAccuracyMeters && originAccuracyMeters > 0) {
      const color =
        originAccuracyMeters <= 30
          ? '#10B981'
          : originAccuracyMeters <= 100
          ? '#F59E0B'
          : '#EF4444';

      accuracyCircleRef.current = new google.maps.Circle({
        center: { lat: origin.lat, lng: origin.lng },
        radius: originAccuracyMeters,
        strokeColor: color,
        strokeOpacity: 0.72,
        strokeWeight: 1.5,
        fillColor: color,
        fillOpacity: 0.14,
        clickable: false,
        map,
      });
    }

    return () => {
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setMap(null);
        accuracyCircleRef.current = null;
      }
    };
  }, [map, origin.lat, origin.lng, originAccuracyMeters]);

  // Focus tightly on origin when requested
  useEffect(() => {
    if (!map || focusOriginTrigger === 0) return;
    const zoom =
      !originAccuracyMeters || originAccuracyMeters <= 25
        ? 19
        : originAccuracyMeters <= 80
        ? 17
        : 15;
    map.panTo({ lat: origin.lat, lng: origin.lng });
    map.setZoom(zoom);
  }, [map, focusOriginTrigger, origin.lat, origin.lng, originAccuracyMeters]);

  // Focus satellite zoom when entering Center-Pin precision mode
  useEffect(() => {
    if (!map || !centerPinMode) return;
    map.panTo({ lat: origin.lat, lng: origin.lng });
    const currentZoom = map.getZoom() ?? 16;
    if (currentZoom < 18) map.setZoom(18);
  }, [map, centerPinMode, origin.lat, origin.lng]);

  // Follow rider position while navigating or rerouting
  useEffect(() => {
    if (!map) return;
    if (navState.status === 'navigating' || navState.status === 'rerouting') {
      map.panTo({
        lat: navState.currentPosition.lat,
        lng: navState.currentPosition.lng,
      });
    }
  }, [map, navState.currentPosition.lat, navState.currentPosition.lng, navState.status]);

  return null;
};

const LoadingWatcher: React.FC<{ onFallbackToOsm?: (reason: string) => void }> = ({
  onFallbackToOsm,
}) => {
  const status = useApiLoadingStatus();
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (notifiedRef.current) return;
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
      notifiedRef.current = true;
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      onFallbackToOsm?.('Google Maps tidak dapat dimuat. Beralih ke peta OpenStreetMap.');
    }
  }, [status, onFallbackToOsm]);

  return null;
};

export const GoogleMapCanvas: React.FC<GoogleMapCanvasProps> = ({
  apiKey,
  isDark = false,
  origin,
  destination,
  routes,
  selectedRouteIndex,
  onSelectRoute,
  navState,
  onMapClickPick,
  onMapLongPress,
  onOriginDragEnd,
  originAccuracyMeters = null,
  focusOriginTrigger = 0,
  pickTarget,
  centerPinMode = false,
  onCancelCenterPin,
  onConfirmCenterPin,
  onFallbackToOsm,
  baseLayer,
  onToggleBaseLayer,
}) => {
  const [centerCoords, setCenterCoords] = useState<LatLng>(origin);
  const activeRoute = routes[selectedRouteIndex] ?? null;

  const handleCameraChanged = (ev: MapCameraChangedEvent) => {
    const c = ev.detail.center;
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
      setCenterCoords({ lat: c.lat, lng: c.lng });
    }
  };

  return (
    <APIProvider apiKey={apiKey} language="id" region="ID" libraries={['marker']}>
      <LoadingWatcher onFallbackToOsm={onFallbackToOsm} />
      <div className="relative w-full h-full min-h-[420px]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: origin.lat, lng: origin.lng }}
          defaultZoom={16}
          mapTypeId={baseLayer === 'satellite' ? 'hybrid' : 'roadmap'}
          colorScheme={isDark ? 'DARK' : 'LIGHT'}
          gestureHandling="greedy"
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={false}
          zoomControl={true}
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          onCameraChanged={handleCameraChanged}
          onClick={(ev) => {
            if (pickTarget && ev.detail.latLng && onMapClickPick) {
              onMapClickPick({ lat: ev.detail.latLng.lat, lng: ev.detail.latLng.lng });
            }
          }}
          onContextmenu={(ev) => {
            if (ev.detail.latLng && onMapLongPress) {
              ev.domEvent?.preventDefault?.();
              onMapLongPress({ lat: ev.detail.latLng.lat, lng: ev.detail.latLng.lng });
            }
          }}
          style={{ width: '100%', height: '100%', minHeight: '420px' }}
        >
          <RouteAndCameraController
            origin={origin}
            routes={routes}
            selectedRouteIndex={selectedRouteIndex}
            onSelectRoute={onSelectRoute}
            navState={navState}
            originAccuracyMeters={originAccuracyMeters}
            focusOriginTrigger={focusOriginTrigger}
            centerPinMode={centerPinMode}
          />

          {/* Origin Marker (Draggable when idle) */}
          <AdvancedMarker
            position={{ lat: origin.lat, lng: origin.lng }}
            draggable={navState.status === 'idle' && !centerPinMode}
            title={
              originAccuracyMeters
                ? `Titik Awal (±${originAccuracyMeters} m)`
                : 'Titik Awal · Geser pin untuk presisi'
            }
            onDragEnd={(ev) => {
              if (ev.latLng) {
                onOriginDragEnd?.({ lat: ev.latLng.lat(), lng: ev.latLng.lng() });
              }
            }}
            zIndex={900}
          >
            <div className="w-6 h-6 rounded-full bg-emerald-500/25 border-[2.5px] border-emerald-500 flex items-center justify-center shadow-[0_3px_12px_rgba(16,185,129,0.45)] cursor-grab translate-y-1/2">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
            </div>
          </AdvancedMarker>

          {/* Destination Marker */}
          <AdvancedMarker
            position={{ lat: destination.lat, lng: destination.lng }}
            title="Tujuan"
            zIndex={850}
          >
            <div className="w-5 h-5 rounded-full bg-red-500 border-[3px] border-white shadow-[0_4px_12px_rgba(239,68,68,0.45)] translate-y-1/2" />
          </AdvancedMarker>

          {/* Speed Camera / ETLE Markers along active route */}
          {activeRoute?.steps
            .filter((s) => s.hasSpeedCamera)
            .map((s) => (
              <AdvancedMarker
                key={`cam-${s.index}-${s.location.lat}`}
                position={{ lat: s.location.lat, lng: s.location.lng }}
                title={`ETLE / Batas ${s.speedLimitKmh ?? 50} km/j`}
                zIndex={800}
              >
                <div className="w-7 h-7 rounded-full bg-white border-[2.5px] border-red-500 flex items-center justify-center shadow-md text-xs translate-y-1/2">
                  📷
                </div>
              </AdvancedMarker>
            ))}

          {/* Live Blue Navigation Arrow */}
          <AdvancedMarker
            position={{ lat: navState.currentPosition.lat, lng: navState.currentPosition.lng }}
            title="Posisi Anda"
            zIndex={1000}
          >
            <div
              style={{
                transform: `translateY(50%) rotate(${Math.round(navState.headingDeg)}deg)`,
                transition: 'transform 180ms linear',
              }}
              className="w-9 h-9 rounded-full bg-white border-2 border-blue-100 shadow-[0_6px_18px_rgba(37,99,235,0.45)] flex items-center justify-center"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="#2563EB">
                <path d="M12 2L4.5 20.3L12 16.5L19.5 20.3L12 2Z" />
              </svg>
            </div>
          </AdvancedMarker>
        </GoogleMap>

        {/* Base Layer Toggle: Jalan / Satelit (Google Hybrid) */}
        <button
          type="button"
          onClick={onToggleBaseLayer}
          className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-md hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-blue-600" />
          {baseLayer === 'street' ? 'Satelit' : 'Peta jalan'}
        </button>

        {/* Grab/Gojek-Style Fixed Center Crosshair Pin Mode */}
        {centerPinMode && (
          <>
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <div className="relative -translate-y-4 flex flex-col items-center">
                <div className="px-2.5 py-1 mb-1 rounded-lg bg-slate-900/90 text-white text-[10px] font-bold shadow-lg whitespace-nowrap tabular-nums">
                  {centerCoords.lat.toFixed(6)}, {centerCoords.lng.toFixed(6)}
                </div>
                <div className="w-9 h-9 rounded-full bg-emerald-600 border-[3px] border-white shadow-[0_8px_20px_rgba(16,185,129,0.55)] flex items-center justify-center">
                  <div className="w-2.5 h-2.5 rounded-full bg-white" />
                </div>
                <div className="w-1 h-4 bg-emerald-600 rounded-b-full -mt-0.5 shadow" />
                <div className="w-3 h-1.5 rounded-full bg-black/35 blur-[1px]" />
              </div>
            </div>

            <div className="absolute bottom-6 inset-x-4 z-30 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onConfirmCenterPin?.(centerCoords)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-lg transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Tetapkan titik awal di sini
              </button>
              <button
                type="button"
                onClick={() => onCancelCenterPin?.()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold shadow-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
                Batal
              </button>
            </div>
          </>
        )}

        {pickTarget && !centerPinMode && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg whitespace-nowrap">
            Ketuk titik pada peta untuk menetapkan {pickTarget === 'origin' ? 'lokasi awal' : 'tujuan'}
          </div>
        )}
      </div>
    </APIProvider>
  );
};
