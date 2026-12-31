import {
  ComputedRoute,
  LatLng,
  ManeuverType,
  PlaceSuggestion,
  RouteStep,
  TransportMode,
} from '../types/navigation';

export interface RoutePreset {
  id: string;
  label: string;
  city: string;
  origin: PlaceSuggestion;
  destination: PlaceSuggestion;
}

export const INDONESIA_PRESETS: RoutePreset[] = [
  {
    id: 'jkt-monas-hi',
    label: 'Monas ke Bundaran HI',
    city: 'Jakarta Pusat',
    origin: {
      id: 'p-monas',
      name: 'Monumen Nasional (Monas)',
      displayName: 'Monas, Gambir, Jakarta Pusat',
      lat: -6.175392,
      lng: 106.827153,
      city: 'Jakarta',
    },
    destination: {
      id: 'p-hi',
      name: 'Bundaran HI',
      displayName: 'Bundaran Hotel Indonesia, Jl. M.H. Thamrin, Jakarta Pusat',
      lat: -6.194985,
      lng: 106.823051,
      city: 'Jakarta',
    },
  },
  {
    id: 'jkt-sudirman-blokm',
    label: 'Bundaran HI ke Blok M',
    city: 'Jakarta Selatan',
    origin: {
      id: 'p-hi-2',
      name: 'Bundaran HI',
      displayName: 'Jl. M.H. Thamrin, Jakarta Pusat',
      lat: -6.194985,
      lng: 106.823051,
      city: 'Jakarta',
    },
    destination: {
      id: 'p-blokm',
      name: 'Blok M Plaza',
      displayName: 'Jl. Bulungan, Kebayoran Baru, Jakarta Selatan',
      lat: -6.244201,
      lng: 106.798089,
      city: 'Jakarta',
    },
  },
  {
    id: 'bdg-dago-sate',
    label: 'Simpang Dago ke Gedung Sate',
    city: 'Bandung',
    origin: {
      id: 'p-dago',
      name: 'Simpang Dago',
      displayName: 'Jl. Ir. H. Juanda, Coblong, Bandung',
      lat: -6.88514,
      lng: 107.61375,
      city: 'Bandung',
    },
    destination: {
      id: 'p-sate',
      name: 'Gedung Sate',
      displayName: 'Jl. Diponegoro No.22, Citarum, Bandung',
      lat: -6.90248,
      lng: 107.61881,
      city: 'Bandung',
    },
  },
  {
    id: 'sby-tp-balkot',
    label: 'Tunjungan Plaza ke Balai Kota',
    city: 'Surabaya',
    origin: {
      id: 'p-tp',
      name: 'Tunjungan Plaza',
      displayName: 'Jl. Jenderal Basuki Rachmat, Surabaya',
      lat: -7.26234,
      lng: 112.73851,
      city: 'Surabaya',
    },
    destination: {
      id: 'p-balkot-sby',
      name: 'Balai Kota Surabaya',
      displayName: 'Jl. Taman Surya No.1, Ketabang, Surabaya',
      lat: -7.25915,
      lng: 112.74731,
      city: 'Surabaya',
    },
  },
  {
    id: 'yk-tugu-malioboro',
    label: 'Tugu Jogja ke Malioboro',
    city: 'Yogyakarta',
    origin: {
      id: 'p-tugu',
      name: 'Tugu Pal Putih',
      displayName: 'Jl. Jend. Sudirman, Gowongan, Yogyakarta',
      lat: -7.78289,
      lng: 110.36707,
      city: 'Yogyakarta',
    },
    destination: {
      id: 'p-malioboro',
      name: 'Titik Nol / Malioboro',
      displayName: 'Jl. Malioboro, Sosromenduran, Yogyakarta',
      lat: -7.79886,
      lng: 110.36527,
      city: 'Yogyakarta',
    },
  },
];

export const MODE_LABELS: Record<TransportMode, string> = {
  motorcycle: 'Sepeda motor',
  car: 'Mobil',
  bicycle: 'Sepeda',
  foot: 'Jalan kaki',
};

