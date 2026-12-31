import React, { useState } from 'react';
import {
  Activity,
  ChevronRight,
  Gauge,
  Info,
  Map as MapIcon,
  RotateCcw,
  Type,
  Vibrate,
  Watch,
} from 'lucide-react';
import {
  DEFAULT_WATCH_SETTINGS,
  LiveNavigationState,
  MapOrientation,
  MapStyle,
  MapZoom,
  TextDensity,
  WatchSettings,
} from '../types/navigation';
import { RedmiWatchPreview } from './RedmiWatchPreview';
import { triggerHapticPulse } from '../services/haptics';

interface SettingsViewProps {
  settings: WatchSettings;
  onChange: (next: WatchSettings) => void;
  navState: LiveNavigationState;
}

type ActivePanel = 'map' | 'text' | 'speed' | 'vibration' | 'wrist' | null;

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onChange,
  navState,
}) => {
  const [activePanel, setActivePanel] = useState<ActivePanel>('vibration');
  const [isVibrating, setIsVibrating] = useState(false);
  const [lastPulseText, setLastPulseText] = useState<string | null>(null);

  const mapStyleLabel =
    settings.mapStyle === 'sharp' ? 'Tajam' : settings.mapStyle === 'soft' ? 'Halus' : 'Malam';
  const mapZoomLabel =
    settings.mapZoom === 'close' ? 'Dekat' : settings.mapZoom === 'medium' ? 'Sedang' : 'Jauh';
  const textLabel =
    settings.textDensity === 'minimal'
      ? 'Minimal'
      : settings.textDensity === 'detailed'
      ? 'Lengkap'
      : 'Kontras tinggi';

  const primaryVib = settings.vibrationThresholds[1] ?? settings.vibrationThresholds[0];

  const handleTestVibration = (pulses: number, label: string) => {
    setLastPulseText(`${label} (${pulses}× getaran)`);
    triggerHapticPulse(pulses, setIsVibrating);
  };

  const handleReset = () => {
    onChange({
      ...DEFAULT_WATCH_SETTINGS,
      vibrationThresholds: DEFAULT_WATCH_SETTINGS.vibrationThresholds.map((t) => ({ ...t })),
    });
    setActivePanel(null);
  };

  const updateThreshold = (
    id: string,
    patch: Partial<{ distanceMeters: number; pulses: number; enabled: boolean }>
  ) => {
    onChange({
      ...settings,
      vibrationThresholds: settings.vibrationThresholds.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header matching screenshot style */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Sesuaikan tampilan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atur tata letak layar 320 × 385 piksel, peringatan kecepatan, dan pola getaran sebelum persimpangan.
          </p>
        </div>

        {/* Device Model Selector */}
        <div className="inline-flex items-center gap-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-sm self-start sm:self-auto">
          <Watch className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
          <select
            aria-label="Pilih model smartwatch"
            value={settings.targetModel}
            onChange={(e) => {
              const model = e.target.value as WatchSettings['targetModel'];
              onChange({
                ...settings,
                targetModel: model,
                displayMode: model === 'rw5_active' ? 'text' : 'map',
              });
            }}
            className="bg-transparent text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer pr-1"
          >
            <option value="rw5_active" className="dark:bg-slate-900">
              Redmi Watch 5 Active
            </option>
            <option value="rw5_standard" className="dark:bg-slate-900">
              Redmi Watch 5 (Vela)
            </option>
          </select>
        </div>
      </div>

      {/* Honest Compatibility Note for Redmi Watch 5 Active */}
      {settings.targetModel === 'rw5_active' && settings.displayMode === 'map' && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
          <Info className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p className="leading-relaxed">
            <strong>Catatan teknis jujur:</strong> Mode <strong>Peta</strong> di bawah adalah simulasi visual bergaya G Navigation untuk layar 320 × 385. Firmware bawaan <strong>Redmi Watch 5 Active</strong> (HyperOS RTOS) belum mendukung aplikasi peta pihak ketiga secara native. Gunakan mode <strong>Teks</strong> untuk kompatibilitas nyata lewat notifikasi Mi Fitness tanpa root.
          </p>
        </div>
      )}

      {/* Segmented Switcher: Teks | Peta (faithful to screenshot) */}
      <div className="grid grid-cols-2 p-1 rounded-full bg-slate-200/80 dark:bg-slate-800/90 max-w-2xl">
        <button
          type="button"
          onClick={() => onChange({ ...settings, displayMode: 'text' })}
          className={`h-11 rounded-full text-sm font-semibold transition-all cursor-pointer ${
            settings.displayMode === 'text'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Teks (Kompatibel RW5 Active)
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...settings, displayMode: 'map' })}
          className={`h-11 rounded-full text-sm font-semibold transition-all cursor-pointer ${
            settings.displayMode === 'map'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Peta (Konsep G Navigation)
        </button>
      </div>

      {/* Main Split: Watch Preview (left) + Interactive Setting Rows (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-8 px-4 shadow-sm">
          <RedmiWatchPreview
            settings={settings}
            navState={navState}
            isVibrating={isVibrating}
            lastAlertLabel={lastPulseText}
            scale={1.06}
            onQuickToggleMode={() =>
              onChange({
                ...settings,
                displayMode: settings.displayMode === 'map' ? 'text' : 'map',
              })
            }
          />
          <button
            type="button"
            onClick={() => handleTestVibration(2, 'Uji Getaran Belokan')}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Vibrate className="w-4 h-4" />
            Uji getaran di jam & HP
          </button>
        </div>

        {/* Right Side Settings List (mirrors screenshot icon circles & clean rows) */}
        <div className="lg:col-span-7 space-y-3">
          {/* Peta Row */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'map' ? null : 'map')}
              className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0">
                <MapIcon className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100">Peta</div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  {mapStyleLabel} · {mapZoomLabel} · {settings.mapOrientation === 'heading' ? 'Arah laju' : 'Utara atas'}
                </div>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-slate-400 transition-transform ${
                  activePanel === 'map' ? 'rotate-90 text-blue-600' : ''
                }`}
              />
            </button>
            {activePanel === 'map' && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Gaya warna peta
                  </label>
                  <div className="flex gap-1.5">
                    {(['sharp', 'soft', 'night'] as MapStyle[]).map((style) => (
                      <button
                        key={style}
                        type="button"
                        onClick={() => onChange({ ...settings, mapStyle: style })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          settings.mapStyle === style
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {style === 'sharp' ? 'Tajam' : style === 'soft' ? 'Halus' : 'Malam'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Skala zoom
                  </label>
                  <div className="flex gap-1.5">
                    {(['close', 'medium', 'far'] as MapZoom[]).map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => onChange({ ...settings, mapZoom: z })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          settings.mapZoom === z
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {z === 'close' ? 'Dekat' : z === 'medium' ? 'Sedang' : 'Jauh'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Orientasi kompas
                  </label>
                  <div className="flex gap-1.5">
                    {(['heading', 'north'] as MapOrientation[]).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => onChange({ ...settings, mapOrientation: o })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          settings.mapOrientation === o
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {o === 'heading' ? 'Laju' : 'Utara'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Teks Row */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'text' ? null : 'text')}
              className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                <Type className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100">Teks</div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  {textLabel} · Ukuran {settings.fontSizeScale === 'large' ? 'Besar (Motor)' : 'Normal'}
                </div>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-slate-400 transition-transform ${
                  activePanel === 'text' ? 'rotate-90 text-amber-500' : ''
                }`}
              />
            </button>
            {activePanel === 'text' && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Kepadatan informasi notifikasi
                  </label>
                  <div className="flex gap-1.5">
                    {(['minimal', 'detailed', 'high-contrast'] as TextDensity[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onChange({ ...settings, textDensity: d })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          settings.textDensity === d
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {d === 'minimal' ? 'Minimal' : d === 'detailed' ? 'Lengkap' : 'Kontras'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Ukuran jarak belokan
                  </label>
                  <div className="flex gap-1.5">
                    {(['normal', 'large'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onChange({ ...settings, fontSizeScale: sz })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          settings.fontSizeScale === sz
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sz === 'large' ? 'Besar (Motor)' : 'Normal'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Kecepatan Row */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'speed' ? null : 'speed')}
              className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0">
                <Gauge className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100">Kecepatan</div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  {settings.speedWarningEnabled ? 'Peringatan kelebihan kecepatan aktif' : 'Hanya tampilkan kecepatan'} · Batas {settings.maxSpeedCityKmh} km/j
                </div>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-slate-400 transition-transform ${
                  activePanel === 'speed' ? 'rotate-90 text-rose-500' : ''
                }`}
              />
            </button>
            {activePanel === 'speed' && (
              <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Tampilkan batas kecepatan & warna merah saat ngebut
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.speedWarningEnabled}
                    onChange={(e) => onChange({ ...settings, speedWarningEnabled: e.target.checked })}
                    className="w-5 h-5 accent-rose-500 cursor-pointer"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Tampilkan ikon kamera tilang (ETLE)
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.showSpeedCamera}
                    onChange={(e) => onChange({ ...settings, showSpeedCamera: e.target.checked })}
                    className="w-5 h-5 accent-rose-500 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Batas kecepatan jalan kota default (km/j)
                  </label>
                  <div className="flex gap-2">
                    {[40, 50, 60, 80].map((limit) => (
                      <button
                        key={limit}
                        type="button"
                        onClick={() => onChange({ ...settings, maxSpeedCityKmh: limit })}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                          settings.maxSpeedCityKmh === limit
                            ? 'bg-rose-500 border-rose-500 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {limit}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Getaran Row */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'vibration' ? null : 'vibration')}
              className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-pink-500 text-white flex items-center justify-center shrink-0">
                <Activity className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100">Getaran</div>
                <div className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  Belokan {primaryVib?.distanceMeters ?? 200} m · {settings.preventStraightSpam ? 'Anti-spam jalan lurus' : 'Semua instruksi'}
                </div>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-slate-400 transition-transform ${
                  activePanel === 'vibration' ? 'rotate-90 text-pink-500' : ''
                }`}
              />
            </button>
            {activePanel === 'vibration' && (
              <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ubah jarak pemicu getaran dan jumlah denyut sebelum persimpangan agar nyaman saat mengendarai motor.
                </p>
                {settings.vibrationThresholds.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0"
                  >
                    <label className="flex items-center gap-2.5 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => updateThreshold(rule.id, { enabled: e.target.checked })}
                        className="w-4 h-4 accent-pink-500"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {rule.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {rule.distanceMeters} m · {rule.pulses}× getaran
                        </div>
                      </div>
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Jarak untuk ${rule.label}`}
                        value={rule.distanceMeters}
                        onChange={(e) =>
                          updateThreshold(rule.id, { distanceMeters: Number(e.target.value) })
                        }
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                      >
                        {[30, 50, 75, 100, 150, 200, 300, 500, 750, 1000].map((m) => (
                          <option key={m} value={m}>
                            {m} m
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={`Jumlah getaran untuk ${rule.label}`}
                        value={rule.pulses}
                        onChange={(e) => updateThreshold(rule.id, { pulses: Number(e.target.value) })}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                      >
                        {[1, 2, 3, 4].map((p) => (
                          <option key={p} value={p}>
                            {p}×
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleTestVibration(rule.pulses, `${rule.distanceMeters} m`)}
                        className="px-3 py-1.5 rounded-lg bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-300 text-xs font-semibold hover:bg-pink-100 dark:hover:bg-pink-900/50 transition-colors cursor-pointer"
                      >
                        Uji
                      </button>
                    </div>
                  </div>
                ))}

                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Hindari getaran berlebih saat jalan lurus
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.preventStraightSpam}
                    onChange={(e) => onChange({ ...settings, preventStraightSpam: e.target.checked })}
                    className="w-5 h-5 accent-pink-500"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Pergelangan tangan & Hemat Baterai Row */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'wrist' ? null : 'wrist')}
              className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-indigo-500 text-white flex items-center justify-center shrink-0">
                <Watch className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Pergelangan tangan & baterai
                </div>
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  {settings.wristOrientation === 'normal' ? 'Normal' : 'Terbalik 180°'} · Interval GPS {settings.gpsIntervalSeconds} detik
                </div>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-slate-400 transition-transform ${
                  activePanel === 'wrist' ? 'rotate-90 text-indigo-500' : ''
                }`}
              />
            </button>
            {activePanel === 'wrist' && (
              <div className="px-5 pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Orientasi layar jam
                  </label>
                  <div className="flex gap-1.5">
                    {(['normal', 'inverted'] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => onChange({ ...settings, wristOrientation: o })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          settings.wristOrientation === o
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {o === 'normal' ? 'Normal' : 'Terbalik'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Interval pembaruan GPS (hemat baterai)
                  </label>
                  <div className="flex gap-1.5">
                    {([1, 2, 5] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onChange({ ...settings, gpsIntervalSeconds: sec })}
                        className={`flex-1 py-2 rounded-xl text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                          settings.gpsIntervalSeconds === sec
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sec} dtk
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Pulihkan Default Button (faithful to screenshot) */}
          <button
            type="button"
            onClick={handleReset}
            className="w-full flex items-center justify-center gap-2 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-5 py-4 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer shadow-sm"
          >
            <RotateCcw className="w-4 h-4" />
            Pulihkan default
          </button>
        </div>
      </div>
    </div>
  );
};
