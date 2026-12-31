import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen, Info } from 'lucide-react';
import { WatchSettings } from '../types/navigation';
import {
  downloadAndroidProjectZip,
  generateAndroidProjectFiles,
} from '../services/androidProjectGenerator';

interface AndroidProjectViewProps {
  settings: WatchSettings;
}

export const AndroidProjectView: React.FC<AndroidProjectViewProps> = ({ settings }) => {
  const files = useMemo(() => generateAndroidProjectFiles(settings), [settings]);
  const [selectedPath, setSelectedPath] = useState<string>(
    'app/src/main/java/id/wristnav/rw5active/ble/WatchBridgeManager.kt'
  );
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAndroidProjectZip(settings);
    } finally {
      window.setTimeout(() => setDownloading(false), 500);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback skipped silently
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Proyek Android Studio (Kotlin)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Unduh source code lengkap dengan pengaturan getaran & GPS Anda saat ini. Siap dibuka di Android Studio untuk dikompilasi menjadi APK.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          {downloading ? 'Menyiapkan ZIP…' : 'Unduh proyek (.zip)'}
        </button>
      </div>

      {/* Transparency Notice */}
      <div className="flex items-start gap-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/60 px-4 py-3 text-sm text-blue-950 dark:text-blue-200">
        <Info className="w-5 h-5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
        <p className="leading-relaxed">
          Aplikasi web ini tidak dapat menjalankan Gradle/Android SDK langsung di browser untuk menghasilkan file <code>.apk</code> biner. Seluruh file proyek Android Studio (Jetpack Compose, Foreground Service, Fused Location Provider, Room DB, OSRM Client, Vibration Engine, dan Mi Fitness Notification Bridge) disertakan utuh di dalam arsip ZIP untuk Anda kompilasi & uji pada Redmi Watch 5 Active fisik.
        </p>
      </div>

      {/* Code Browser Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* File Tree */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm max-h-[600px] overflow-y-auto">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 px-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <FolderOpen className="w-4 h-4" />
            Struktur file proyek ({files.length} file)
          </div>
          <div className="mt-2 space-y-1">
            {files.map((file) => {
              const active = file.path === selectedFile.path;
              const shortName = file.path.split('/').pop() ?? file.path;
              const dir = file.path.includes('/')
                ? file.path.slice(0, file.path.lastIndexOf('/'))
                : 'root';
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer flex items-start gap-2.5 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <FileCode2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${active ? 'text-blue-100' : 'text-slate-400'}`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{shortName}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? 'text-blue-100/90' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {dir}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden shadow-sm flex flex-col max-h-[600px]">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900">
            <div className="min-w-0">
              <div className="text-xs font-mono font-semibold text-slate-100 truncate">
                {selectedFile.path}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {selectedFile.description}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium transition-colors cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>
          <pre className="p-4 text-[12px] leading-relaxed font-mono text-slate-200 overflow-auto flex-1">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </div>

      {/* Physical Device Testing Checklist */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Daftar pengujian yang belum diklaim selesai (wajib uji fisik)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 text-xs text-slate-600 dark:text-slate-300">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">Kompilasi APK</div>
            <p className="mt-1">Build di Android Studio dengan JDK 17 & Android 8.0+.</p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">Latensi Notifikasi</div>
            <p className="mt-1">Verifikasi jeda munculnya panah belokan lewat Mi Fitness.</p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">Uji Layar HP Mati</div>
            <p className="mt-1">Pastikan ForegroundService & WakeLock tidak dibunuh HyperOS.</p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">Konsumsi Baterai</div>
            <p className="mt-1">Ukur pengurasan baterai HP dan jam selama 1 jam berkendara.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