export const MODE_AVG_SPEED_KMH: Record<TransportMode, number> = {
  motorcycle: 36,
  car: 30,
  bicycle: 16,
  foot: 5,
};

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  }
  const rounded = meters < 50 ? Math.max(5, Math.round(meters / 5) * 5) : Math.round(meters / 10) * 10;
  return `${rounded} m`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? `${h} jam` : `${h} jam ${m} mnt`;
  }
  return `${mins} menit`;
}

export function formatEtaClock(remainingSeconds: number): string {
  const target = new Date(Date.now() + Math.max(0, remainingSeconds) * 1000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function maneuverArrowGlyph(maneuver: ManeuverType): string {
  switch (maneuver) {
    case 'left':
    case 'sharp-left':
      return '⬅️';
    case 'slight-left':
      return '↖️';
    case 'right':
    case 'sharp-right':
      return '➡️';
    case 'slight-right':
      return '↗️';
    case 'uturn':
      return '↩️';
    case 'roundabout':
      return '🔄';
    case 'arrive':
      return '🏁';
    default:
      return '⬆️';
  }
}

export function maneuverShortLabel(maneuver: ManeuverType): string {
  switch (maneuver) {
    case 'depart':
      return 'Mulai';
    case 'left':
      return 'Belok kiri';
    case 'sharp-left':
      return 'Belok tajam kiri';
    case 'slight-left':
      return 'Agak kiri';
    case 'right':
      return 'Belok kanan';
    case 'sharp-right':
      return 'Belok tajam kanan';
    case 'slight-right':
      return 'Agak kanan';
    case 'uturn':
      return 'Putar balik';
    case 'roundabout':
      return 'Bundaran';
    case 'arrive':
      return 'Tiba di tujuan';
    default:
      return 'Lurus terus';
  }
}

function mapOsrmManeuver(type?: string, modifier?: string): ManeuverType {
  if (type === 'arrive') return 'arrive';
  if (type === 'depart') return 'depart';
  if (type === 'roundabout' || type === 'rotary') return 'roundabout';
  if (modifier === 'uturn') return 'uturn';
  if (modifier === 'left') return 'left';
  if (modifier === 'sharp left') return 'sharp-left';
  if (modifier === 'slight left') return 'slight-left';
  if (modifier === 'right') return 'right';
  if (modifier === 'sharp right') return 'sharp-right';
  if (modifier === 'slight right') return 'slight-right';
  return 'straight';
}

function inferSpeedLimit(streetName: string, mode: TransportMode): number {
  if (mode === 'foot') return 6;
  if (mode === 'bicycle') return 25;
  const lower = streetName.toLowerCase();
  if (lower.includes('tol') || lower.includes('lingkar luar')) return 80;
  if (lower.includes('thamrin') || lower.includes('sudirman') || lower.includes('gatot subroto') || lower.includes('basuki')) {
    return 50;
  }
  if (lower.includes('gang') || lower.includes('gg.') || lower.includes('perumahan')) return 30;
  return mode === 'motorcycle' ? 50 : 60;
}

export async function searchIndonesianPlaces(query: string): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const lower = trimmed.toLowerCase();
  const localMatches: PlaceSuggestion[] = INDONESIA_PRESETS.flatMap((p) => [p.origin, p.destination])
    .filter(
      (item, idx, arr) =>
        arr.findIndex((x) => x.name === item.name) === idx &&
        (item.name.toLowerCase().includes(lower) || item.displayName.toLowerCase().includes(lower))
    );

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('q', trimmed);
    url.searchParams.set('countrycodes', 'id');
    url.searchParams.set('limit', '6');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('accept-language', 'id');

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return localMatches;
    const data = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name: string;
      lat: string;
      lon: string;
      address?: { city?: string; town?: string; county?: string; state?: string };
    }>;

    const remote: PlaceSuggestion[] = data.map((row) => {
      const parts = row.display_name.split(',');
      return {
        id: `osm-${row.place_id}`,
        name: row.name || parts[0]?.trim() || trimmed,
        displayName: row.display_name,
        lat: parseFloat(row.lat),
        lng: parseFloat(row.lon),
        city: row.address?.city || row.address?.town || row.address?.county || row.address?.state,
      };
    });

    const combined = [...remote];
    for (const loc of localMatches) {
      if (!combined.some((r) => r.name.toLowerCase() === loc.name.toLowerCase())) {
        combined.push(loc);
      }
    }
    return combined.slice(0, 7);
  } catch {
    return localMatches;
  }
}

