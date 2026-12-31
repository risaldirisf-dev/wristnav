import React, { useState } from 'react';
import {
  BatteryCharging,
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Watch,
  XCircle,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { BleDeviceState, BridgeProtocol, WatchSettings } from '../types/navigation';

interface ConnectionViewProps {
  bleState: BleDeviceState;
  settings: WatchSettings;
  onUpdateSettings: (next: WatchSettings) => void;
  onUpdateBle: (next: BleDeviceState) => void;
  blePacketsSent: number;
}

export const ConnectionView: React.FC<ConnectionViewProps> = ({
  bleState,
  settings,
  onUpdateSettings,
  onUpdateBle,
  blePacketsSent,
}) => {
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const handleRealBleScan = async () => {
    setIsScanning(true);
    setScanMessage(null);

    const nav = navigator as Navigator & {
      bluetooth?: {
        requestDevice: (options: {
          acceptAllDevices?: boolean;
          optionalServices?: string[];
        }) => Promise<{
          id: string;
          name?: string;
          gatt?: {
            connect: () => Promise<{
              getPrimaryService: (service: string) => Promise<{
                getCharacteristic: (char: string) => Promise<{
                  readValue: () => Promise<DataView>;
                }>;
              }>;
            }>;
          };
        }>;
      };
    };

    if (!nav.bluetooth) {
      setScanMessage(
        'Browser ini tidak mengizinkan Web Bluetooth API (gunakan Chrome/Edge di Android/desktop lewat HTTPS). Aplikasi Android APK menggunakan BluetoothGatt native secara langsung.'
      );
      setIsScanning(false);
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service', 'device_information'],
      });

      let battery: number | null = null;
      try {
        const server = await device.gatt?.connect();
        if (server) {
          const service = await server.getPrimaryService('battery_service');
          const char = await service.getCharacteristic('battery_level');
          const value = await char.readValue();
          battery = value.getUint8(0);
        }
      } catch {
        // Xiaomi HyperOS often protects battery GATT behind Mi Fitness pairing
      }

      onUpdateBle({
        connected: true,
        deviceName: device.name || 'Perangkat BLE Terdeteksi',
        deviceId: device.id,
        batteryPercent: battery,
        rssiDbm: null,
        modeLabel: 'Web Bluetooth GATT',
        lastSyncTime: new Date().toLocaleTimeString('id-ID'),
        reconnecting: false,
      });
      setScanMessage(
        `Terhubung ke ${device.name || device.id}${battery !== null ? ` (Baterai ${battery}%)` : ' (baterai tidak diekspos publik oleh firmware).'}`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Pemindaian dibatalkan';
      setScanMessage(`Pemindaian selesai: ${message}`);
    } finally {
      setIsScanning(false);
    }
  };

  const handleToggleSimulatedWatch = () => {
    if (bleState.connected) {
      onUpdateBle({
        connected: false,
        deviceName: 'Redmi Watch 5 Active',
        deviceId: null,
        batteryPercent: null,
        rssiDbm: null,
        modeLabel: 'Terputus',
        lastSyncTime: null,
        reconnecting: false,
      });
    } else {
      onUpdateBle({
        connected: true,
        deviceName: 'Redmi Watch 5 Active (Simulasi Bridge)',
        deviceId: 'RW5A-SIM-M2351W1',
        batteryPercent: 84,
        rssiDbm: -61,
        modeLabel: 'Mi Fitness Notification Bridge',
        lastSyncTime: new Date().toLocaleTimeString('id-ID'),
        reconnecting: false,
      });
    }
  };

  const compatibilityRows = [
    {
      feature: 'Sistem operasi smartwatch',
      rw5a: 'Xiaomi HyperOS (RTOS ringan)',
      rw5: 'Xiaomi HyperOS (Vela QuickApp)',
      wear: 'Google Wear OS',
    },
    {
      feature: 'Resolusi layar',
      rw5a: '320 × 385 px (LCD 2.0")',
      rw5: '432 × 514 px (AMOLED)',
      wear: 'Beragam (bulat/kotak)',
    },
    {
      feature: 'GPS bawaan jam',
      rw5a: 'Tidak ada (pakai GPS HP)',
      rw5: 'Ada (GNSS mandiri)',
      wear: 'Umumnya ada',
    },
    {
      feature: 'Instalasi aplikasi pihak ke-3 (.rpk/.apk)',
      rw5a: 'Tidak didukung resmi',
      rw5: 'Terbatas (.rpk komunitas)',
      wear: 'Penuh (Play Store)',
    },
    {
      feature: 'Peta interaktif native di jam',
      rw5a: 'Tidak (firmware tertutup)',
      rw5: 'Bisa via RPK tertentu (mis. G Nav)',
      wear: 'Penuh (Google Maps)',
    },
    {
      feature: 'Notifikasi belokan + panah + jarak',
      rw5a: 'Ya (via Mi Fitness, 100% aman)',
      rw5: 'Ya',
      wear: 'Ya',
    },
    {
      feature: 'Getaran sebelum persimpangan',
      rw5a: 'Ya (pola 500m / 200m / 50m)',
      rw5: 'Ya',
      wear: 'Ya',
    },
    {
      feature: 'Dukungan Gadgetbridge',
      rw5a: 'Eksperimental (Xiaomi Protobuf)',
      rw5: 'Sebagian / Protobuf',
      wear: 'Tidak perlu',
    },
  ];

  const protocols: Array<{
    id: BridgeProtocol;
    title: string;
    subtitle: string;
    badge: string;
    recommended?: boolean;
  }> = [
    {
      id: 'mi_fitness_notification',
      title: 'Mi Fitness Notification Mirroring',
      subtitle:
        'Mengirim kartu belokan ringkas (panah Unicode, jarak besar, nama jalan, kecepatan, ETA) melalui Android Notification HIGH priority yang di-mirror otomatis oleh Mi Fitness. Tidak perlu root, tidak ganti firmware, Mi Fitness tetap aktif.',
      badge: 'Direkomendasikan · 100% Aman',
      recommended: true,
    },
    {
      id: 'ble_gatt_monitor',
      title: 'BLE GATT Monitor Pendamping',
      subtitle:
        'Mendampingi Mi Fitness dengan membaca status konektivitas perangkat bonded Bluetooth 5.3 dan mencoba membaca baterai standar (0x180F/0x2A19) bila diekspos oleh firmware.',
      badge: 'Pendamping Status',
    },
    {
      id: 'gadgetbridge_protobuf',
      title: 'Gadgetbridge Xiaomi Protobuf (Eksperimental)',
      subtitle:
        'Menggunakan Intent broadcast ke Gadgetbridge dengan driver Xiaomi Protobuf. Membutuhkan ekstraksi auth key setelah pairing Mi Fitness dan menggantikan Mi Fitness sebagai host aktif.',
      badge: 'Eksperimental · Tanpa Mi Fitness',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Koneksi & riset protokol
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Hasil investigasi teknis Xiaomi Redmi Watch 5 Active (HyperOS RTOS, BLE 5.3) serta pemindai Bluetooth LE langsung.
          </p>
        </div>
      </div>

      {/* Connection Status Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                bleState.connected
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {bleState.connected ? (
                <BluetoothConnected className="w-7 h-7" />
              ) : (
                <BluetoothOff className="w-7 h-7" />
              )}
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {bleState.connected ? 'Smartwatch terhubung' : 'Smartwatch terputus'}
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {bleState.deviceName} · {bleState.modeLabel}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <BatteryCharging className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Baterai: {bleState.batteryPercent !== null ? `${bleState.batteryPercent}%` : 'Tidak tersedia via web'}
                </span>
                <span>Paket terkirim: {blePacketsSent}</span>
                {bleState.lastSyncTime && <span>Sinkron terakhir: {bleState.lastSyncTime}</span>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleRealBleScan}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {isScanning ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Bluetooth className="w-4 h-4" />
              )}
              Pindai Bluetooth LE
            </button>
            <button
              type="button"
              onClick={handleToggleSimulatedWatch}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {bleState.connected ? 'Putuskan simulasi' : 'Simulasikan terhubung'}
            </button>
          </div>
        </div>

        {scanMessage && (
          <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
            {scanMessage}
          </div>
        )}
      </div>

      {/* Protocol Selector */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          01. Pilih metode komunikasi smartwatch
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {protocols.map((p) => {
            const active = settings.bridgeProtocol === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, bridgeProtocol: p.id })}
                className={`text-left rounded-3xl p-5 border transition-all cursor-pointer flex flex-col justify-between ${
                  active
                    ? 'bg-blue-50/70 dark:bg-blue-950/35 border-blue-600 dark:border-blue-500 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {p.badge}
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100 mt-1.5">
                    {p.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    {p.subtitle}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {active ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-blue-600" />
                      Aktif dipilih
                    </>
                  ) : (
                    <span className="text-slate-500">Pilih metode ini</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Architecture Diagram (Clean Inline SVG) */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
          02. Arsitektur alur data (HP Android → Redmi Watch 5 Active)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
          Jalur utama mempertahankan Mi Fitness dan firmware asli tanpa root maupun modifikasi berbahaya.
        </p>

        <div className="w-full overflow-x-auto">
          <div className="min-w-[680px] grid grid-cols-4 gap-3 items-center">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <Smartphone className="w-4 h-4 text-blue-600" />
                Android GPS & OSRM
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                FusedLocationProvider + OpenStreetMap + deteksi keluar jalur
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <ShieldCheck className="w-4 h-4 text-indigo-600" />
                Foreground Service
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                WakeLock hemat daya + Mesin Getaran 500m / 200m / 50m + Room DB
              </p>
            </div>

            <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                <Bluetooth className="w-4 h-4 text-blue-600" />
                Mi Fitness Bridge
              </div>
              <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 mt-1.5">
                Notification HIGH priority terenkripsi via BLE 5.3 bawaan Xiaomi
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <Watch className="w-4 h-4 text-emerald-600" />
                Redmi Watch 5 Active
              </div>
              <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-1.5">
                Tampil instan: panah, jarak besar, nama jalan, kecepatan & getaran
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Research Matrix Table */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            03. Matriks kompatibilitas faktual (Tahap 1)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Perbedaan arsitektur yang menjelaskan mengapa tampilan peta G Navigation berbeda pada Redmi Watch 5 reguler vs Active.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-3.5 px-6">Aspek Teknis</th>
                <th className="py-3.5 px-4 text-blue-700 dark:text-blue-400">Redmi Watch 5 Active</th>
                <th className="py-3.5 px-4">Redmi Watch 5 (Reguler)</th>
                <th className="py-3.5 px-4">Wear OS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              {compatibilityRows.map((row) => (
                <tr key={row.feature} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3.5 px-6 font-medium text-slate-900 dark:text-slate-100">
                    {row.feature}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800 dark:text-slate-200">
                    <span className="inline-flex items-center gap-1.5">
                      {row.rw5a.startsWith('Tidak') ? (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      ) : row.rw5a.startsWith('Eksperimental') ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                      {row.rw5a}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">{row.rw5}</td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">{row.wear}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Android Anti-Kill Battery Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Xiaomi / Redmi / POCO
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
            Buka Info Aplikasi → Penghemat baterai → pilih <strong>Tidak ada pembatasan</strong>. Aktifkan <strong>Mulai otomatis</strong> dan kunci aplikasi di layar Recent Apps agar GPS tetap hidup saat layar mati.
          </p>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Samsung (One UI)
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
            Buka Perawatan perangkat → Baterai → Batas penggunaan latar belakang → masukkan <strong>Wrist Navigation</strong> dan <strong>Mi Fitness</strong> ke daftar <strong>Tidak pernah tidur</strong>.
          </p>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Pengaturan Mi Fitness
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
            Buka Mi Fitness → Perangkat → Notifikasi Aplikasi → aktifkan <strong>Wrist Navigation</strong>. Nonaktifkan mode "Hanya saat layar HP mati" jika ingin instruksi muncul di jam sepanjang perjalanan.
          </p>
        </div>
      </div>
    </div>
  );
};
