import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bike,
  Bluetooth,
  BluetoothConnected,
  Car,
  Code2,
  Compass,
  Crosshair,
  Footprints,
  History,
  Home,
  LocateFixed,
  MapPin,
  Moon,
  Navigation,
  Pause,
  Play,
  Route,
  Search,
  Settings,
  Square,
  Sun,
  Zap,
} from 'lucide-react';
import {
  AppTab,
  BleDeviceState,
  ComputedRoute,
  DEFAULT_WATCH_SETTINGS,
  LatLng,
  LiveNavigationState,
  PlaceSuggestion,
  TransportMode,
  TripRecord,
  WatchSettings,
} from './types/navigation';
import {
  accuracyQualityLabel,
  acquirePreciseLocation,
  calculateRoutes,
  formatDistance,
  formatDuration,
  formatEtaClock,
  haversineMeters,
  INDONESIA_PRESETS,
  maneuverArrowGlyph,
  maneuverShortLabel,
  minDistanceToRouteMeters,
  MODE_AVG_SPEED_KMH,
  MODE_LABELS,
  parseCoordinatesOrMapsUrl,
  pointAlongRoute,
  reverseGeocodeIndonesia,
  searchIndonesianPlaces,
} from './services/routing';
import { triggerHapticPulse } from './services/haptics';
import { LiveMapView } from './components/LiveMapView';
import { RedmiWatchPreview } from './components/RedmiWatchPreview';
import { SettingsView } from './components/SettingsView';
import { ConnectionView } from './components/ConnectionView';
import { HistoryView } from './components/HistoryView';
import { AndroidProjectView } from './components/AndroidProjectView';
import { AppLogo } from './components/AppLogo';

const STORAGE_SETTINGS_KEY = 'wristnav_settings_v1';
const STORAGE_HISTORY_KEY = 'wristnav_history_v1';
const STORAGE_THEME_KEY = 'wristnav_theme_v1';
const STORAGE_ORIGIN_KEY = 'wristnav_origin_v1';

function loadSavedOrigin(fallback: PlaceSuggestion): {
  place: PlaceSuggestion;
  accuracyMeters: number | null;
} {
  try {
    const raw = localStorage.getItem(STORAGE_ORIGIN_KEY);
    if (!raw) return { place: fallback, accuracyMeters: null };
    const parsed = JSON.parse(raw) as { place?: PlaceSuggestion; accuracyMeters?: number | null };
    if (parsed.place && Number.isFinite(parsed.place.lat) && Number.isFinite(parsed.place.lng)) {
      return {
        place: parsed.place,
        accuracyMeters: typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : null,
      };
    }
  } catch {
    // Ignore invalid storage
  }
  return { place: fallback, accuracyMeters: null };
}

function loadSavedSettings(): WatchSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_WATCH_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WatchSettings>;
    return {
      ...DEFAULT_WATCH_SETTINGS,
      ...parsed,
      vibrationThresholds:
        Array.isArray(parsed.vibrationThresholds) && parsed.vibrationThresholds.length > 0
          ? parsed.vibrationThresholds
          : DEFAULT_WATCH_SETTINGS.vibrationThresholds,
    };
  } catch {
    return DEFAULT_WATCH_SETTINGS;
  }
}