export async function reverseGeocodeIndonesia(lat: number, lng: number): Promise<PlaceSuggestion> {
  const fallbackName = `Lokasi Saya (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('zoom', '18');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('accept-language', 'id');

    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        id: `gps-${Date.now()}`,
        name: fallbackName,
        displayName: 'Koordinat GPS presisi',
        lat,
        lng,
      };
    }

    const data = (await res.json()) as {
      name?: string;
      display_name?: string;
      address?: {
        road?: string;
        house_number?: string;
        suburb?: string;
        village?: string;
        city_district?: string;
        city?: string;
        town?: string;
        county?: string;
        state?: string;
      };
    };

    const addr = data.address;
    const roadLabel = addr?.road
      ? `${addr.road}${addr.house_number ? ` No.${addr.house_number}` : ''}`
      : '';
    const areaLabel = addr?.village || addr?.suburb || addr?.city_district || '';
    const cityLabel = addr?.city || addr?.town || addr?.county || addr?.state || '';

    const shortName =
      data.name?.trim() ||
      (roadLabel && areaLabel ? `${roadLabel}, ${areaLabel}` : roadLabel) ||
      areaLabel ||
      data.display_name?.split(',')[0]?.trim() ||
      fallbackName;

    return {
      id: `gps-${Date.now()}`,
      name: shortName,
      displayName: data.display_name || `${shortName}${cityLabel ? `, ${cityLabel}` : ''}`,
      lat,
      lng,
      city: cityLabel || undefined,
    };
  } catch {
    return {
      id: `gps-${Date.now()}`,
      name: fallbackName,
      displayName: 'Koordinat GPS presisi',
      lat,
      lng,
    };
  }
}

export function parseCoordinatesOrMapsUrl(raw: string): LatLng | null {
  const input = raw.trim();
  if (!input) return null;

  const isValid = (lat: number, lng: number) =>
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180;

  // Google Maps !3dLAT!4dLNG exact pin coordinates
  const pinMatch = input.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    const lat = parseFloat(pinMatch[1]);
    const lng = parseFloat(pinMatch[2]);
    if (isValid(lat, lng)) return { lat, lng };
  }

  // Google Maps @LAT,LNG
  const atMatch = input.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValid(lat, lng)) return { lat, lng };
  }

  // ?q=LAT,LNG or ?ll=LAT,LNG or geo:LAT,LNG
  const paramMatch = input.match(/(?:[?&](?:q|ll|query|center)=|geo:)(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (paramMatch) {
    const lat = parseFloat(paramMatch[1]);
    const lng = parseFloat(paramMatch[2]);
    if (isValid(lat, lng)) return { lat, lng };
  }

  // Plain "LAT, LNG" or "LAT LNG"
  const plainMatch = input.match(/^(-?\d{1,2}\.\d{3,})\s*[,\s]\s*(-?\d{1,3}\.\d{3,})$/);
  if (plainMatch) {
    const lat = parseFloat(plainMatch[1]);
    const lng = parseFloat(plainMatch[2]);
    if (isValid(lat, lng)) return { lat, lng };
  }

  return null;
}

export interface PreciseGpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  headingDeg: number | null;
  samplesCount: number;
  sourceHint: 'satelit' | 'jaringan' | 'ip_kasar';
}

export function accuracyQualityLabel(accuracyMeters: number | null): {
  label: string;
  tone: 'good' | 'fair' | 'coarse';
} {
  if (accuracyMeters === null) return { label: 'Belum terkunci', tone: 'fair' };
  if (accuracyMeters <= 12) return { label: 'Sangat presisi (GPS satelit)', tone: 'good' };
  if (accuracyMeters <= 35) return { label: 'Presisi baik', tone: 'good' };
  if (accuracyMeters <= 100) return { label: 'Kurang presisi (Wi-Fi/indoor)', tone: 'fair' };
  return { label: 'Kasar (lokasi jaringan/IP)', tone: 'coarse' };
}

/**
 * Mengambil hingga 8 sampel GPS akurasi tinggi (enableHighAccuracy, maximumAge: 0)
 * dan hanya memilih koordinat dengan radius error paling kecil.
 */
export function acquirePreciseLocation(options: {
  targetAccuracyMeters?: number;
  maxWaitMs?: number;
  onProgress?: (fix: PreciseGpsFix) => void;
}): Promise<PreciseGpsFix> {
  const targetAccuracy = options.targetAccuracyMeters ?? 12;
  const maxWaitMs = options.maxWaitMs ?? 18000;

  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Browser atau perangkat tidak mendukung GPS Geolocation.'));
      return;
    }

    let bestFix: PreciseGpsFix | null = null;
    let samples = 0;
    let goodSamples = 0;
    let settled = false;

    const cleanup = (watchId: number, timerId: number) => {
      navigator.geolocation.clearWatch(watchId);
      window.clearTimeout(timerId);
    };

    const finish = (watchId: number, timerId: number, err?: Error) => {
      if (settled) return;
      settled = true;
      cleanup(watchId, timerId);
      if (bestFix) resolve(bestFix);
      else reject(err ?? new Error('Gagal mendapatkan sinyal GPS yang akurat.'));
    };

    const timerId = window.setTimeout(() => {
      finish(
        watchId,
        timerId,
        new Error('Waktu tunggu GPS habis. Gunakan tombol "Atur di Peta Satelit" atau tempel koordinat Google Maps.')
      );
    }, maxWaitMs);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        samples += 1;
        const acc = Math.max(1, Math.round(pos.coords.accuracy));
        const sourceHint: PreciseGpsFix['sourceHint'] =
          acc <= 25 ? 'satelit' : acc <= 150 ? 'jaringan' : 'ip_kasar';

        const fix: PreciseGpsFix = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: acc,
          headingDeg: Number.isFinite(pos.coords.heading) ? pos.coords.heading : null,
          samplesCount: samples,
          sourceHint,
        };

        if (acc <= targetAccuracy) {
          goodSamples += 1;
        }

        if (!bestFix || fix.accuracyMeters < bestFix.accuracyMeters) {
          bestFix = fix;
          options.onProgress?.(fix);
        } else {
          options.onProgress?.({ ...bestFix, samplesCount: samples });
        }

        // Berhenti lebih cepat jika sudah dapat 2 sampel satelit konsisten <= targetAccuracy,
        // atau sudah terkumpul 8 sampel.
        if ((goodSamples >= 2 && bestFix.accuracyMeters <= targetAccuracy) || samples >= 8) {
          finish(watchId, timerId);
        }
      },
      (err) => {
        let message = err.message;
        if (err.code === err.PERMISSION_DENIED) {
          message = 'Izin lokasi ditolak browser. Aktifkan izin lokasi tepat (Precise Location) atau gunakan tombol "Atur di Peta Satelit".';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          message = 'Sinyal GPS tidak tersedia. Aktifkan Layanan Lokasi Akurat di HP atau gunakan tombol "Atur di Peta Satelit".';
        } else if (err.code === err.TIMEOUT) {
          message = 'Timeout membaca GPS satelit. Coba di area terbuka atau gunakan tombol "Atur di Peta Satelit".';
        }
        finish(watchId, timerId, new Error(message));
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: maxWaitMs,
      }
    );
  });
}

interface OsrmResponse {
  code: string;
  routes: Array<{
    distance: number;
    duration: number;
    geometry: { coordinates: [number, number][] };
    legs: Array<{
      steps: Array<{
        distance: number;
        duration: number;
        name: string;
        maneuver: {
          type?: string;
          modifier?: string;
          location: [number, number];
        };
      }>;
    }>;
  }>;
}

export async function calculateRoutes(
  origin: LatLng,
  destination: LatLng,
  mode: TransportMode
): Promise<ComputedRoute[]> {
  const osrmProfile = mode === 'foot' ? 'foot' : mode === 'bicycle' ? 'bike' : 'driving';

  try {
    const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
    const url = `https://router.project-osrm.org/route/v1/${osrmProfile}/${coords}?overview=full&geometries=geojson&steps=true&alternatives=true`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = (await res.json()) as OsrmResponse;
    if (data.code !== 'Ok' || !data.routes?.length) throw new Error('OSRM empty route');

    return data.routes.slice(0, 3).map((r, routeIdx) => {
      const geometry: LatLng[] = r.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
      const rawSteps = r.legs.flatMap((leg) => leg.steps);
      let cumulative = 0;

      const steps: RouteStep[] = rawSteps.map((s, idx) => {
        const maneuver = mapOsrmManeuver(s.maneuver?.type, s.maneuver?.modifier);
        const streetName = s.name?.trim() || (idx === rawSteps.length - 1 ? 'Tujuan Anda' : 'Jalan lokal');
        const speedLimitKmh = inferSpeedLimit(streetName, mode);
        const step: RouteStep = {
          index: idx,
          instruction: `${maneuverShortLabel(maneuver)} menuju ${streetName}`,
          streetName,
          distanceMeters: s.distance,
          durationSeconds: s.duration,
          maneuver,
          location: { lat: s.maneuver.location[1], lng: s.maneuver.location[0] },
          cumulativeDistanceMeters: cumulative,
          speedLimitKmh,
          hasSpeedCamera: mode !== 'foot' && mode !== 'bicycle' && idx > 0 && idx % 3 === 1 && r.distance > 1200,
        };
        cumulative += s.distance;
        return step;
      });

      // Realistic Indonesian duration adjustment per mode
      const distKm = r.distance / 1000;
      let adjustedDuration = r.duration;
      if (mode === 'motorcycle') {
        const osrmDur = r.duration * 1.32;
        const maxAvgKmh = distKm < 15 ? 32 : distKm <= 60 ? 42 : 48;
        const minDurFromSpeed = r.distance / (maxAvgKmh / 3.6);
        adjustedDuration = Math.max(60, Math.round(Math.max(osrmDur, minDurFromSpeed)));
      } else if (mode === 'car') {
        const osrmDur = r.duration * 1.25;
        const maxAvgKmh = distKm < 15 ? 35 : distKm <= 60 ? 55 : 70;
        const minDurFromSpeed = r.distance / (maxAvgKmh / 3.6);
        adjustedDuration = Math.max(60, Math.round(Math.max(osrmDur, minDurFromSpeed)));
      } else if (mode === 'bicycle') {
        adjustedDuration = Math.max(60, Math.round(r.distance / (14.5 / 3.6)));
      } else {
        adjustedDuration = Math.max(60, Math.round(r.distance / (4.5 / 3.6)));
      }

      const label =
        routeIdx === 0
          ? 'Rute Utama (Tercepat)'
          : routeIdx === 1
          ? 'Alternatif A'
          : 'Alternatif B';

      return {
        id: `route-osrm-${routeIdx}-${Date.now()}`,
        label,
        mode,
        totalDistanceMeters: r.distance,
        totalDurationSeconds: adjustedDuration,
        geometry,
        steps,
        source: 'osrm',
      };
    });
  } catch {
    return [buildFallbackRoute(origin, destination, mode)];
  }
}

