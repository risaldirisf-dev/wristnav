import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Check, Layers, X } from 'lucide-react';
import { ComputedRoute, LatLng, LiveNavigationState } from '../types/navigation';
import { GoogleMapCanvas } from './GoogleMapCanvas';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

interface LiveMapViewProps {
  isDark?: boolean;
  origin: LatLng;
  destination: LatLng;
  routes: ComputedRoute[];
  selectedRouteIndex: number;
  onSelectRoute: (index: number) => void;
  navState: LiveNavigationState;
  onMapClickPick?: (point: LatLng) => void;
  onOriginDragEnd?: (point: LatLng) => void;
  originAccuracyMeters?: number | null;
  focusOriginTrigger?: number;
  pickTarget: 'origin' | 'destination' | null;
  centerPinMode?: boolean;
  onCancelCenterPin?: () => void;
  onConfirmCenterPin?: (point: LatLng) => void;
}

export const LiveMapView: React.FC<LiveMapViewProps> = ({
  isDark = false,
  origin,
  destination,
  routes,
  selectedRouteIndex,
  onSelectRoute,
  navState,
  onMapClickPick,
  onOriginDragEnd,
  originAccuracyMeters = null,
  focusOriginTrigger = 0,
  pickTarget,
  centerPinMode = false,
  onCancelCenterPin,
  onConfirmCenterPin,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const streetTileRef = useRef<L.TileLayer | null>(null);
  const satelliteTileRef = useRef<L.TileLayer | null>(null);
  const satelliteLabelsRef = useRef<L.TileLayer | null>(null);
  const routesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const lastCenteredRouteIdRef = useRef<string | null>(null);
  const onOriginDragEndRef = useRef(onOriginDragEnd);

  const [provider, setProvider] = useState<'google' | 'osm'>(
    GOOGLE_MAPS_API_KEY ? 'google' : 'osm'
  );
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [baseLayer, setBaseLayer] = useState<'street' | 'satellite'>('street');
  const [centerCoords, setCenterCoords] = useState<LatLng>(origin);
  const useGoogle = provider === 'google' && Boolean(GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    onOriginDragEndRef.current = onOriginDragEnd;
  }, [onOriginDragEnd]);

  // Automatically switch to Satellite view when user opens Center-Pin precision mode
  useEffect(() => {
    if (centerPinMode) {
      setBaseLayer('satellite');
      const map = mapRef.current;
      if (map) {
        map.setView([origin.lat, origin.lng], Math.max(map.getZoom(), 18), { animate: true });
        setCenterCoords({ lat: origin.lat, lng: origin.lng });
      }
    }
  }, [centerPinMode, origin.lat, origin.lng]);

  // Initialize Leaflet Map only when OSM fallback is active (mutually exclusive from Google Maps)
  useEffect(() => {
    if (useGoogle || !containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [origin.lat, origin.lng],
      zoom: 16,
      maxZoom: 20,
      zoomControl: true,
      attributionControl: true,
    });

    streetTileRef.current = L.tileLayer(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
      {
        maxZoom: 20,
        maxNativeZoom: 19,
        subdomains: 'abcd',
        attribution: '&copy; OpenStreetMap &copy; CARTO',
      }
    ).addTo(map);

    satelliteTileRef.current = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 20,
        maxNativeZoom: 19,
        attribution: '&copy; Esri Satellite',
      }
    );

    satelliteLabelsRef.current = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 20,
        maxNativeZoom: 19,
        opacity: 0.72,
      }
    );

    routesLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('move', () => {
      const c = map.getCenter();
      setCenterCoords({ lat: c.lat, lng: c.lng });
    });

    return () => {
      map.remove();
      mapRef.current = null;
      streetTileRef.current = null;
      satelliteTileRef.current = null;
      satelliteLabelsRef.current = null;
      routesLayerRef.current = null;
      markersLayerRef.current = null;
      accuracyCircleRef.current = null;
      riderMarkerRef.current = null;
    };
  }, [useGoogle]);

  // Switch between Street (OSM) and Satellite (Esri World Imagery)
  useEffect(() => {
    const map = mapRef.current;
    const street = streetTileRef.current;
    const sat = satelliteTileRef.current;
    const labels = satelliteLabelsRef.current;
    if (!map || !street || !sat || !labels) return;

    if (baseLayer === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
      if (!map.hasLayer(labels)) labels.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (map.hasLayer(labels)) map.removeLayer(labels);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [baseLayer, useGoogle]);

  // Swap CartoDB Voyager (light) <-> Dark Matter (dark) when theme toggles
  useEffect(() => {
    const street = streetTileRef.current;
    if (!street) return;
    street.setUrl(
      isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
    );
  }, [isDark, useGoogle]);

  // Click-to-pick origin/destination
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e: L.LeafletMouseEvent) => {
      if (pickTarget && onMapClickPick) {
        onMapClickPick({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    };
    map.on('click', handler);
    map.getContainer().style.cursor = pickTarget ? 'crosshair' : '';

    return () => {
      map.off('click', handler);
    };
  }, [pickTarget, onMapClickPick, useGoogle]);

  // Focus tightly on origin when user requests precise GPS lock or selects address
  useEffect(() => {
    const map = mapRef.current;
    if (!map || focusOriginTrigger === 0) return;
    const zoom =
      !originAccuracyMeters || originAccuracyMeters <= 25
        ? 19
        : originAccuracyMeters <= 80
        ? 17
        : 15;
    map.setView([origin.lat, origin.lng], zoom, { animate: true });
  }, [focusOriginTrigger, origin.lat, origin.lng, originAccuracyMeters]);

  // Draw GPS accuracy uncertainty circle around origin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }

    if (originAccuracyMeters && originAccuracyMeters > 0) {
      const color =
        originAccuracyMeters <= 30
          ? '#10B981'
          : originAccuracyMeters <= 100
          ? '#F59E0B'
          : '#EF4444';

      accuracyCircleRef.current = L.circle([origin.lat, origin.lng], {
        radius: originAccuracyMeters,
        color,
        weight: 1.5,
        opacity: 0.72,
        fillColor: color,
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(map);
    }
  }, [origin.lat, origin.lng, originAccuracyMeters, useGoogle]);

  // Draw route polylines & origin/destination markers
  useEffect(() => {
    const map = mapRef.current;
    const routesLayer = routesLayerRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !routesLayer || !markersLayer) return;

    routesLayer.clearLayers();
    markersLayer.clearLayers();

    // Draw inactive alternatives first
    routes.forEach((route, idx) => {
      if (idx === selectedRouteIndex) return;
      const latlngs = route.geometry.map((p) => [p.lat, p.lng] as [number, number]);
      const altLine = L.polyline(latlngs, {
        color: '#64748B',
        weight: 5,
        opacity: 0.55,
        dashArray: '8 6',
      }).addTo(routesLayer);
      altLine.on('click', () => onSelectRoute(idx));
    });

    // Draw active selected route on top (Signature blue)
    const activeRoute = routes[selectedRouteIndex];
    if (activeRoute && activeRoute.geometry.length > 0) {
      const latlngs = activeRoute.geometry.map((p) => [p.lat, p.lng] as [number, number]);
      L.polyline(latlngs, {
        color: '#0EA5E9',
        weight: 11,
        opacity: 0.28,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routesLayer);
      L.polyline(latlngs, {
        color: '#2563EB',
        weight: 6,
        opacity: 0.96,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(routesLayer);

      // Speed camera markers along route
      activeRoute.steps
        .filter((s) => s.hasSpeedCamera)
        .forEach((s) => {
          const camIcon = L.divIcon({
            className: '',
            html: `<div style="width:26px;height:26px;border-radius:9999px;background:#fff;border:2.5px solid #ef4444;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.22);font-size:12px;">📷</div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          });
          L.marker([s.location.lat, s.location.lng], { icon: camIcon })
            .bindTooltip(`ETLE / Batas ${s.speedLimitKmh} km/j`, { direction: 'top' })
            .addTo(markersLayer);
        });

      // Fit bounds only when route changes and not actively navigating or calibrating pin
      if (
        navState.status === 'idle' &&
        !centerPinMode &&
        lastCenteredRouteIdRef.current !== activeRoute.id
      ) {
        lastCenteredRouteIdRef.current = activeRoute.id;
        map.fitBounds(L.latLngBounds(latlngs), { padding: [48, 48], maxZoom: 16 });
      }
    }

    // Draggable precise Origin marker (with exact center dot)
    const originIcon = L.divIcon({
      className: '',
      html: `<div title="Geser untuk presisi lokasi awal" style="width:24px;height:24px;border-radius:9999px;background:rgba(16,185,129,0.24);border:2.5px solid #10B981;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(16,185,129,0.45);cursor:grab;"><div style="width:9px;height:9px;border-radius:9999px;background:#10B981;border:2px solid #fff;"></div></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    const originMarker = L.marker([origin.lat, origin.lng], {
      icon: originIcon,
      draggable: navState.status === 'idle' && !centerPinMode,
      zIndexOffset: 900,
    })
      .bindTooltip(
        originAccuracyMeters
          ? `Titik Awal (±${originAccuracyMeters} m)`
          : 'Titik Awal · Geser pin untuk presisi',
        { direction: 'top' }
      )
      .addTo(markersLayer);

    originMarker.on('dragend', () => {
      const pos = originMarker.getLatLng();
      onOriginDragEndRef.current?.({ lat: pos.lat, lng: pos.lng });
    });

    // Destination marker
    const destIcon = L.divIcon({
      className: '',
      html: `<div style="width:22px;height:22px;border-radius:9999px;background:#EF4444;border:3px solid #fff;box-shadow:0 4px 12px rgba(239,68,68,0.45);"></div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    L.marker([destination.lat, destination.lng], { icon: destIcon })
      .bindTooltip('Tujuan', { direction: 'top' })
      .addTo(markersLayer);
  }, [
    routes,
    selectedRouteIndex,
    origin,
    destination,
    onSelectRoute,
    navState.status,
    originAccuracyMeters,
    centerPinMode,
    useGoogle,
  ]);

  // Update rider blue navigation arrow marker smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const arrowHtml = `
      <div style="width:36px;height:36px;border-radius:9999px;background:#FFFFFF;border:2px solid #DBEAFE;box-shadow:0 6px 18px rgba(37,99,235,0.45);display:flex;align-items:center;justify-content:center;transform:rotate(${Math.round(
        navState.headingDeg
      )}deg);transition:transform 180ms linear;">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="#2563EB">
          <path d="M12 2L4.5 20.3L12 16.5L19.5 20.3L12 2Z"></path>
        </svg>
      </div>
    `;

    const riderIcon = L.divIcon({
      className: '',
      html: arrowHtml,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    if (!riderMarkerRef.current) {
      riderMarkerRef.current = L.marker([navState.currentPosition.lat, navState.currentPosition.lng], {
        icon: riderIcon,
        zIndexOffset: 1000,
      }).addTo(map);
    } else {
      riderMarkerRef.current.setLatLng([navState.currentPosition.lat, navState.currentPosition.lng]);
      riderMarkerRef.current.setIcon(riderIcon);
    }

    if (navState.status === 'navigating' || navState.status === 'rerouting') {
      map.panTo([navState.currentPosition.lat, navState.currentPosition.lng], {
        animate: true,
        duration: 0.35,
      });
    }
  }, [navState.currentPosition, navState.headingDeg, navState.status, useGoogle]);

  if (useGoogle) {
    return (
      <div className="relative w-full h-full min-h-[420px] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
        <GoogleMapCanvas
          apiKey={GOOGLE_MAPS_API_KEY}
          isDark={isDark}
          origin={origin}
          destination={destination}
          routes={routes}
          selectedRouteIndex={selectedRouteIndex}
          onSelectRoute={onSelectRoute}
          navState={navState}
          onMapClickPick={onMapClickPick}
          onOriginDragEnd={onOriginDragEnd}
          originAccuracyMeters={originAccuracyMeters}
          focusOriginTrigger={focusOriginTrigger}
          pickTarget={pickTarget}
          centerPinMode={centerPinMode}
          onCancelCenterPin={onCancelCenterPin}
          onConfirmCenterPin={onConfirmCenterPin}
          baseLayer={baseLayer}
          onToggleBaseLayer={() =>
            setBaseLayer((prev) => (prev === 'street' ? 'satellite' : 'street'))
          }
          onFallbackToOsm={(reason) => {
            setFallbackNotice(reason);
            setProvider('osm');
          }}
        />

        {/* Provider Switcher: Google Maps / OSM */}
        <div className="absolute top-3 left-3 z-20 inline-flex rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-0.5 shadow-md text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setProvider('google')}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white cursor-pointer"
          >
            Google Maps
          </button>
          <button
            type="button"
            onClick={() => setProvider('osm')}
            className="px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            OSM
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full min-h-[420px] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 ${
        baseLayer === 'satellite' ? 'satellite-active' : ''
      }`}
    >
      <div ref={containerRef} className="w-full h-full min-h-[420px]" />

      {/* Provider Switcher when key is available */}
      {GOOGLE_MAPS_API_KEY && (
        <div className="absolute top-3 left-3 z-[500] inline-flex rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 p-0.5 shadow-md text-[11px] font-bold">
          <button
            type="button"
            onClick={() => {
              setFallbackNotice(null);
              setProvider('google');
            }}
            className="px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            Google Maps
          </button>
          <button
            type="button"
            onClick={() => setProvider('osm')}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white cursor-pointer"
          >
            OSM
          </button>
        </div>
      )}

      {fallbackNotice && (
        <div className="absolute bottom-3 left-3 right-3 z-[500] px-3 py-2 rounded-xl bg-amber-50/95 border border-amber-200 text-amber-900 text-xs font-medium shadow">
          {fallbackNotice}
        </div>
      )}

      {/* Base Layer Toggle: Jalan / Satelit */}
      <button
        type="button"
        onClick={() => setBaseLayer((prev) => (prev === 'street' ? 'satellite' : 'street'))}
        className="absolute top-3 right-3 z-[500] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-md hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        <Layers className="w-3.5 h-3.5 text-blue-600" />
        {baseLayer === 'street' ? 'Satelit' : 'Peta jalan'}
      </button>

      {/* Grab/Gojek-Style Fixed Center Crosshair Pin Mode */}
      {centerPinMode && (
        <>
          <div className="pointer-events-none absolute inset-0 z-[520] flex items-center justify-center">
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

          <div className="absolute bottom-4 inset-x-4 z-[530] flex flex-wrap items-center justify-center gap-2">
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
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[500] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg whitespace-nowrap">
          Ketuk titik pada peta untuk menetapkan {pickTarget === 'origin' ? 'lokasi awal' : 'tujuan'}
        </div>
      )}
    </div>
  );
};
