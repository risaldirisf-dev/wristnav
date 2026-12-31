export type AppTab = 'beranda' | 'koneksi' | 'pengaturan' | 'riwayat' | 'android';

export type TransportMode = 'motorcycle' | 'car' | 'bicycle' | 'foot';

export type WatchDisplayMode = 'map' | 'text';

export type MapStyle = 'sharp' | 'soft' | 'night';
export type MapZoom = 'close' | 'medium' | 'far';
export type MapOrientation = 'heading' | 'north';
export type TextDensity = 'minimal' | 'detailed' | 'high-contrast';
export type WristOrientation = 'normal' | 'inverted';
export type WatchModelTarget = 'rw5_active' | 'rw5_standard';
export type BridgeProtocol = 'mi_fitness_notification' | 'gadgetbridge_protobuf' | 'ble_gatt_monitor';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PlaceSuggestion {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  city?: string;
}

export type ManeuverType =
  | 'depart'
  | 'straight'
  | 'slight-left'
  | 'left'
  | 'sharp-left'
  | 'slight-right'
  | 'right'
  | 'sharp-right'
  | 'uturn'
  | 'roundabout'
  | 'arrive';

export interface RouteStep {
  index: number;
  instruction: string;
  streetName: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuver: ManeuverType;
  location: LatLng;
  cumulativeDistanceMeters: number;
  speedLimitKmh: number;
  hasSpeedCamera?: boolean;
}

export interface ComputedRoute {
  id: string;
  label: string;
  mode: TransportMode;
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  geometry: LatLng[];
  steps: RouteStep[];
  source: 'osrm' | 'fallback';
}

export interface VibrationThreshold {
  id: string;
  distanceMeters: number;
  pulses: number;
  enabled: boolean;
  label: string;
}

export interface WatchSettings {
  targetModel: WatchModelTarget;
  displayMode: WatchDisplayMode;
  mapStyle: MapStyle;
  mapZoom: MapZoom;
  mapOrientation: MapOrientation;
  textDensity: TextDensity;
  fontSizeScale: 'normal' | 'large';
  showSpeedLimit: boolean;
  speedWarningEnabled: boolean;
  showSpeedCamera: boolean;
  maxSpeedCityKmh: number;
  gpsIntervalSeconds: 1 | 2 | 5;
  wristOrientation: WristOrientation;
  autoDim: boolean;
  preventStraightSpam: boolean;
  vibrationThresholds: VibrationThreshold[];
  bridgeProtocol: BridgeProtocol;
  autoReconnect: boolean;
}

export interface LiveNavigationState {
  status: 'idle' | 'navigating' | 'rerouting' | 'arrived';
  useRealGps: boolean;
  isSimulating: boolean;
  simSpeedMultiplier: number;
  currentPosition: LatLng;
  headingDeg: number;
  currentSpeedKmh: number;
  speedLimitKmh: number;
  traveledMeters: number;
  remainingMeters: number;
  remainingSeconds: number;
  etaText: string;
  nextTurnDistanceMeters: number;
  nextTurnManeuver: ManeuverType;
  nextStreetName: string;
  currentStreetName: string;
  cameraDistanceMeters: number | null;
  offRouteMeters: number;
  lastVibrationAlert: string | null;
  gpsAccuracyMeters: number | null;
  blePacketsSent: number;
}

export interface TripRecord {
  id: string;
  dateIso: string;
  originName: string;
  destinationName: string;
  origin: LatLng;
  destination: LatLng;
  mode: TransportMode;
  distanceMeters: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  completedVia: 'simulation' | 'gps';
  rerouteCount: number;
}

export interface BleDeviceState {
  connected: boolean;
  deviceName: string;
  deviceId: string | null;
  batteryPercent: number | null;
  rssiDbm: number | null;
  modeLabel: string;
  lastSyncTime: string | null;
  reconnecting: boolean;
}

export const DEFAULT_WATCH_SETTINGS: WatchSettings = {
  targetModel: 'rw5_active',
  displayMode: 'map',
  mapStyle: 'sharp',
  mapZoom: 'close',
  mapOrientation: 'heading',
  textDensity: 'minimal',
  fontSizeScale: 'large',
  showSpeedLimit: true,
  speedWarningEnabled: true,
  showSpeedCamera: true,
  maxSpeedCityKmh: 50,
  gpsIntervalSeconds: 2,
  wristOrientation: 'normal',
  autoDim: true,
  preventStraightSpam: true,
  bridgeProtocol: 'mi_fitness_notification',
  autoReconnect: true,
  vibrationThresholds: [
    { id: 't500', distanceMeters: 500, pulses: 1, enabled: true, label: 'Persiapan belokan' },
    { id: 't200', distanceMeters: 200, pulses: 2, enabled: true, label: 'Belokan mendekat' },
    { id: 't50', distanceMeters: 50, pulses: 3, enabled: true, label: 'Belok sekarang' },
  ],
};