function buildFallbackRoute(origin: LatLng, destination: LatLng, mode: TransportMode): ComputedRoute {
  const mid1: LatLng = {
    lat: origin.lat + (destination.lat - origin.lat) * 0.35,
    lng: origin.lng,
  };
  const mid2: LatLng = {
    lat: origin.lat + (destination.lat - origin.lat) * 0.35,
    lng: origin.lng + (destination.lng - origin.lng) * 0.65,
  };
  const mid3: LatLng = {
    lat: origin.lat + (destination.lat - origin.lat) * 0.8,
    lng: origin.lng + (destination.lng - origin.lng) * 0.65,
  };
  const geometry: LatLng[] = [];
  const waypoints = [origin, mid1, mid2, mid3, destination];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    for (let s = 0; s < 10; s++) {
      const t = s / 10;
      geometry.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
    }
  }
  geometry.push(destination);

  const d1 = haversineMeters(origin, mid1);
  const d2 = haversineMeters(mid1, mid2);
  const d3 = haversineMeters(mid2, mid3);
  const d4 = haversineMeters(mid3, destination);
  const total = d1 + d2 + d3 + d4;
  const speedMs = MODE_AVG_SPEED_KMH[mode] / 3.6;

  const steps: RouteStep[] = [
    {
      index: 0,
      instruction: 'Mulai perjalanan lurus di jalan utama',
      streetName: 'Jl. Merdeka Barat',
      distanceMeters: d1,
      durationSeconds: d1 / speedMs,
      maneuver: 'depart',
      location: origin,
      cumulativeDistanceMeters: 0,
      speedLimitKmh: 50,
    },
    {
      index: 1,
      instruction: 'Belok kiri ke Jl. Jenderal Sudirman',
      streetName: 'Jl. Jenderal Sudirman',
      distanceMeters: d2,
      durationSeconds: d2 / speedMs,
      maneuver: 'left',
      location: mid1,
      cumulativeDistanceMeters: d1,
      speedLimitKmh: 50,
      hasSpeedCamera: mode === 'motorcycle' || mode === 'car',
    },
    {
      index: 2,
      instruction: 'Belok kanan ke Jl. M.H. Thamrin',
      streetName: 'Jl. M.H. Thamrin',
      distanceMeters: d3,
      durationSeconds: d3 / speedMs,
      maneuver: 'right',
      location: mid2,
      cumulativeDistanceMeters: d1 + d2,
      speedLimitKmh: 40,
    },
    {
      index: 3,
      instruction: 'Lurus lalu tiba di tujuan',
      streetName: 'Lokasi Tujuan',
      distanceMeters: d4,
      durationSeconds: d4 / speedMs,
      maneuver: 'arrive',
      location: destination,
      cumulativeDistanceMeters: d1 + d2 + d3,
      speedLimitKmh: 40,
    },
  ];

  return {
    id: `route-fallback-${Date.now()}`,
    label: 'Rute Offline (Estimasi)',
    mode,
    totalDistanceMeters: total,
    totalDurationSeconds: total / speedMs,
    geometry,
    steps,
    source: 'fallback',
  };
}

