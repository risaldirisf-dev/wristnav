package id.wristnav.rw5active.ble

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import id.wristnav.rw5active.R
import id.wristnav.rw5active.model.GeoMath
import id.wristnav.rw5active.model.NavigationSnapshot
import java.util.UUID

class WatchBridgeManager(private val context: Context) {

    companion object {
        const val CHANNEL_WATCH_NAV = "wrist_nav_watch_alert_v3"
        const val WATCH_ALERT_NOTIFICATION_ID = 5051
        val BATTERY_SERVICE_UUID: UUID = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb")
        val BATTERY_LEVEL_CHAR_UUID: UUID = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb")

        @Volatile
        private var alertSeq: Int = 0
        @Volatile
        private var lastNotificationId: Int = -1
        @Volatile
        private var cachedLogoBitmap: Bitmap? = null

        fun loadAppLogoBitmap(context: Context): Bitmap? {
            cachedLogoBitmap?.let { if (!it.isRecycled) return it }
            return try {
                val drawable = ContextCompat.getDrawable(context.applicationContext, R.mipmap.ic_launcher)
                    ?: return null
                val size = 192
                val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bitmap)
                drawable.setBounds(0, 0, size, size)
                drawable.draw(canvas)
                cachedLogoBitmap = bitmap
                bitmap
            } catch (_: Throwable) {
                null
            }
        }
    }

    private val notificationManager =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private var activeGatt: BluetoothGatt? = null
    private var lastDispatchedSignature: String = ""

    var onConnectionStateChanged: ((connected: Boolean, name: String, battery: Int?) -> Unit)? = null

    init {
        ensureChannels()
    }

    private fun ensureChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val navAlertChannel = NotificationChannel(
                CHANNEL_WATCH_NAV,
                "Instruksi Navigasi Redmi Watch",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Di-mirror ke Redmi Watch 5 Active melalui aplikasi Mi Fitness"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 220, 100, 220)
                setShowBadge(true)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            notificationManager.createNotificationChannel(navAlertChannel)
        }
    }

    fun sendTestNotification() {
        val title = "⬅️ 150 m • Belok kiri"
        val body = "Jl. M.H. Thamrin | 42 km/j | ETA 10:24 (Tes Koneksi)"
        dispatchRaw(title, body, forceAlert = true)
    }

    fun pushTurnInstruction(snapshot: NavigationSnapshot, forcePulse: Boolean = false): Boolean {
        val distLabel = GeoMath.formatDistance(snapshot.nextTurnDistanceMeters.toDouble())
        val prefix = if (snapshot.maneuver.glyph.isNotBlank()) "${snapshot.maneuver.glyph} " else ""
        val title = "$prefix$distLabel • ${snapshot.maneuver.label}"
        val body = "${snapshot.nextStreet} | ${snapshot.speedKmh} km/j | ETA ${snapshot.etaClock}"
        val signature = "$title|${snapshot.nextStreet}|${snapshot.etaClock}"

        if (!forcePulse && signature == lastDispatchedSignature) return false
        lastDispatchedSignature = signature
        dispatchRaw(title, body, forceAlert = forcePulse)
        return true
    }

    fun pushExternalNavAlert(title: String, body: String, forceAlert: Boolean = true) {
        dispatchRaw(title, body, forceAlert = forceAlert)
    }

    private fun dispatchRaw(title: String, body: String, forceAlert: Boolean) {
        val now = System.currentTimeMillis()
        // Mi Fitness pada HyperOS sering mengabaikan update pada ID notifikasi yang sama.
        // Rotasi ID + cancel ID lama agar setiap belokan terbaca sebagai notifikasi baru & bergetar di jam.
        val nextId = if (forceAlert) {
            val prevId = lastNotificationId
            if (prevId != -1) {
                notificationManager.cancel(prevId)
            }
            alertSeq = (alertSeq + 1) % 2
            (WATCH_ALERT_NOTIFICATION_ID + alertSeq).also { lastNotificationId = it }
        } else {
            if (lastNotificationId != -1) lastNotificationId else WATCH_ALERT_NOTIFICATION_ID.also { lastNotificationId = it }
        }

        val logo = loadAppLogoBitmap(context)
        val builder = NotificationCompat.Builder(context, CHANNEL_WATCH_NAV)
            .setSmallIcon(R.drawable.ic_stat_wristnav)
            .setColor(Color.parseColor("#2563EB"))
            .setContentTitle(title)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
        if (logo != null) {
            builder.setLargeIcon(logo)
        }
        if (body.isNotBlank()) {
            builder.setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        }
        val notification = builder
            // Mi Fitness pada Redmi Watch 5 Active sering menyaring CATEGORY_NAVIGATION.
            // CATEGORY_MESSAGE membuat notifikasi diteruskan sebagai pesan penting ke jam.
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setDefaults(NotificationCompat.DEFAULT_VIBRATE or NotificationCompat.DEFAULT_LIGHTS)
            .setWhen(now)
            .setShowWhen(true)
            .setAutoCancel(true)
            .setOnlyAlertOnce(!forceAlert)
            .setOngoing(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        notificationManager.notify(nextId, notification)

        // Broadcast opsional bagi pengguna Gadgetbridge (Xiaomi Protobuf)
        val gbIntent = Intent("nodomain.freeyourgadget.gadgetbridge.ACTION_NOTIFICATION").apply {
            putExtra("title", title)
            putExtra("body", body)
            putExtra("package", context.packageName)
        }
        context.sendBroadcast(gbIntent)
    }

    @SuppressLint("MissingPermission")
    fun findBondedRedmiWatch(): BluetoothDevice? {
        return try {
            val btManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
            val adapter: BluetoothAdapter = btManager.adapter ?: return null
            adapter.bondedDevices?.firstOrNull { device ->
                val name = device.name.orEmpty().lowercase()
                name.contains("redmi watch 5") || name.contains("redmi watch") || name.contains("m2351")
            }
        } catch (_: SecurityException) {
            null
        }
    }

    @SuppressLint("MissingPermission")
    fun attachBatteryMonitor(device: BluetoothDevice) {
        try {
            activeGatt?.close()
            activeGatt = device.connectGatt(context, true, object : BluetoothGattCallback() {
                override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
                    if (newState == BluetoothProfile.STATE_CONNECTED) {
                        onConnectionStateChanged?.invoke(true, device.name ?: "Redmi Watch 5 Active", null)
                        try {
                            gatt.discoverServices()
                        } catch (_: SecurityException) {
                        }
                    } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        onConnectionStateChanged?.invoke(false, device.name ?: "Redmi Watch 5 Active", null)
                    }
                }

                override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
                    try {
                        val batteryChar = gatt.getService(BATTERY_SERVICE_UUID)
                            ?.getCharacteristic(BATTERY_LEVEL_CHAR_UUID)
                        if (batteryChar != null) {
                            gatt.readCharacteristic(batteryChar)
                        }
                    } catch (_: SecurityException) {
                    }
                }

                @Deprecated("Deprecated in API 33")
                override fun onCharacteristicRead(
                    gatt: BluetoothGatt,
                    characteristic: BluetoothGattCharacteristic,
                    status: Int
                ) {
                    if (characteristic.uuid == BATTERY_LEVEL_CHAR_UUID && status == BluetoothGatt.GATT_SUCCESS) {
                        val level = characteristic.value?.firstOrNull()?.toInt()?.and(0xFF)
                        onConnectionStateChanged?.invoke(true, device.name ?: "Redmi Watch 5 Active", level)
                    }
                }
            })
        } catch (_: SecurityException) {
        }
    }

    fun release() {
        try {
            activeGatt?.close()
        } catch (_: SecurityException) {
        }
        activeGatt = null
    }
}
