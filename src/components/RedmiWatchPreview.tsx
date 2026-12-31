import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  Camera,
  Flag,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import {
  LiveNavigationState,
  ManeuverType,
  WatchSettings,
} from '../types/navigation';
import { formatDistance, formatDuration, maneuverShortLabel } from '../services/routing';

interface RedmiWatchPreviewProps {
  settings: WatchSettings;
  navState?: LiveNavigationState;
  isVibrating?: boolean;
  lastAlertLabel?: string | null;
  scale?: number;
  onQuickToggleMode?: () => void;
}

function ManeuverIcon({
  maneuver,
  className = 'w-6 h-6',
}: {
  maneuver: ManeuverType;
  className?: string;
}) {
  switch (maneuver) {
    case 'left':
    case 'sharp-left':
      return <ArrowLeft className={className} strokeWidth={2.75} />;
    case 'slight-left':
      return <ArrowUpLeft className={className} strokeWidth={2.75} />;
    case 'right':
    case 'sharp-right':
      return <ArrowRight className={className} strokeWidth={2.75} />;
    case 'slight-right':
      return <ArrowUpRight className={className} strokeWidth={2.75} />;
    case 'uturn':
      return <Undo2 className={className} strokeWidth={2.75} />;
    case 'roundabout':
      return <RotateCcw className={className} strokeWidth={2.75} />;
    case 'arrive':
      return <Flag className={className} strokeWidth={2.5} />;
    default:
      return <ArrowUp className={className} strokeWidth={2.75} />;
  }
}