export function pointAlongRoute(
  geometry: LatLng[],
  targetDistanceMeters: number
): { position: LatLng; headingDeg: number; totalMeters: number } {
  if (!geometry.length) {
    return { position: { lat: -6.175392, lng: 106.827153 }, headingDeg: 0, totalMeters: 0 };
  }
  if (geometry.length === 1) {
    return { position: geometry[0], headingDeg: 0, totalMeters: 0 };
  }

  let acc = 0;
  for (let i = 0; i < geometry.length - 1; i++) {
    const a = geometry[i];
    const b = geometry[i + 1];
    const seg = haversineMeters(a, b);
    if (acc + seg >= targetDistanceMeters) {
      const t = seg > 0 ? Math.max(0, Math.min(1, (targetDistanceMeters - acc) / seg)) : 0;
      return {
        position: {
          lat: a.lat + (b.lat - a.lat) * t,
          lng: a.lng + (b.lng - a.lng) * t,
        },
        headingDeg: bearingDegrees(a, b),
        totalMeters: geometryTotalDistance(geometry),
      };
    }
    acc += seg;
  }

  const last = geometry[geometry.length - 1];
  const prev = geometry[geometry.length - 2];
  return {
    position: last,
    headingDeg: bearingDegrees(prev, last),
    totalMeters: acc,
  };
}

export function geometryTotalDistance(geometry: LatLng[]): number {
  let sum = 0;
  for (let i = 0; i < geometry.length - 1; i++) {
    sum += haversineMeters(geometry[i], geometry[i + 1]);
  }
  return sum;
}

export function minDistanceToRouteMeters(point: LatLng, geometry: LatLng[]): number {
  let min = Infinity;
  for (let i = 0; i < geometry.length; i++) {
    const d = haversineMeters(point, geometry[i]);
    if (d < min) min = d;
  }
  return min;
}
