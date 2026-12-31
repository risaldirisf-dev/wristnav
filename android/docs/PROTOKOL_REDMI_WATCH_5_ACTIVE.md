# Dokumentasi Riset Teknis: Xiaomi Redmi Watch 5 Active

## 1. Spesifikasi Perangkat Keras
- **Model**: Redmi Watch 5 Active
- **Layar**: 2.0" LCD persegi panjang, resolusi **320 × 385 piksel** (~250 PPI)
- **Sistem Operasi**: Xiaomi HyperOS (RTOS ringan, **bukan Wear OS**)
- **Konektivitas**: Bluetooth 5.3 BLE
- **GPS Bawaan**: **Tidak ada** (menggunakan GPS smartphone)
- **Aplikasi Pendamping Resmi**: Mi Fitness

## 2. Perbedaan Penting: Redmi Watch 5 vs Redmi Watch 5 Active
- **Redmi Watch 5 (reguler)** mendukung ekosistem QuickApp / Xiaomi Vela (.rpk) sehingga aplikasi seperti G Navigation dapat menampilkan peta langsung di jam pada kondisi tertentu.
- **Redmi Watch 5 Active** menjalankan firmware HyperOS RTOS tertutup. **Tidak mendukung instalasi aplikasi pihak ketiga (.rpk/.apk) maupun rendering peta kustom native secara resmi.**

## 3. Strategi Komunikasi yang Benar-Benar Berfungsi (Tanpa Root & Tanpa Ganti Firmware)
1. **Mode Notifikasi Navigasi Terstruktur (Direkomendasikan — Mi Fitness Tetap Terhubung)**
   - HP menjalankan `NavigationForegroundService` + Fused Location Provider + OSRM routing.
   - Setiap perubahan manuver & ambang batas getaran (500m, 200m, 50m), aplikasi mengirim notifikasi high-priority berisi panah Unicode, jarak besar, nama jalan, kecepatan, dan ETA.
   - Mi Fitness meneruskan notifikasi tersebut secara otomatis lewat jalur BLE terenkripsi ke Redmi Watch 5 Active.
2. **Mode Eksperimental Gadgetbridge (Xiaomi Protobuf)**
   - Gadgetbridge mendukung Redmi Watch 5 Active secara *experimental* lewat driver **Xiaomi Protobuf**.
   - Kekurangan: Membutuhkan ekstraksi *auth key* setelah pairing awal di Mi Fitness dan menggantikan Mi Fitness sebagai host aktif.