function loadSavedHistory(): TripRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TripRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('beranda');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [settings, setSettings] = useState<WatchSettings>(loadSavedSettings);
  const [tripHistory, setTripHistory] = useState<TripRecord[]>(loadSavedHistory);

  const [bleState, setBleState] = useState<BleDeviceState>({
    connected: true,
    deviceName: 'Redmi Watch 5 Active (Simulasi Bridge)',
    deviceId: 'RW5A-SIM-M2351W1',
    batteryPercent: 84,
    rssiDbm: -61,
    modeLabel: 'Mi Fitness Notification Bridge',
    lastSyncTime: new Date().toLocaleTimeString('id-ID'),
    reconnecting: false,
  });

  // Search & Route Planning
  const defaultPreset = INDONESIA_PRESETS[0];
  const initialOriginData = useRef(loadSavedOrigin(defaultPreset.origin)).current;
  const [origin, setOrigin] = useState<PlaceSuggestion>(initialOriginData.place);
  const [originAccuracyMeters, setOriginAccuracyMeters] = useState<number | null>(
    initialOriginData.accuracyMeters
  );
  const [isLocatingOrigin, setIsLocatingOrigin] = useState(false);
  const [locateProgressText, setLocateProgressText] = useState<string | null>(null);
  const [focusOriginTrigger, setFocusOriginTrigger] = useState(0);
  const [centerPinMode, setCenterPinMode] = useState(false);

  const [destination, setDestination] = useState<PlaceSuggestion>(defaultPreset.destination);
  const [originQuery, setOriginQuery] = useState(initialOriginData.place.name);
  const [destQuery, setDestQuery] = useState(defaultPreset.destination.name);
  const [originSuggestions, setOriginSuggestions] = useState<PlaceSuggestion[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<PlaceSuggestion[]>([]);
  const [activeSearchField, setActiveSearchField] = useState<'origin' | 'destination' | null>(null);
  const [pickTarget, setPickTarget] = useState<'origin' | 'destination' | null>(null);

  const [mode, setMode] = useState<TransportMode>('motorcycle');
  const [routes, setRoutes] = useState<ComputedRoute[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [isRouting, setIsRouting] = useState(false);
  const [routeNotice, setRouteNotice] = useState<string | null>(null);

  // Live Navigation & Haptics State
  const [isVibrating, setIsVibrating] = useState(false);
  const [miFitnessPreview, setMiFitnessPreview] = useState<{ title: string; body: string } | null>(null);
  const [rerouteCount, setRerouteCount] = useState(0);

  const [navState, setNavState] = useState<LiveNavigationState>({
    status: 'idle',
    useRealGps: false,
    isSimulating: false,
    simSpeedMultiplier: 3,
    currentPosition: { lat: initialOriginData.place.lat, lng: initialOriginData.place.lng },
    headingDeg: 190,
    currentSpeedKmh: 0,
    speedLimitKmh: 50,
    traveledMeters: 0,
    remainingMeters: 2400,
    remainingSeconds: 420,
    etaText: formatEtaClock(420),
    nextTurnDistanceMeters: 150,
    nextTurnManeuver: 'left',
    nextStreetName: 'Jl. M.H. Thamrin',
    currentStreetName: 'Jl. Medan Merdeka Barat',
    cameraDistanceMeters: 320,
    offRouteMeters: 0,
    lastVibrationAlert: null,
    gpsAccuracyMeters: null,
    blePacketsSent: 0,
  });

  const triggeredHapticsRef = useRef<Set<string>>(new Set());
  const gpsWatchIdRef = useRef<number | null>(null);
  const simProgressRef = useRef<number>(0);

  const activeRoute = routes[selectedRouteIndex] ?? null;

  // Theme sync
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota
    }
  }, [isDark]);

  // Persist settings & history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(tripHistory));
    } catch {
      // Ignore
    }
  }, [tripHistory]);

  // Compute routes whenever origin, destination, or transport mode changes
  const computeRoutes = useCallback(
    async (orig: LatLng, dest: LatLng, transport: TransportMode, keepNav = false) => {
      setIsRouting(true);
      setRouteNotice(null);
      try {
        const result = await calculateRoutes(orig, dest, transport);
        setRoutes(result);
        setSelectedRouteIndex(0);
        const primary = result[0];
        if (primary) {
          const firstTurn = primary.steps[1] ?? primary.steps[0];
          const initPoint = pointAlongRoute(primary.geometry, 0);
          setNavState((prev) => ({
            ...prev,
            status: keepNav ? 'navigating' : prev.status === 'navigating' ? 'idle' : prev.status,
            currentPosition: initPoint.position,
            headingDeg: initPoint.headingDeg,
            remainingMeters: primary.totalDistanceMeters,
            remainingSeconds: primary.totalDurationSeconds,
            etaText: formatEtaClock(primary.totalDurationSeconds),
            nextTurnDistanceMeters: firstTurn?.distanceMeters ?? primary.totalDistanceMeters,
            nextTurnManeuver: firstTurn?.maneuver ?? 'straight',
            nextStreetName: firstTurn?.streetName ?? dest.lat.toFixed(4),
            currentStreetName: primary.steps[0]?.streetName ?? 'Rute awal',
            speedLimitKmh: primary.steps[0]?.speedLimitKmh ?? settings.maxSpeedCityKmh,
            traveledMeters: keepNav ? 0 : prev.traveledMeters,
          }));
          if (primary.source === 'fallback') {
            setRouteNotice('Server OSRM tidak terjangkau sementara — menampilkan rute estimasi lokal.');
          }
        }
      } finally {
        setIsRouting(false);
      }
    },
    [settings.maxSpeedCityKmh]
  );

  useEffect(() => {
    computeRoutes(origin, destination, mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin.lat, origin.lng, destination.lat, destination.lng, mode]);

  // Debounced Nominatim search
  useEffect(() => {
    if (activeSearchField !== 'origin') return;
    const t = window.setTimeout(async () => {
      const res = await searchIndonesianPlaces(originQuery);
      setOriginSuggestions(res);
    }, 320);
    return () => window.clearTimeout(t);
  }, [originQuery, activeSearchField]);

  useEffect(() => {
    if (activeSearchField !== 'destination') return;
    const t = window.setTimeout(async () => {
      const res = await searchIndonesianPlaces(destQuery);
      setDestSuggestions(res);
    }, 320);
    return () => window.clearTimeout(t);
  }, [destQuery, activeSearchField]);

  // Emit structured notification packet preview for Mi Fitness
  const dispatchWatchPacket = useCallback(
    (snapshot: {
      maneuver: LiveNavigationState['nextTurnManeuver'];
      dist: number;
      street: string;
      speed: number;
      eta: string;
      alertLabel?: string | null;
    }) => {
      if (!bleState.connected) return;
      const title = `${maneuverArrowGlyph(snapshot.maneuver)} ${formatDistance(snapshot.dist)} · ${maneuverShortLabel(snapshot.maneuver)}`;
      const body = `${snapshot.street} | ${Math.round(snapshot.speed)} km/j | ETA ${snapshot.eta}`;
      setMiFitnessPreview({ title, body });
      setBleState((prev) => ({
        ...prev,
        lastSyncTime: new Date().toLocaleTimeString('id-ID'),
      }));
    },
    [bleState.connected]
  );

  // Record completed trip into history
  const saveTripToHistory = useCallback(
    (route: ComputedRoute, via: 'simulation' | 'gps', reroutes: number) => {
      const rec: TripRecord = {
        id: `trip-${Date.now()}`,
        dateIso: new Date().toISOString(),
        originName: origin.name,
        destinationName: destination.name,
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        mode: route.mode,
        distanceMeters: route.totalDistanceMeters,
        durationSeconds: route.totalDurationSeconds,
        avgSpeedKmh: Math.round(
          (route.totalDistanceMeters / Math.max(60, route.totalDurationSeconds)) * 3.6
        ),
        completedVia: via,
        rerouteCount: reroutes,
      };
      setTripHistory((prev) => [rec, ...prev].slice(0, 50));
    },
    [origin, destination]
  );

  // Evaluate haptics & watch packet at a given traveled distance along route
  const applyProgressUpdate = useCallback(
    (traveled: number, route: ComputedRoute, speedKmh: number) => {
      const total = Math.max(1, route.totalDistanceMeters);
      const clamped = Math.min(total, Math.max(0, traveled));
      const { position, headingDeg } = pointAlongRoute(route.geometry, clamped);
      const remaining = Math.max(0, total - clamped);
      const ratio = remaining / total;
      const remSec = Math.max(0, route.totalDurationSeconds * ratio);
      const eta = formatEtaClock(remSec);

      // Find current and next step
      let currentStep = route.steps[0];
      let nextStep = route.steps[1] ?? route.steps[route.steps.length - 1];
      for (let i = 0; i < route.steps.length; i++) {
        const s = route.steps[i];
        if (s.cumulativeDistanceMeters <= clamped) {
          currentStep = s;
          nextStep = route.steps[i + 1] ?? s;
        }
      }

      const nextTurnDist = Math.max(0, (nextStep?.cumulativeDistanceMeters ?? total) - clamped);
      const nextCam = route.steps.find(
        (s) => s.hasSpeedCamera && s.cumulativeDistanceMeters > clamped
      );
      const camDist = nextCam ? nextCam.cumulativeDistanceMeters - clamped : null;

      // Evaluate vibration thresholds (anti-spam on straight segments)
      let hitAlert: string | null = null;
      const isStraight =
        nextStep.maneuver === 'straight' || nextStep.maneuver === 'depart';
      if (!(settings.preventStraightSpam && isStraight)) {
        const enabledRules = settings.vibrationThresholds
          .filter((r) => r.enabled)
          .sort((a, b) => a.distanceMeters - b.distanceMeters);
        for (const rule of enabledRules) {
          if (nextTurnDist <= rule.distanceMeters) {
            const key = `${route.id}-${nextStep.index}-${rule.distanceMeters}`;
            if (!triggeredHapticsRef.current.has(key)) {
              triggeredHapticsRef.current.add(key);
              hitAlert = `${rule.distanceMeters} m · ${rule.pulses}× getaran`;
              triggerHapticPulse(rule.pulses, setIsVibrating);
              break;
            }
          }
        }
      }

      const arrived = remaining <= 20;
      if (arrived) {
        triggerHapticPulse(3, setIsVibrating);
        dispatchWatchPacket({
          maneuver: 'arrive',
          dist: 0,
          street: destination.name,
          speed: 0,
          eta,
        });
        saveTripToHistory(route, navState.useRealGps ? 'gps' : 'simulation', rerouteCount);
      } else if (hitAlert || Math.round(clamped) % 45 < 12) {
        dispatchWatchPacket({
          maneuver: nextStep.maneuver,
          dist: nextTurnDist,
          street: nextStep.streetName,
          speed: speedKmh,
          eta,
          alertLabel: hitAlert,
        });
      }

      setNavState((prev) => ({
        ...prev,
        status: arrived ? 'arrived' : 'navigating',
        isSimulating: arrived ? false : prev.isSimulating,
        currentPosition: position,
        headingDeg,
        currentSpeedKmh: arrived ? 0 : speedKmh,
        speedLimitKmh: currentStep?.speedLimitKmh ?? settings.maxSpeedCityKmh,
        traveledMeters: clamped,
        remainingMeters: remaining,
        remainingSeconds: remSec,
        etaText: eta,
        nextTurnDistanceMeters: arrived ? 0 : nextTurnDist,
        nextTurnManeuver: arrived ? 'arrive' : nextStep.maneuver,
        nextStreetName: arrived ? destination.name : nextStep.streetName,
        currentStreetName: currentStep?.streetName ?? '-',
        cameraDistanceMeters: camDist,
        offRouteMeters: 0,
        lastVibrationAlert: hitAlert ?? prev.lastVibrationAlert,
        blePacketsSent: prev.blePacketsSent + (bleState.connected && (hitAlert || arrived || Math.round(clamped) % 45 < 12) ? 1 : 0),
      }));
    },
    [
      bleState.connected,
      destination.name,
      dispatchWatchPacket,
      navState.useRealGps,
      rerouteCount,
      saveTripToHistory,
      settings.maxSpeedCityKmh,
      settings.preventStraightSpam,
      settings.vibrationThresholds,
    ]
  );

  // Simulation loop
  useEffect(() => {
    if (!navState.isSimulating || !activeRoute || navState.status !== 'navigating') return;

    const tickMs = 500;
    const baseSpeedKmh = MODE_AVG_SPEED_KMH[mode];
    const timer = window.setInterval(() => {
      const metersPerSec = (baseSpeedKmh * navState.simSpeedMultiplier) / 3.6;
      const delta = metersPerSec * (tickMs / 1000);
      simProgressRef.current += delta;
      // Add slight realistic speed variation
      const realisticSpeed = Math.max(
        3,
        baseSpeedKmh + Math.sin(simProgressRef.current / 95) * (mode === 'foot' ? 1 : 9)
      );
      applyProgressUpdate(simProgressRef.current, activeRoute, realisticSpeed);
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [navState.isSimulating, navState.status, navState.simSpeedMultiplier, activeRoute, mode, applyProgressUpdate]);

  // Real GPS watcher cleanup helper
  const stopRealGps = useCallback(() => {
    if (gpsWatchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopRealGps();
  }, [stopRealGps]);

  const handleStartSimulation = () => {
    if (!activeRoute) return;
    stopRealGps();
    if (navState.status === 'arrived' || navState.status === 'idle') {
      triggeredHapticsRef.current.clear();
      simProgressRef.current = 0;
      setRerouteCount(0);
    }
    setNavState((prev) => ({
      ...prev,
      status: 'navigating',
      isSimulating: true,
      useRealGps: false,
      lastVibrationAlert: null,
    }));
    const firstTurn = activeRoute.steps[1] ?? activeRoute.steps[0];
    dispatchWatchPacket({
      maneuver: firstTurn?.maneuver ?? 'straight',
      dist: firstTurn?.distanceMeters ?? activeRoute.totalDistanceMeters,
      street: firstTurn?.streetName ?? destination.name,
      speed: MODE_AVG_SPEED_KMH[mode],
      eta: formatEtaClock(activeRoute.totalDurationSeconds),
    });
  };

  const handleStartRealGps = () => {
    if (!activeRoute) return;
    if (!navigator.geolocation) {
      setRouteNotice('Browser perangkat tidak mendukung GPS Geolocation API.');
      return;
    }
    stopRealGps();
    triggeredHapticsRef.current.clear();
    setRerouteCount(0);
    setNavState((prev) => ({
      ...prev,
      status: 'navigating',
      isSimulating: false,
      useRealGps: true,
    }));

    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const accuracy = Math.max(1, Math.round(pos.coords.accuracy));
        // Abaikan lompatan sinyal GPS terlalu kasar agar tidak salah deteksi keluar jalur
        if (accuracy > 60) {
          setNavState((prev) => ({
            ...prev,
            gpsAccuracyMeters: accuracy,
          }));
          return;
        }

        const current: LatLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const speedKmh = pos.coords.speed ? Math.max(0, pos.coords.speed * 3.6) : 0;
        const offDist = minDistanceToRouteMeters(current, activeRoute.geometry);

        if (offDist > 45) {
          setRerouteCount((c) => c + 1);
          setNavState((prev) => ({
            ...prev,
            status: 'rerouting',
            currentPosition: current,
            offRouteMeters: Math.round(offDist),
            gpsAccuracyMeters: accuracy,
          }));
          await computeRoutes(current, destination, mode, true);
        } else {
          const traveled = haversineMeters(origin, current);
          setNavState((prev) => ({
            ...prev,
            gpsAccuracyMeters: accuracy,
            headingDeg: pos.coords.heading ?? prev.headingDeg,
          }));
          applyProgressUpdate(traveled, activeRoute, speedKmh);
        }
      },
      (err) => {
        setRouteNotice(`GPS tidak tersedia: ${err.message}. Gunakan tombol Simulasi untuk menguji navigasi.`);
        setNavState((prev) => ({ ...prev, useRealGps: false }));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  };

  const handleTogglePause = () => {
    setNavState((prev) => ({ ...prev, isSimulating: !prev.isSimulating }));
  };

  const handleStopNavigation = () => {
    stopRealGps();
    simProgressRef.current = 0;
    triggeredHapticsRef.current.clear();
    setMiFitnessPreview(null);
    setNavState((prev) => ({
      ...prev,
      status: 'idle',
      isSimulating: false,
      useRealGps: false,
      currentSpeedKmh: 0,
      offRouteMeters: 0,
    }));
  };

  // Trigger simulated off-route + automatic recalculation!
  const handleSimulateOffRoute = async () => {
    if (!activeRoute) return;
    const deviated: LatLng = {
      lat: navState.currentPosition.lat + 0.0022,
      lng: navState.currentPosition.lng + 0.0024,
    };
    setRerouteCount((c) => c + 1);
    setNavState((prev) => ({
      ...prev,
      status: 'rerouting',
      isSimulating: false,
      currentPosition: deviated,
      offRouteMeters: 280,
      lastVibrationAlert: 'Keluar jalur — menghitung ulang rute',
    }));
    triggerHapticPulse(2, setIsVibrating);
    await new Promise((res) => window.setTimeout(res, 950));
    await computeRoutes(deviated, destination, mode, true);
    simProgressRef.current = 0;
    setNavState((prev) => ({ ...prev, status: 'navigating', isSimulating: true }));
  };

  const persistPreciseOrigin = useCallback((place: PlaceSuggestion, accuracy: number | null) => {
    try {
      localStorage.setItem(
        STORAGE_ORIGIN_KEY,
        JSON.stringify({ place, accuracyMeters: accuracy })
      );
    } catch {
      // Ignore storage quota
    }
  }, []);

  const handleLockPreciseOrigin = useCallback(async () => {
    setIsLocatingOrigin(true);
    setCenterPinMode(false);
    setRouteNotice(null);
    setLocateProgressText('Mengunci sinyal GPS satelit (akurasi tinggi)…');
    try {
      const fix = await acquirePreciseLocation({
        targetAccuracyMeters: 12,
        maxWaitMs: 18000,
        onProgress: (p) => {
          setOriginAccuracyMeters(p.accuracyMeters);
          setLocateProgressText(`Sampel ${p.samplesCount}/8 · terbaik ±${p.accuracyMeters} m`);
        },
      });
      const resolved = await reverseGeocodeIndonesia(fix.lat, fix.lng);
      setOrigin(resolved);
      setOriginQuery(resolved.name);
      setOriginAccuracyMeters(fix.accuracyMeters);
      setFocusOriginTrigger((n) => n + 1);
      setNavState((prev) => ({
        ...prev,
        currentPosition: { lat: fix.lat, lng: fix.lng },
        headingDeg: fix.headingDeg ?? prev.headingDeg,
        gpsAccuracyMeters: fix.accuracyMeters,
      }));
      persistPreciseOrigin(resolved, fix.accuracyMeters);

      if (fix.accuracyMeters > 35) {
        setRouteNotice(
          `Browser hanya memberi akurasi ±${fix.accuracyMeters} m (${fix.sourceHint === 'ip_kasar' ? 'lokasi jaringan/IP — bukan GPS satelit' : 'sinyal Wi-Fi/dalam ruangan'}). Klik "Peta Satelit (Pin tengah)" atau tempel link/koordinat Google Maps untuk titik 100% presisi.`
        );
      } else {
        setRouteNotice(null);
      }
      setLocateProgressText(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mendapatkan lokasi GPS.';
      setRouteNotice(msg);
      setLocateProgressText(null);
    } finally {
      setIsLocatingOrigin(false);
    }
  }, [persistPreciseOrigin]);

  const handleOriginManualRefine = useCallback(
    async (point: LatLng) => {
      const temp: PlaceSuggestion = {
        id: `pin-o-${Date.now()}`,
        name: `Mencari alamat (${point.lat.toFixed(6)}, ${point.lng.toFixed(6)})…`,
        displayName: 'Koordinat presisi manual',
        lat: point.lat,
        lng: point.lng,
      };
      setOrigin(temp);
      setOriginQuery(temp.name);
      setOriginAccuracyMeters(3);
      setFocusOriginTrigger((n) => n + 1);
      setRouteNotice(null);
      setNavState((prev) => ({
        ...prev,
        currentPosition: point,
        gpsAccuracyMeters: 3,
      }));
      const resolved = await reverseGeocodeIndonesia(point.lat, point.lng);
      setOrigin(resolved);
      setOriginQuery(resolved.name);
      persistPreciseOrigin(resolved, 3);
    },
    [persistPreciseOrigin]
  );

  const handleApplyRawOriginInput = useCallback(
    async (raw: string): Promise<boolean> => {
      const parsed = parseCoordinatesOrMapsUrl(raw);
      if (!parsed) return false;
      setOriginSuggestions([]);
      setActiveSearchField(null);
      await handleOriginManualRefine(parsed);
      return true;
    },
    [handleOriginManualRefine]
  );

  const handleMapClickPick = (point: LatLng) => {
    if (pickTarget === 'origin') {
      void handleOriginManualRefine(point);
    } else if (pickTarget === 'destination') {
      const p: PlaceSuggestion = {
        id: `pin-d-${Date.now()}`,
        name: `Mencari alamat tujuan…`,
        displayName: 'Dipilih dari peta',
        lat: point.lat,
        lng: point.lng,
      };
      setDestination(p);
      setDestQuery(p.name);
      void reverseGeocodeIndonesia(point.lat, point.lng).then((resolved) => {
        setDestination(resolved);
        setDestQuery(resolved.name);
      });
    }
    setPickTarget(null);
  };

  const handleMapLongPressDestination = (point: LatLng) => {
    if (navState.status === 'navigating' || navState.status === 'rerouting') return;
    const temp: PlaceSuggestion = {
      id: `lp-d-${Date.now()}`,
      name: 'Mencari alamat tujuan…',
      displayName: 'Dipilih lewat tekan lama di peta',
      lat: point.lat,
      lng: point.lng,
    };
    setDestination(temp);
    setDestQuery(temp.name);
    setPickTarget(null);
    void reverseGeocodeIndonesia(point.lat, point.lng).then((resolved) => {
      setDestination(resolved);
      setDestQuery(resolved.name);
    });
  };

  const handleApplyPreset = (presetId: string) => {
    const p = INDONESIA_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    handleStopNavigation();
    setOrigin(p.origin);
    setOriginQuery(p.origin.name);
    setOriginAccuracyMeters(null);
    setDestination(p.destination);
    setDestQuery(p.destination.name);
  };

  const handleRepeatTrip = (rec: TripRecord) => {
    handleStopNavigation();
    setOrigin({
      id: `rep-o-${rec.id}`,
      name: rec.originName,
      displayName: rec.originName,
      lat: rec.origin.lat,
      lng: rec.origin.lng,
    });
    setOriginQuery(rec.originName);
    setDestination({
      id: `rep-d-${rec.id}`,
      name: rec.destinationName,
      displayName: rec.destinationName,
      lat: rec.destination.lat,
      lng: rec.destination.lng,
    });
    setDestQuery(rec.destinationName);
    setMode(rec.mode);
    setActiveTab('beranda');
  };

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'beranda', label: 'Beranda', icon: <Home className="w-4 h-4" /> },
    { id: 'koneksi', label: 'Koneksi', icon: <Bluetooth className="w-4 h-4" /> },
    { id: 'pengaturan', label: 'Pengaturan', icon: <Settings className="w-4 h-4" /> },
    { id: 'riwayat', label: 'Riwayat', icon: <History className="w-4 h-4" /> },
    { id: 'android', label: 'Android', icon: <Code2 className="w-4 h-4" /> },
  ];

  const transportOptions: Array<{ id: TransportMode; icon: React.ReactNode }> = [
    { id: 'motorcycle', icon: <Compass className="w-4 h-4" /> },
    { id: 'car', icon: <Car className="w-4 h-4" /> },
    { id: 'bicycle', icon: <Bike className="w-4 h-4" /> },
    { id: 'foot', icon: <Footprints className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F4F6] text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100 transition-colors">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Top Bar Contract: Single-line brand — nav links — 1 primary theme action */}
      <header className="sticky top-0 z-40 h-16 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#beranda"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('beranda');
            }}
            className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <AppLogo size={32} className="rounded-lg shadow-sm" />
            <span>Wrist Navigation</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            aria-label={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            {isDark ? 'Terang' : 'Gelap'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 pb-28 md:pb-12">
        {activeTab === 'beranda' && (
          <div className="space-y-6">
            {/* Hero Status & Quiet Metadata Line */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Navigasi Redmi Watch 5 Active
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                    <BluetoothConnected
                      className={`w-4 h-4 ${bleState.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}
                    />
                    {bleState.connected ? 'Smartwatch terhubung' : 'Smartwatch terputus'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {navState.useRealGps
                      ? `GPS aktif${navState.gpsAccuracyMeters ? ` (±${navState.gpsAccuracyMeters} m)` : ''}`
                      : 'Mode GPS simulasi'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {navState.status === 'navigating'
                      ? 'Navigasi berjalan'
                      : navState.status === 'rerouting'
                      ? 'Menghitung ulang rute'
                      : navState.status === 'arrived'
                      ? 'Navigasi selesai'
                      : 'Siap navigasi'}
                  </span>
                  {bleState.batteryPercent !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Baterai jam {bleState.batteryPercent}%</span>
                    </>
                  )}
                </div>
              </div>

              {/* Indonesian Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {INDONESIA_PRESETS.slice(0, 3).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p.id)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search, Transport Mode & Route Picker Bar */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Origin Search */}
                <div className="relative">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Lokasi awal
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleLockPreciseOrigin()}
                        disabled={isLocatingOrigin}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <LocateFixed className={`w-3.5 h-3.5 ${isLocatingOrigin ? 'animate-pulse' : ''}`} />
                        {isLocatingOrigin ? 'Mengunci GPS…' : 'Pakai GPS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPickTarget(null);
                          setCenterPinMode((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        {centerPinMode ? 'Tutup pin tengah' : 'Peta Satelit (Pin tengah)'}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
                    <LocateFixed className="w-4 h-4 text-emerald-600 shrink-0" />
                    <input
                      type="text"
                      value={originQuery}
                      onFocus={() => setActiveSearchField('origin')}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOriginQuery(val);
                        setActiveSearchField('origin');
                        if (parseCoordinatesOrMapsUrl(val)) {
                          void handleApplyRawOriginInput(val);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void handleApplyRawOriginInput(originQuery);
                        }
                      }}
                      placeholder="Cari alamat, tempel koordinat (-6.xxx, 106.xxx), atau link Google Maps…"
                      className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPickTarget(null);
                        setCenterPinMode(true);
                      }}
                      title="Tentukan titik tepat di atas peta satelit"
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        centerPinMode
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Crosshair className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{origin.lat.toFixed(6)}, {origin.lng.toFixed(6)}</span>
                    {locateProgressText ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                          {locateProgressText}
                        </span>
                      </>
                    ) : originAccuracyMeters !== null ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            accuracyQualityLabel(originAccuracyMeters).tone === 'good'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : accuracyQualityLabel(originAccuracyMeters).tone === 'fair'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          ±{originAccuracyMeters} m ({accuracyQualityLabel(originAccuracyMeters).label})
                        </span>
                      </>
                    ) : null}
                  </div>
                  {activeSearchField === 'origin' && originSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1.5 z-[600] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                      {originSuggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setOrigin(s);
                            setOriginQuery(s.name);
                            setOriginAccuracyMeters(null);
                            setOriginSuggestions([]);
                            setActiveSearchField(null);
                            setFocusOriginTrigger((n) => n + 1);
                            persistPreciseOrigin(s, null);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-0 cursor-pointer"
                        >
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {s.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {s.displayName}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Destination Search */}
                <div className="relative">
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                    Tujuan perjalanan
                  </label>
                  <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20">
                    <Search className="w-4 h-4 text-rose-500 shrink-0" />
                    <input
                      type="text"
                      value={destQuery}
                      onFocus={() => setActiveSearchField('destination')}
                      onChange={(e) => {
                        setDestQuery(e.target.value);
                        setActiveSearchField('destination');
                      }}
                      placeholder="Cari alamat atau tempat tujuan…"
                      className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPickTarget(pickTarget === 'destination' ? null : 'destination')
                      }
                      title="Pilih tujuan langsung di peta"
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        pickTarget === 'destination'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <MapPin className="w-4 h-4" />
                    </button>
                  </div>
                  {activeSearchField === 'destination' && destSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1.5 z-[600] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                      {destSuggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setDestination(s);
                            setDestQuery(s.name);
                            setDestSuggestions([]);
                            setActiveSearchField(null);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-0 cursor-pointer"
                        >
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {s.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {s.displayName}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Transport Mode & Route Options */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 gap-1 self-start flex-wrap">
                  {transportOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMode(opt.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        mode === opt.id
                          ? 'bg-white dark:bg-slate-950 text-blue-600 dark:text-blue-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.icon}
                      {MODE_LABELS[opt.id]}
                    </button>
                  ))}
                </div>

                {/* Alternative Routes */}
                <div className="flex flex-wrap items-center gap-2">
                  {isRouting ? (
                    <span className="text-xs font-medium text-slate-500">Menghitung rute…</span>
                  ) : (
                    routes.map((r, idx) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRouteIndex(idx)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                          idx === selectedRouteIndex
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-transparent border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                        }`}
                      >
                        {r.label} · {formatDistance(r.totalDistanceMeters)} · {formatDuration(r.totalDurationSeconds)}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {routeNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3.5 py-2.5">
                  <span className="leading-relaxed">{routeNotice}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickTarget(null);
                      setCenterPinMode(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap cursor-pointer"
                  >
                    Atur di Peta Satelit
                  </button>
                </div>
              )}
            </div>

            {/* Primary Navigation Workspace: Live Map (Left) + Redmi Watch 5 Active Preview (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 flex flex-col gap-4 min-h-[460px]">
                <div className="flex-1 min-h-[420px]">
                  <LiveMapView
                    isDark={isDark}
                    origin={origin}
                    destination={destination}
                    routes={routes}
                    selectedRouteIndex={selectedRouteIndex}
                    onSelectRoute={setSelectedRouteIndex}
                    navState={navState}
                    onMapClickPick={handleMapClickPick}
                    onMapLongPress={handleMapLongPressDestination}
                    onOriginDragEnd={(pt) => void handleOriginManualRefine(pt)}
                    originAccuracyMeters={originAccuracyMeters}
                    focusOriginTrigger={focusOriginTrigger}
                    pickTarget={pickTarget}
                    centerPinMode={centerPinMode}
                    onCancelCenterPin={() => setCenterPinMode(false)}
                    onConfirmCenterPin={(pt) => {
                      setCenterPinMode(false);
                      void handleOriginManualRefine(pt);
                    }}
                  />
                </div>

                {/* Big Thumb-Friendly Navigation Action Controls */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {navState.status === 'idle' || navState.status === 'arrived' ? (
                      <>
                        <button
                          type="button"
                          onClick={handleStartSimulation}
                          disabled={!activeRoute}
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                        >
                          <Navigation className="w-4 h-4" />
                          Mulai simulasi navigasi
                        </button>
                        <button
                          type="button"
                          onClick={handleStartRealGps}
                          disabled={!activeRoute}
                          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <LocateFixed className="w-4 h-4 text-emerald-600" />
                          Gunakan GPS asli
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleTogglePause}
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {navState.isSimulating ? (
                            <>
                              <Pause className="w-4 h-4" /> Jeda
                            </>
                          ) : (
                            <>
                              <Play className="w-4 h-4" /> Lanjutkan
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleSimulateOffRoute}
                          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Route className="w-4 h-4" />
                          Uji keluar jalur
                        </button>
                        <button
                          type="button"
                          onClick={handleStopNavigation}
                          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Square className="w-4 h-4" />
                          Hentikan
                        </button>
                      </>
                    )}
                  </div>

                  {/* Speed Multiplier for Simulation */}
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-medium mr-1">Laju:</span>
                    {[1, 3, 6].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setNavState((prev) => ({ ...prev, simSpeedMultiplier: mult }))}
                        className={`px-2.5 py-1.5 rounded-lg font-bold tabular-nums cursor-pointer transition-colors ${
                          navState.simSpeedMultiplier === mult
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mult}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Live 320x385 Watch Preview & Active Mi Fitness Notification Card */}
              <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col items-center justify-between gap-4">
                <div className="w-full flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Pratinjau jam
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        displayMode: s.displayMode === 'map' ? 'text' : 'map',
                      }))
                    }
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Ganti ke {settings.displayMode === 'map' ? 'Teks' : 'Peta'}
                  </button>
                </div>

                <RedmiWatchPreview
                  settings={settings}
                  navState={navState}
                  isVibrating={isVibrating}
                  lastAlertLabel={navState.lastVibrationAlert}
                  scale={0.96}
                  onQuickToggleMode={() =>
                    setSettings((s) => ({
                      ...s,
                      displayMode: s.displayMode === 'map' ? 'text' : 'map',
                    }))
                  }
                />

                {/* Simulated Mi Fitness Notification Payload */}
                <div className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/75 border border-slate-200 dark:border-slate-700 p-3.5 text-left">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-blue-600" />
                      Payload notifikasi Mi Fitness
                    </span>
                    <span className="tabular-nums">#{navState.blePacketsSent}</span>
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {miFitnessPreview?.title ?? `${maneuverArrowGlyph(navState.nextTurnManeuver)} ${formatDistance(navState.nextTurnDistanceMeters)} · ${maneuverShortLabel(navState.nextTurnManeuver)}`}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5 tabular-nums">
                    {miFitnessPreview?.body ?? `${navState.nextStreetName} | ${Math.round(navState.currentSpeedKmh)} km/j | ETA ${navState.etaText}`}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Metrics Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Jarak belokan berikutnya</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatDistance(navState.nextTurnDistanceMeters)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {navState.nextStreetName}
                </div>
              </div>
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Kecepatan kendaraan</div>
                <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                  {Math.round(navState.currentSpeedKmh)} km/j
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  Batas jalan {navState.speedLimitKmh} km/j
                </div>
              </div>
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Estimasi tiba (ETA)</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {navState.etaText}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  Sisa waktu {formatDuration(navState.remainingSeconds)}
                </div>
              </div>
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total sisa perjalanan</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatDistance(navState.remainingMeters)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  Reroute: {rerouteCount}×
                </div>
              </div>
            </div>

            {/* Turn-by-Turn Directions List */}
            {activeRoute && activeRoute.steps.length > 0 && (
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-3">
                  Daftar belokan rute aktif ({activeRoute.steps.length} langkah)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {activeRoute.steps.map((step) => (
                    <div
                      key={step.index}
                      className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5"
                    >
                      <span className="text-lg shrink-0" aria-hidden="true">
                        {maneuverArrowGlyph(step.maneuver)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {step.streetName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {maneuverShortLabel(step.maneuver)} · {formatDistance(step.distanceMeters)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'pengaturan' && (
          <SettingsView settings={settings} onChange={setSettings} navState={navState} />
        )}

        {activeTab === 'koneksi' && (
          <ConnectionView
            bleState={bleState}
            settings={settings}
            onUpdateSettings={setSettings}
            onUpdateBle={setBleState}
            blePacketsSent={navState.blePacketsSent}
          />
        )}

        {activeTab === 'riwayat' && (
          <HistoryView
            records={tripHistory}
            onRepeatTrip={handleRepeatTrip}
            onDeleteTrip={(id) => setTripHistory((prev) => prev.filter((r) => r.id !== id))}
            onClearAll={() => setTripHistory([])}
          />
        )}

        {activeTab === 'android' && <AndroidProjectView settings={settings} />}
      </main>

      {/* Bottom Floating Navigation Bar (faithful to screenshot aesthetic on mobile) */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden fixed bottom-3 inset-x-3 z-50 rounded-full bg-white/92 dark:bg-slate-900/92 backdrop-blur-lg border border-slate-200 dark:border-slate-800 shadow-[0_12px_32px_rgba(15,23,42,0.14)] p-1.5 grid grid-cols-5"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-2 rounded-full transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-semibold mt-0.5 leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
