# Panduan Build APK & Pengujian Fisik (Redmi Watch 5 Active)

> Catatan transparan: Source code di ZIP ini sudah lengkap untuk di-*build* di Android Studio, tetapi belum dikompilasi menjadi `.apk` biner maupun diuji fisik di perangkat.

## Langkah Build APK
1. Ekstrak `WristNavigation-RedmiWatch5Active.zip`.
2. Buka **Android Studio** (disarankan Ladybug / Meerkat dengan JDK 17).
3. Pilih **Open** → arahkan ke folder hasil ekstrak.
4. Tunggu *Gradle Sync* selesai (Android Studio akan menyiapkan Gradle Wrapper dan mengunduh dependencies otomatis).
5. Pastikan menu **Build → Build Bundle(s) / APK(s) → Build APK(s)** berjalan sukses.
6. Pasang `app/build/outputs/apk/debug/app-debug.apk` ke HP Android 8.0+.

## Langkah Uji Pertama di Redmi Watch 5 Active
1. Pastikan jam sudah terhubung normal di **Mi Fitness**.
2. Buka **Wrist Navigation** → setujui izin **Lokasi Tepat**, **Notifikasi**, dan **Bluetooth**.
3. Buka **Mi Fitness** → Perangkat → Notifikasi Aplikasi → aktifkan **Wrist Navigation**.
4. Di tab **Koneksi** Wrist Navigation, tekan **Kirim Tes Notifikasi & Getaran ke Jam**.
   - Verifikasi apakah pesan `⬅️ 150 m • Belok kiri` muncul & menggetarkan jam.
5. Di tab **Beranda**, tekan **GPS Presisi**, masukkan tujuan atau tempel link Google Maps, pilih mode kendaraan, lalu tekan **Mulai Navigasi**.

## Checklist Pengujian Fisik (Tandai Setelah Diuji)
- [ ] Notifikasi tes muncul di Redmi Watch 5 Active (< 2 detik)
- [ ] Panah Unicode tampil terbaca di layar 320 × 385
- [ ] Getaran 500m / 200m / 50m terasa saat layar HP mati
- [ ] Auto-reroute aktif saat menyimpang > 45 meter
- [ ] Konsumsi baterai selama 1 jam perjalanan motor
