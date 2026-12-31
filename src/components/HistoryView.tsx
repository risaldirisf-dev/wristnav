import React from 'react';
import { Clock, MapPin, Navigation, RotateCw, Trash2 } from 'lucide-react';
import { TripRecord } from '../types/navigation';
import { formatDistance, formatDuration, MODE_LABELS } from '../services/routing';

interface HistoryViewProps {
  records: TripRecord[];
  onRepeatTrip: (record: TripRecord) => void;
  onDeleteTrip: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onRepeatTrip,
  onDeleteTrip,
  onClearAll,
}) => {
  const totalDistance = records.reduce((acc, r) => acc + r.distanceMeters, 0);
  const totalDuration = records.reduce((acc, r) => acc + r.durationSeconds, 0);
  const totalReroutes = records.reduce((acc, r) => acc + r.rerouteCount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Riwayat perjalanan
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tersimpan lokal di perangkat. Pada proyek Android Studio, data ini dikelola oleh database Room.
          </p>
        </div>
        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer self-start"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus semua
          </button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total jarak tercatat</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {formatDistance(totalDistance)}
          </div>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total durasi navigasi</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {records.length > 0 ? formatDuration(totalDuration) : '0 menit'}
          </div>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah perjalanan / reroute</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {records.length} trip · {totalReroutes} reroute
          </div>
        </div>
      </div>

      {/* Empty State or Records */}
      {records.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
            <Navigation className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-4">
            Belum ada perjalanan selesai
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Mulai simulasi atau navigasi GPS dari tab Beranda. Setiap perjalanan yang selesai akan otomatis disimpan di sini.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-sm">
          {records.map((rec) => {
            const dt = new Date(rec.dateIso);
            const dateStr = dt.toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });
            const timeStr = dt.toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={rec.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="truncate">{rec.originName}</span>
                    <span className="text-slate-400 font-normal">→</span>
                    <span className="truncate">{rec.destinationName}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {dateStr} · {timeStr}
                    </span>
                    <span>{MODE_LABELS[rec.mode]}</span>
                    <span>{formatDistance(rec.distanceMeters)}</span>
                    <span>{formatDuration(rec.durationSeconds)}</span>
                    <span>{rec.avgSpeedKmh} km/j</span>
                    <span>{rec.completedVia === 'gps' ? 'GPS asli' : 'Simulasi'}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRepeatTrip(rec)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Ulangi rute
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTrip(rec.id)}
                    aria-label="Hapus riwayat"
                    className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