export const RedmiWatchPreview: React.FC<RedmiWatchPreviewProps> = ({
  settings,
  navState,
  isVibrating = false,
  lastAlertLabel = null,
  scale = 1,
  onQuickToggleMode,
}) => {
  const isLive = navState && (navState.status === 'navigating' || navState.status === 'rerouting');

  const displayEta = useMemo(() => {
    if (isLive && navState) {
      return `${formatDuration(navState.remainingSeconds)} · ${formatDistance(navState.remainingMeters)} · ${navState.etaText}`;
    }
    return '7 menit · 2.4 km · 10:24';
  }, [isLive, navState]);

  const speedKmh = isLive && navState ? Math.round(navState.currentSpeedKmh) : 47;
  const speedLimit = isLive && navState ? navState.speedLimitKmh : settings.maxSpeedCityKmh;
  const isSpeeding = settings.speedWarningEnabled && speedKmh > speedLimit;
  const nextDistText = isLive && navState ? formatDistance(navState.nextTurnDistanceMeters) : '150 m';
  const streetName = isLive && navState ? navState.nextStreetName : 'Jl. M.H. Thamrin';
  const maneuver: ManeuverType = isLive && navState ? navState.nextTurnManeuver : 'left';
  const cameraDistText =
    isLive && navState
      ? navState.cameraDistanceMeters !== null
        ? formatDistance(navState.cameraDistanceMeters)
        : null
      : '320 m';

  const mapPalette = useMemo(() => {
    if (settings.mapStyle === 'night') {
      return {
        bg: '#0F172A',
        roadMajor: '#334155',
        roadMinor: '#1E293B',
        park: '#14532D',
        block: '#1E293B',
        label: '#94A3B8',
      };
    }
    if (settings.mapStyle === 'soft') {
      return {
        bg: '#F2F4F7',
        roadMajor: '#FFFFFF',
        roadMinor: '#E5E7EB',
        park: '#D1FAE5',
        block: '#E2E8F0',
        label: '#475569',
      };
    }
    return {
      bg: '#EFEFF1',
      roadMajor: '#FFFFFF',
      roadMinor: '#F8FAFC',
      park: '#C7E8C5',
      block: '#E5DCD5',
      label: '#334155',
    };
  }, [settings.mapStyle]);

  const zoomFactor = settings.mapZoom === 'close' ? 1.15 : settings.mapZoom === 'medium' ? 0.96 : 0.78;
  const headingRotate =
    settings.mapOrientation === 'north' && isLive && navState ? navState.headingDeg : 0;

  // Dimensions tuned precisely to 320 x 385 aspect ratio
  const screenW = Math.round(256 * scale);
  const screenH = Math.round(308 * scale);

  return (
    <div className="flex flex-col items-center select-none">
      {/* Top Watch Strap */}
      <div
        className="rounded-t-[18px] bg-gradient-to-b from-slate-300/70 via-slate-600/80 to-slate-900 dark:from-slate-800 dark:via-slate-800 dark:to-slate-950 transition-colors"
        style={{
          width: Math.round(screenW * 0.62),
          height: Math.round(38 * scale),
        }}
      />

      {/* Metallic Watch Body */}
      <div
        className={`relative rounded-[44px] bg-gradient-to-b from-slate-700 via-slate-900 to-black p-[11px] shadow-[0_24px_48px_-14px_rgba(15,23,42,0.45)] ring-1 ring-white/15 ${
          isVibrating ? 'animate-watch-vibrate ring-2 ring-blue-500/80' : ''
        }`}
        style={{
          width: screenW + 22,
          height: screenH + 22,
          transform: settings.wristOrientation === 'inverted' ? 'rotate(180deg)' : undefined,
          transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Physical Side Crown / Button (Redmi Watch 5 Active style) */}
        <div
          className="absolute -right-[5px] top-[34%] w-[6px] h-[44px] rounded-r-md bg-gradient-to-b from-slate-500 via-slate-700 to-slate-900 border border-l-0 border-slate-500/40 shadow-sm"
          aria-hidden="true"
        />

        {/* Actual 320 x 385 Proportional Screen */}
        <div
          onClick={onQuickToggleMode}
          role={onQuickToggleMode ? 'button' : undefined}
          tabIndex={onQuickToggleMode ? 0 : undefined}
          onKeyDown={(e) => {
            if (onQuickToggleMode && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onQuickToggleMode();
            }
          }}
          title={onQuickToggleMode ? 'Klik layar jam untuk ganti mode Peta / Teks' : 'Layar 320 × 385 piksel'}
          className={`relative w-full h-full rounded-[34px] overflow-hidden cursor-pointer ${
            settings.autoDim ? 'brightness-[0.98]' : 'brightness-105'
          }`}
          style={{
            backgroundColor:
              settings.displayMode === 'map'
                ? mapPalette.bg
                : settings.textDensity === 'high-contrast'
                ? '#000000'
                : '#0A0F1A',
          }}
        >
          {settings.displayMode === 'map' ? (
            /* MODE PETA (G Navigation Visual Concept — 320x385) */
            <div className="relative w-full h-full">
              {/* Vector Stylized Map Layer */}
              <svg
                viewBox="0 0 320 385"
                className="w-full h-full"
                style={{
                  transform: `scale(${zoomFactor})`,
                  transition: 'transform 250ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                aria-label="Pratinjau peta navigasi smartwatch"
              >
                {/* Land & Parks */}
                <rect x="0" y="0" width="320" height="385" fill={mapPalette.bg} />
                <path d="M 10 80 L 95 80 L 95 210 L 10 210 Z" fill={mapPalette.park} opacity="0.82" />
                <rect x="210" y="65" width="90" height="90" rx="10" fill={mapPalette.park} opacity="0.55" />
                <rect x="200" y="210" width="110" height="125" rx="8" fill={mapPalette.block} opacity="0.65" />
                <rect x="22" y="220" width="96" height="110" rx="8" fill={mapPalette.block} opacity="0.7" />

                {/* City Grid Dots (like attached screenshot subtle POIs) */}
                <g fill="#EF4444" opacity="0.32">
                  <circle cx="220" cy="240" r="2.2" />
                  <circle cx="235" cy="240" r="2.2" />
                  <circle cx="250" cy="240" r="2.2" />
                  <circle cx="220" cy="255" r="2.2" />
                  <circle cx="235" cy="255" r="2.2" />
                  <circle cx="250" cy="255" r="2.2" />
                  <circle cx="55" cy="245" r="2.2" />
                  <circle cx="70" cy="245" r="2.2" />
                  <circle cx="85" cy="245" r="2.2" />
                  <circle cx="55" cy="260" r="2.2" />
                  <circle cx="70" cy="260" r="2.2" />
                </g>

                {/* Minor Roads */}
                <line x1="0" y1="150" x2="320" y2="150" stroke={mapPalette.roadMinor} strokeWidth="10" />
                <line x1="0" y1="278" x2="320" y2="278" stroke={mapPalette.roadMinor} strokeWidth="10" />
                <line x1="65" y1="0" x2="65" y2="385" stroke={mapPalette.roadMinor} strokeWidth="9" />
                <line x1="255" y1="0" x2="255" y2="385" stroke={mapPalette.roadMinor} strokeWidth="10" />

                {/* Major Avenue */}
                <line x1="158" y1="0" x2="158" y2="385" stroke={mapPalette.roadMajor} strokeWidth="36" />
                <line x1="0" y1="100" x2="320" y2="100" stroke={mapPalette.roadMajor} strokeWidth="26" />
                <line x1="158" y1="0" x2="158" y2="385" stroke="#E11D48" strokeWidth="1.8" strokeDasharray="6 6" opacity="0.5" />
                <line x1="0" y1="100" x2="320" y2="100" stroke="#E11D48" strokeWidth="1.5" strokeDasharray="5 5" opacity="0.45" />

                {/* Blue Active Route Line (G Navigation Signature) */}
                <path
                  d={
                    maneuver === 'right' || maneuver === 'sharp-right' || maneuver === 'slight-right'
                      ? 'M 158 310 L 158 100 L 295 100'
                      : maneuver === 'uturn'
                      ? 'M 148 310 L 148 112 Q 158 92 168 112 L 168 250'
                      : maneuver === 'straight' || maneuver === 'depart' || maneuver === 'arrive'
                      ? 'M 158 310 L 158 28'
                      : 'M 158 310 L 158 100 L 16 100'
                  }
                  fill="none"
                  stroke="#0EA5E9"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.28"
                />
                <path
                  d={
                    maneuver === 'right' || maneuver === 'sharp-right' || maneuver === 'slight-right'
                      ? 'M 158 310 L 158 100 L 295 100'
                      : maneuver === 'uturn'
                      ? 'M 148 310 L 148 112 Q 158 92 168 112 L 168 250'
                      : maneuver === 'straight' || maneuver === 'depart' || maneuver === 'arrive'
                      ? 'M 158 310 L 158 28'
                      : 'M 158 310 L 158 100 L 16 100'
                  }
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Route Direction Chevron Tip */}
                {maneuver !== 'straight' && maneuver !== 'depart' && maneuver !== 'arrive' && maneuver !== 'uturn' && (
                  <polygon
                    points={
                      maneuver === 'right' || maneuver === 'sharp-right' || maneuver === 'slight-right'
                        ? '282,91 300,100 282,109'
                        : '38,91 20,100 38,109'
                    }
                    fill="#1D4ED8"
                  />
                )}
              </svg>

              {/* Top ETA Bar */}
              <div className="absolute top-2.5 inset-x-3 flex justify-center">
                <div className="px-2.5 py-0.5 rounded-full bg-slate-900/72 backdrop-blur-md text-white text-[10px] font-semibold tracking-tight tabular-nums whitespace-nowrap shadow-sm">
                  {displayEta}
                </div>
              </div>

              {/* Left Speed Stack (Matches Screenshot: 40/250m, 50, Blue 47) */}
              <div className="absolute left-2 top-[70px] flex flex-col items-center gap-1.5">
                {settings.showSpeedLimit && (
                  <div className="flex flex-col items-center">
                    <div className="w-8 h-8 rounded-full bg-white border-[3px] border-red-500 flex items-center justify-center shadow-md">
                      <span className="text-[11px] font-extrabold text-slate-900 tabular-nums leading-none">
                        40
                      </span>
                    </div>
                    <span className="-mt-1 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[8px] font-bold tabular-nums leading-none">
                      250 m
                    </span>
                  </div>
                )}

                <div className="flex flex-col items-center bg-slate-900/88 rounded-full p-0.5 gap-1 shadow-lg border border-white/15">
                  {settings.showSpeedLimit && (
                    <div className="w-8 h-8 rounded-full bg-white border-[3px] border-red-500 flex items-center justify-center">
                      <span className="text-[11px] font-extrabold text-slate-900 tabular-nums leading-none">
                        {speedLimit}
                      </span>
                    </div>
                  )}
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                      isSpeeding ? 'bg-red-600' : 'bg-blue-600'
                    }`}
                  >
                    <span className="text-[12px] font-extrabold text-white tabular-nums leading-none">
                      {speedKmh}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Speed Camera Alert */}
              {settings.showSpeedCamera && cameraDistText && (
                <div className="absolute right-2.5 top-[128px] flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-white border-[2.5px] border-red-500 flex items-center justify-center shadow-md">
                    <Camera className="w-4 h-4 text-slate-800" strokeWidth={2.2} />
                  </div>
                  <span className="-mt-1 px-1.5 py-0.5 rounded bg-slate-900/82 text-white text-[8.5px] font-bold tabular-nums leading-none">
                    {cameraDistText}
                  </span>
                </div>
              )}

              {/* Center Blue Navigation Arrow */}
              <div
                className="absolute left-1/2 bottom-[78px] -translate-x-1/2"
                style={{
                  transform: `translate(-50%, 0) rotate(${headingRotate}deg)`,
                  transition: 'transform 200ms linear',
                }}
              >
                <div className="w-9 h-9 rounded-full bg-white shadow-[0_6px_16px_rgba(37,99,235,0.45)] flex items-center justify-center border border-blue-100">
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="#2563EB">
                    <path d="M12 2L4.5 20.3L12 16.5L19.5 20.3L12 2Z" />
                  </svg>
                </div>
              </div>

              {/* Bottom Maneuver Bar */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/92 via-slate-900/82 to-slate-900/65 backdrop-blur-md px-3 pt-2.5 pb-3.5 text-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="shrink-0 text-white">
                      <ManeuverIcon maneuver={maneuver} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`font-extrabold leading-none tabular-nums text-amber-300 ${
                          settings.fontSizeScale === 'large' ? 'text-[22px]' : 'text-[18px]'
                        }`}
                      >
                        {nextDistText}
                      </div>
                    </div>
                  </div>
                  <div className="w-5 h-5 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    <X className="w-3 h-3 text-white/90" />
                  </div>
                </div>
                <div className="mt-1 text-[12px] font-semibold text-white/95 truncate text-center">
                  {streetName}
                </div>
              </div>
            </div>
          ) : (
            /* MODE TEKS (100% Kompatibel Notifikasi Redmi Watch 5 Active) */
            <div className="relative w-full h-full flex flex-col justify-between p-4 text-white">
              {/* Top Bar */}
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-300 tabular-nums">
                <span className="truncate">{isLive ? navState?.etaText : '10:24'}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isSpeeding ? 'bg-red-600 text-white' : 'bg-blue-600/25 text-blue-300 border border-blue-500/40'
                  }`}
                >
                  {speedKmh} km/j
                </span>
              </div>

              {/* Center Giant Arrow + Distance */}
              <div className="flex flex-col items-center text-center my-auto gap-2">
                <div className="w-20 h-20 rounded-2xl bg-blue-600 flex items-center justify-center shadow-[0_8px_24px_rgba(37,99,235,0.45)]">
                  <ManeuverIcon maneuver={maneuver} className="w-12 h-12 text-white" />
                </div>
                <div
                  className={`font-extrabold tracking-tight tabular-nums leading-none ${
                    settings.fontSizeScale === 'large' ? 'text-[38px]' : 'text-[30px]'
                  } text-amber-300`}
                >
                  {nextDistText}
                </div>
                <div className="text-[12px] font-semibold text-blue-300">
                  {maneuverShortLabel(maneuver)}
                </div>
              </div>

              {/* Bottom Street & ETA */}
              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                <div className="text-[13px] font-bold text-white text-center leading-tight line-clamp-2">
                  {streetName}
                </div>
                {settings.textDensity !== 'minimal' && (
                  <div className="text-[10px] text-slate-400 text-center tabular-nums">
                    {isLive && navState
                      ? `Sisa ${formatDistance(navState.remainingMeters)} · ${formatDuration(navState.remainingSeconds)}`
                      : 'Sisa 2.4 km · 7 menit'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Haptic Vibration Visual Banner Overlay */}
          {isVibrating && (
            <div className="absolute inset-x-3 top-10 rounded-xl bg-blue-600 text-white px-2.5 py-1.5 text-[10px] font-bold text-center shadow-lg">
              {lastAlertLabel || 'Getaran Belokan'}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Watch Strap */}
      <div
        className="rounded-b-[18px] bg-gradient-to-t from-slate-300/70 via-slate-600/80 to-slate-900 dark:from-slate-800 dark:via-slate-800 dark:to-slate-950 transition-colors"
        style={{
          width: Math.round(screenW * 0.62),
          height: Math.round(38 * scale),
        }}
      />

      <div className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>320 × 385 px</span>
        <span className="mx-1.5" aria-hidden="true">·</span>
        <span>
          {settings.displayMode === 'map'
            ? settings.targetModel === 'rw5_active'
              ? 'Konsep G Navigation (Vela)'
              : 'Mode Peta (Redmi Watch 5)'
            : 'Mode Notifikasi (Kompatibel RW5 Active)'}
        </span>
      </div>
    </div>
  );
};
