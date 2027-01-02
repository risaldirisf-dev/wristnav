package id.wristnav.rw5active.service

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import id.wristnav.rw5active.ble.WatchBridgeManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ParsedGoogleMapsNav(
    val title: String,
    val body: String,
    val signature: String,
    val maneuverKey: String,
    val distanceMeters: Int?
)

object GoogleMapsRelayStore {
    private const val PREFS_NAME = "wristnav_prefs"
    private const val KEY_ENABLED = "gmaps_relay_enabled"

    private val _enabled = MutableStateFlow(true)
    val enabled: StateFlow<Boolean> = _enabled

    private val _listenerConnected = MutableStateFlow(false)
    val listenerConnected: StateFlow<Boolean> = _listenerConnected

    private val _activeForwarding = MutableStateFlow(false)
    val activeForwarding: StateFlow<Boolean> = _activeForwarding

    private val _lastTitle = MutableStateFlow("")
    val lastTitle: StateFlow<String> = _lastTitle

    private val _lastBody = MutableStateFlow("")
    val lastBody: StateFlow<String> = _lastBody

    private val _lastTime = MutableStateFlow("")
    val lastTime: StateFlow<String> = _lastTime

    private val _forwardedCount = MutableStateFlow(0)
    val forwardedCount: StateFlow<Int> = _forwardedCount

    private val _rawSeenCount = MutableStateFlow(0)
    val rawSeenCount: StateFlow<Int> = _rawSeenCount

    private val _lastRawPreview = MutableStateFlow("")
    val lastRawPreview: StateFlow<String> = _lastRawPreview

    private val _lastDiagnostic = MutableStateFlow("Menunggu notifikasi Google Maps…")
    val lastDiagnostic: StateFlow<String> = _lastDiagnostic

    @Volatile
    var onManualScanRequested: (() -> String)? = null

    private var loaded = false

    fun load(context: Context) {
        if (loaded) return
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        _enabled.value = prefs.getBoolean(KEY_ENABLED, true)
        loaded = true
    }

    fun setEnabled(context: Context, value: Boolean) {
        _enabled.value = value
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ENABLED, value)
            .apply()
        if (!value) {
            _activeForwarding.value = false
            _lastDiagnostic.value = "Relay dimatikan oleh pengguna"
        }
    }

    fun setListenerConnected(connected: Boolean) {
        _listenerConnected.value = connected
        if (!connected) {
            _activeForwarding.value = false
            _lastDiagnostic.value = "Layanan belum terhubung — matikan & nyalakan ulang Akses Notifikasi"
        } else {
            _lastDiagnostic.value = "Layanan terhubung • siap membaca Google Maps"
        }
    }

    fun setActiveForwarding(active: Boolean) {
        _activeForwarding.value = active
    }

    fun recordRawSeen(preview: String, note: String) {
        val stamp = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        _rawSeenCount.value += 1
        _lastRawPreview.value = "[$stamp] $preview"
        _lastDiagnostic.value = note
    }

    fun setDiagnostic(note: String) {
        _lastDiagnostic.value = note
    }

    fun recordForwarded(title: String, body: String) {
        val stamp = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        _lastTitle.value = title
        _lastBody.value = body
        _lastTime.value = stamp
        _forwardedCount.value += 1
    }

    fun isPermissionGranted(context: Context): Boolean {
        return try {
            NotificationManagerCompat
                .getEnabledListenerPackages(context.applicationContext)
                .contains(context.packageName)
        } catch (_: Exception) {
            false
        }
    }

    fun openPermissionSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            val fallback = Intent(Settings.ACTION_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(fallback)
        }
    }

    fun openAppNotificationSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            openPermissionSettings(context)
        }
    }

    fun openGoogleMapsNotificationSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, "com.google.android.apps.maps")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            openPermissionSettings(context)
        }
    }

    @Volatile
    private var lastComponentToggleMs: Long = 0L

    fun isBatteryOptimizationIgnored(context: Context): Boolean {
        return try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
            val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
            pm.isIgnoringBatteryOptimizations(context.packageName)
        } catch (_: Exception) {
            true
        }
    }

    fun openBatteryOptimizationSettings(context: Context) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !isBatteryOptimizationIgnored(context)) {
                val req = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(req)
                return
            }
        } catch (_: Exception) {
        }
        try {
            val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            openAppDetailsSettings(context)
        }
    }

    fun openAutoStartSettings(context: Context) {
        val candidates = listOf(
            Intent().apply {
                component = ComponentName(
                    "com.miui.securitycenter",
                    "com.miui.permcenter.autostart.AutoStartManagementActivity"
                )
            },
            Intent().apply {
                component = ComponentName(
                    "com.coloros.safecenter",
                    "com.coloros.safecenter.permission.startup.StartupAppListActivity"
                )
            },
            Intent().apply {
                component = ComponentName(
                    "com.vivo.permissionmanager",
                    "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"
                )
            },
            Intent().apply {
                component = ComponentName(
                    "com.huawei.systemmanager",
                    "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"
                )
            }
        )
        for (intent in candidates) {
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                return
            } catch (_: Exception) {
            }
        }
        openAppDetailsSettings(context)
    }

    private fun openAppDetailsSettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            openPermissionSettings(context)
        }
    }

    fun ensureRebind(context: Context, forceToggle: Boolean = false) {
        if (!isPermissionGranted(context)) return
        val appCtx = context.applicationContext
        val cn = ComponentName(appCtx, GoogleMapsNotificationListener::class.java)
        try {
            // Pada Redmi/HyperOS, layanan yang dihentikan semalaman sering gagal menyambung ulang hanya dengan requestRebind().
            // Reset state komponen secara sinkron (aman, tidak pernah meninggalkan status nonaktif) lalu panggil requestRebind().
            val now = System.currentTimeMillis()
            val shouldToggle = !_listenerConnected.value && (forceToggle || now - lastComponentToggleMs > 12_000L)
            if (shouldToggle) {
                lastComponentToggleMs = now
                val pm = appCtx.packageManager
                pm.setComponentEnabledSetting(
                    cn,
                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP
                )
                pm.setComponentEnabledSetting(
                    cn,
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP
                )
            }
            NotificationListenerService.requestRebind(cn)
        } catch (_: Exception) {
            try {
                NotificationListenerService.requestRebind(cn)
            } catch (_: Exception) {
            }
        }
    }

    fun triggerManualScan(context: Context): String {
        if (!isPermissionGranted(context)) {
            return "Izin Akses Notifikasi belum aktif."
        }
        val callback = onManualScanRequested
        if (callback != null && _listenerConnected.value) {
            return callback.invoke()
        }
        ensureRebind(context, forceToggle = true)
        val afterToggle = onManualScanRequested
        return if (afterToggle != null) {
            afterToggle.invoke()
        } else {
            val msg = "Menyambung ulang layanan notifikasi…"
            _lastDiagnostic.value = msg
            msg
        }
    }

    fun sendTestForward(context: Context) {
        val title = "⬅️ 200 m • Belok kiri"
        val body = "Jl. Jend. Sudirman | 12 mnt · 4,2 km (Tes Google Maps)"
        WatchBridgeManager(context.applicationContext)
            .pushExternalNavAlert(title, body, forceAlert = true)
        recordForwarded(title, body)
        setDiagnostic("Tes terkirim ke sistem notifikasi HP")
    }
}

class GoogleMapsNotificationListener : NotificationListenerService() {

    companion object {
        const val GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps"

        fun isGoogleMapsPackage(pkg: String?): Boolean {
            if (pkg.isNullOrBlank()) return false
            val p = pkg.lowercase(Locale.ROOT)
            return p == GOOGLE_MAPS_PACKAGE ||
                p == "com.google.android.apps.mapslite" ||
                p.startsWith("com.google.android.apps.gmm")
        }

        private val DISTANCE_REGEX = Regex(
            """(\d+(?:[.,]\d+)?)\s*(km|m|ft|mi)\b""",
            RegexOption.IGNORE_CASE
        )

        private val ETA_SEGMENT_REGEX = Regex(
            """^(?:tiba|eta|arrives?|estimasi(?:\s+tiba)?)\s+(?:pukul\s+|at\s+)?\d{1,2}[:.]\d{2}\b""",
            RegexOption.IGNORE_CASE
        )

        private val DURATION_SEGMENT_REGEX = Regex(
            """^\d+\s*(?:mnt|min|menit|jam|hr|h)(?:\s+\d+\s*(?:mnt|min|menit))?$""",
            RegexOption.IGNORE_CASE
        )

        private val CLOCK_ONLY_REGEX = Regex("""^\d{1,2}[:.]\d{2}$""")

        private val ARRIVAL_PHRASE_REGEX = Regex(
            """\b(?:anda\s+telah\s+tiba(?:\s+di\s+tujuan)?|tiba\s+di\s+tujuan|you\s+have\s+arrived(?:\s+at\s+(?:your\s+)?destination)?|arrived\s+at\s+(?:your\s+)?destination)\b""",
            RegexOption.IGNORE_CASE
        )

        private val PLACEHOLDER_LINE_REGEX = Regex(
            """^(?:memulai\s+navigasi|starting\s+navigation|navigasi\s+dimulai|navigation\s+started|navigasi|navigation|menghitung\s+rute|calculating\s+route|menghitung\s+ulang(?:\s+rute)?|rerouting|mencari\s+(?:sinyal\s+)?gps|searching\s+for\s+gps|menghubungkan\s+ke\s+gps|memuat\s+rute|loading\s+route|google\s+maps|maps)(?:[.…\s!]*)$""",
            RegexOption.IGNORE_CASE
        )

        private val MANEUVER_PREFIX_REGEX = Regex(
            """^(?:(?:dalam\s+)?\d+(?:[.,]\d+)?\s*(?:km|m|ft|mi)\b[,\s•·-]*)?(?:putar\s+balik|u-?turn|belok\s+(?:tajam\s+|agak\s+)?(?:kiri|kanan)|turn\s+(?:sharp\s+|slight\s+)?(?:left|right)|tajam\s+(?:kiri|kanan)|agak\s+(?:kiri|kanan)|slight\s+(?:left|right)|keep\s+(?:left|right)|tetap\s+di\s+(?:kiri|kanan)|keluar|exit|bundaran|roundabout)(?:\s+(?:dalam|in)\s+\d+(?:[.,]\d+)?\s*(?:km|m|ft|mi)\b)?\s*(?:(?:ke|menuju|di|onto|toward|towards|on|via)\s+)?""",
            RegexOption.IGNORE_CASE
        )

        private val NON_NAV_KEYWORDS = listOf(
            "mengunduh", "downloading", "ulasan", "review", "linimasa", "timeline",
            "lokasi parkir", "parking location", "berbagi lokasi", "location sharing",
            "foto anda", "your photo", "kontribusi", "contribution", "pembaruan aplikasi"
        )

        private val NAV_KEYWORDS = listOf(
            "belok", "turn", "lurus", "straight", "continue", "head", "terus", "pergilah",
            "ke arah", "barat", "timur", "utara", "selatan", "ikuti", "ambil", "masuk", "tetap", "kemudian",
            "bundaran", "roundabout", "putar balik", "u-turn", "uturn",
            "agak kiri", "slight left", "keep left", "tetap di kiri",
            "agak kanan", "slight right", "keep right", "tetap di kanan",
            "tiba", "arrived", "tujuan", "destination", "keluar", "exit",
            "menuju", "toward", "onto", "ke jl", "ke jalan", "on jl", "mnt", "min", "eta"
        )
    }

    private lateinit var watchBridge: WatchBridgeManager
    private var lastSignature: String = ""
    private var lastManeuverKey: String = ""
    private var lastDistanceBucket: Int = -1
    private var lastForwardTimeMs: Long = 0L

    override fun onCreate() {
        super.onCreate()
        GoogleMapsRelayStore.load(this)
        watchBridge = WatchBridgeManager(this)
        GoogleMapsRelayStore.onManualScanRequested = { scanActiveNotificationsNow() }
    }

    override fun onDestroy() {
        GoogleMapsRelayStore.onManualScanRequested = null
        super.onDestroy()
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        GoogleMapsRelayStore.load(this)
        GoogleMapsRelayStore.setListenerConnected(true)
        GoogleMapsRelayStore.onManualScanRequested = { scanActiveNotificationsNow() }
        scanActiveNotificationsNow()
    }

    override fun onListenerDisconnected() {
        GoogleMapsRelayStore.setListenerConnected(false)
        try {
            if (GoogleMapsRelayStore.isPermissionGranted(this)) {
                val cn = ComponentName(applicationContext, GoogleMapsNotificationListener::class.java)
                NotificationListenerService.requestRebind(cn)
            }
        } catch (_: Exception) {
        }
        super.onListenerDisconnected()
    }

    private fun scanActiveNotificationsNow(): String {
        return try {
            val allNotifs = activeNotifications.orEmpty()
            val mapsNotifs = allNotifs.filter { isGoogleMapsPackage(it.packageName) }
            if (mapsNotifs.isEmpty()) {
                val pkgs = allNotifs.map { it.packageName }.distinct().take(8).joinToString(", ")
                val msg = "Google Maps tidak ditemukan di bilah notif (${allNotifs.size} aktif: ${pkgs.ifBlank { "kosong" }}). Cek Izin Notif Maps!"
                GoogleMapsRelayStore.setDiagnostic(msg)
                msg
            } else {
                var forwarded = 0
                mapsNotifs.forEach { sbn ->
                    if (handleGoogleMapsSbn(sbn, force = true)) forwarded++
                }
                if (forwarded > 0) {
                    "Berhasil membaca & meneruskan $forwarded notifikasi Google Maps!"
                } else {
                    "Ditemukan ${mapsNotifs.size} notif Google Maps — cek catatan diagnostik di kartu."
                }
            }
        } catch (e: Exception) {
            val msg = "Gagal memindai notif: ${e.message ?: "error"}"
            GoogleMapsRelayStore.setDiagnostic(msg)
            msg
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || !isGoogleMapsPackage(sbn.packageName)) return
        handleGoogleMapsSbn(sbn, force = false)
    }

    private fun handleGoogleMapsSbn(sbn: StatusBarNotification, force: Boolean): Boolean {
        GoogleMapsRelayStore.load(this)
        if (!GoogleMapsRelayStore.enabled.value) {
            GoogleMapsRelayStore.setDiagnostic("Dilewati: relay sedang nonaktif")
            return false
        }

        // Jika navigasi bawaan aplikasi sedang berjalan, hindari bentrok instruksi di jam
        if (NavigationForegroundService.snapshot.value.isNavigating) {
            GoogleMapsRelayStore.recordRawSeen("Navigasi bawaan aktif", "Dilewati: hentikan navigasi bawaan agar tidak bentrok")
            return false
        }

        val notification = sbn.notification ?: return false
        val parsed = parseGoogleMapsNotification(notification)
        if (parsed == null) {
            return false
        }

        val now = System.currentTimeMillis()
        val distBucket = computeDistanceBucket(parsed.distanceMeters)
        val maneuverChanged = parsed.maneuverKey != lastManeuverKey
        val distBucketChanged = distBucket != -1 && distBucket != lastDistanceBucket
        val enteredCriticalBucket = distBucket in listOf(50, 100, 150, 200, 300, 400, 500, 1000) && distBucket != lastDistanceBucket
        val sameSignature = parsed.signature == lastSignature
        val elapsed = now - lastForwardTimeMs

        if (!force && sameSignature) return false
        if (!force && !maneuverChanged && !enteredCriticalBucket && elapsed < 3000L) return false

        val shouldAlert = force || maneuverChanged || enteredCriticalBucket || (distBucketChanged && elapsed >= 5000L) || lastForwardTimeMs == 0L || elapsed >= 10000L
        watchBridge.pushExternalNavAlert(parsed.title, parsed.body, forceAlert = shouldAlert)
        GoogleMapsRelayStore.setActiveForwarding(true)
        GoogleMapsRelayStore.recordForwarded(parsed.title, parsed.body)
        GoogleMapsRelayStore.setDiagnostic("Berhasil diteruskan ke notifikasi HP (CHANNEL_MESSAGE)")

        lastSignature = parsed.signature
        lastManeuverKey = parsed.maneuverKey
        lastDistanceBucket = distBucket
        lastForwardTimeMs = now
        return true
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        if (sbn == null || !isGoogleMapsPackage(sbn.packageName)) return
        val stillHasMaps = try {
            activeNotifications?.any { isGoogleMapsPackage(it.packageName) && it.key != sbn.key } == true
        } catch (_: Exception) {
            false
        }
        if (stillHasMaps) return
        lastSignature = ""
        lastManeuverKey = ""
        lastDistanceBucket = -1
        lastForwardTimeMs = 0L
        GoogleMapsRelayStore.setActiveForwarding(false)
        GoogleMapsRelayStore.setDiagnostic("Notifikasi Google Maps ditutup")
    }

    @Suppress("DEPRECATION")
    private fun extractAllTextsFromNotification(notification: Notification): MutableList<String> {
        val collected = mutableListOf<String>()
        val extras = notification.extras
        if (extras != null) {
            listOf(
                Notification.EXTRA_TITLE_BIG,
                Notification.EXTRA_TITLE,
                Notification.EXTRA_BIG_TEXT,
                Notification.EXTRA_TEXT,
                Notification.EXTRA_SUB_TEXT,
                Notification.EXTRA_INFO_TEXT,
                Notification.EXTRA_SUMMARY_TEXT
            ).forEach { key ->
                val v = extras.getCharSequence(key)?.toString()?.trim().orEmpty()
                if (v.isNotBlank()) collected.add(v)
            }
            extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
                ?.mapNotNull { it?.toString()?.trim() }
                ?.filter { it.isNotBlank() }
                ?.forEach { collected.add(it) }

            // Scan extra teks lain hanya jika memuat informasi jarak (agar metadata internal tidak bocor ke jam)
            val ignoredExtraKeys = setOf(
                "android.template", "android.appInfo", "android.icon",
                "android.reduced.images", "android.showWhen", "android.showChronometer",
                "android.colorized", "android.originatingUserId", "android.substName"
            )
            try {
                for (key in extras.keySet()) {
                    if (key in ignoredExtraKeys) continue
                    val value = extras.get(key)
                    when (value) {
                        is CharSequence -> {
                            val t = normalizeSpaces(value.toString())
                            if (t.isNotBlank() && t.length <= 160 && DISTANCE_REGEX.containsMatchIn(t)) {
                                collected.add(t)
                            }
                        }
                        is Array<*> -> value.forEach { item ->
                            val t = normalizeSpaces((item as? CharSequence)?.toString().orEmpty())
                            if (t.isNotBlank() && t.length <= 160 && DISTANCE_REGEX.containsMatchIn(t)) {
                                collected.add(t)
                            }
                        }
                    }
                }
            } catch (_: Throwable) {
            }
        }

        // Ambil tickerText jika tersedia
        val ticker = notification.tickerText?.toString()?.trim().orEmpty()
        if (ticker.isNotBlank()) collected.add(ticker)

        // Ambil teks dari WearableExtender pages (banyak dipakai Google Maps)
        try {
            val wearable = NotificationCompat.WearableExtender(notification)
            wearable.pages.forEach { page ->
                val px = page.extras ?: return@forEach
                listOf(
                    Notification.EXTRA_TITLE_BIG,
                    Notification.EXTRA_TITLE,
                    Notification.EXTRA_BIG_TEXT,
                    Notification.EXTRA_TEXT,
                    Notification.EXTRA_SUB_TEXT
                ).forEach { key ->
                    val v = px.getCharSequence(key)?.toString()?.trim().orEmpty()
                    if (v.isNotBlank()) collected.add(v)
                }
                px.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
                    ?.mapNotNull { it?.toString()?.trim() }
                    ?.filter { it.isNotBlank() }
                    ?.forEach { collected.add(it) }
            }
        } catch (_: Throwable) {
        }

        // Fallback penting: Google Maps versi baru sering menyimpan arah & jarak hanya di RemoteViews!
        val remoteCandidates = listOfNotNull(
            notification.bigContentView,
            notification.headsUpContentView,
            notification.contentView,
            notification.publicVersion?.bigContentView,
            notification.publicVersion?.contentView
        )
        remoteCandidates.forEach { rv ->
            collected.addAll(extractTextsFromRemoteViews(rv))
        }

        // Ambil teks tambahan dari publicVersion jika ada
        notification.publicVersion?.extras?.let { px ->
            listOf(Notification.EXTRA_TITLE, Notification.EXTRA_TEXT, Notification.EXTRA_BIG_TEXT, Notification.EXTRA_SUB_TEXT)
                .forEach { key ->
                    val v = px.getCharSequence(key)?.toString()?.trim().orEmpty()
                    if (v.isNotBlank()) collected.add(v)
                }
        }

        return collected
            .map { normalizeSpaces(it) }
            .filter { it.isNotBlank() }
            .distinct()
            .toMutableList()
    }

    private fun normalizeSpaces(input: String): String {
        return input
            .replace('\u00A0', ' ')
            .replace('\u2009', ' ')
            .replace('\u202F', ' ')
            .replace("\\s+".toRegex(), " ")
            .trim()
    }

    private fun extractTextsFromRemoteViews(remoteViews: RemoteViews): List<String> {
        val result = mutableListOf<String>()
        // Strategi 1: inflate aman untuk membaca semua TextView & contentDescription jarak
        try {
            val root = remoteViews.apply(this, FrameLayout(this))
            collectTextViews(root, result)
        } catch (_: Throwable) {
        }

        // Strategi 2: baca ReflectionAction("setText" / "setContentDescription") langsung + nested RemoteViews
        if (result.isEmpty() || result.none { DISTANCE_REGEX.containsMatchIn(normalizeSpaces(it)) }) {
            collectRemoteViewsActions(remoteViews, result, depth = 0)
        }
        return result.distinct()
    }

    private fun findFieldInHierarchy(clazz: Class<*>?, fieldName: String): java.lang.reflect.Field? {
        var current = clazz
        while (current != null && current != Any::class.java) {
            try {
                val f = current.getDeclaredField(fieldName)
                f.isAccessible = true
                return f
            } catch (_: NoSuchFieldException) {
                current = current.superclass
            }
        }
        return null
    }

    private fun collectRemoteViewsActions(remoteViews: RemoteViews, out: MutableList<String>, depth: Int) {
        if (depth > 2) return
        try {
            val actionsField = findFieldInHierarchy(RemoteViews::class.java, "mActions") ?: return
            val actions = actionsField.get(remoteViews) as? Iterable<*> ?: return
            for (action in actions) {
                if (action == null) continue
                try {
                    val nestedField = action.javaClass.declaredFields.firstOrNull { f ->
                        RemoteViews::class.java.isAssignableFrom(f.type)
                    }
                    if (nestedField != null) {
                        nestedField.isAccessible = true
                        val nestedRv = nestedField.get(action) as? RemoteViews
                        if (nestedRv != null) {
                            collectRemoteViewsActions(nestedRv, out, depth + 1)
                            continue
                        }
                    }
                    val methodField = findFieldInHierarchy(action.javaClass, "methodName") ?: continue
                    val methodName = methodField.get(action) as? String ?: continue
                    if (methodName != "setText" && methodName != "setContentDescription") continue
                    val valueField = findFieldInHierarchy(action.javaClass, "value") ?: continue
                    val text = (valueField.get(action) as? CharSequence)?.toString()?.trim().orEmpty()
                    if (text.isBlank()) continue
                    if (methodName == "setText" || DISTANCE_REGEX.containsMatchIn(normalizeSpaces(text))) {
                        out.add(text)
                    }
                } catch (_: Throwable) {
                }
            }
        } catch (_: Throwable) {
        }
    }

    private fun collectTextViews(view: View?, out: MutableList<String>) {
        if (view == null || view.visibility == View.GONE) return
        if (view is TextView) {
            val txt = view.text?.toString()?.trim().orEmpty()
            if (txt.isNotBlank()) out.add(txt)
        }
        val desc = view.contentDescription?.toString()?.trim().orEmpty()
        if (desc.isNotBlank() && DISTANCE_REGEX.containsMatchIn(normalizeSpaces(desc))) {
            out.add(desc)
        }
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                collectTextViews(view.getChildAt(i), out)
            }
        }
    }

    private fun parseGoogleMapsNotification(notification: Notification): ParsedGoogleMapsNav? {
        val texts = extractAllTextsFromNotification(notification)
        val isOngoing = (notification.flags and Notification.FLAG_ONGOING_EVENT) != 0
        val isNavCategory = notification.category == Notification.CATEGORY_NAVIGATION
        val isGroupSummary = (notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0

        if (isGroupSummary && texts.isEmpty()) {
            GoogleMapsRelayStore.recordRawSeen("Group summary kosong", "Dilewati: ringkasan grup notifikasi")
            return null
        }

        val combined = texts.joinToString(" · ")
        if (combined.isBlank()) {
            GoogleMapsRelayStore.recordRawSeen(
                "Teks kosong (ongoing=$isOngoing, cat=${notification.category ?: "-"})",
                "Notif Google Maps terdeteksi, tetapi teks tidak bisa diekstrak"
            )
            return null
        }

        val lower = combined.lowercase(Locale.ROOT)
        if (NON_NAV_KEYWORDS.any { lower.contains(it) }) {
            GoogleMapsRelayStore.recordRawSeen(combined.take(90), "Dilewati: bukan notifikasi rute navigasi")
            return null
        }

        val hasDistance = DISTANCE_REGEX.containsMatchIn(combined)
        val hasNavKeyword = NAV_KEYWORDS.any { lower.contains(it) }

        if (!isNavCategory && !isOngoing && !(hasDistance && hasNavKeyword)) {
            GoogleMapsRelayStore.recordRawSeen(combined.take(90), "Dilewati: bukan notifikasi ongoing/navigasi")
            return null
        }

        GoogleMapsRelayStore.recordRawSeen(combined.take(120), "Navigasi terdeteksi → memproses…")

        val instructionLines = mutableListOf<String>()
        val etaLines = mutableListOf<String>()
        for (line in texts) {
            val sanitized = line.replace(ARRIVAL_PHRASE_REGEX, " ").replace("\\s+".toRegex(), " ").trim()
            if (sanitized.isBlank() || PLACEHOLDER_LINE_REGEX.matches(sanitized)) continue
            if (isEtaOrSummaryLine(sanitized)) {
                etaLines.add(sanitized)
            } else {
                instructionLines.add(sanitized)
            }
        }

        if (instructionLines.isEmpty() && (!hasDistance || etaLines.isEmpty())) {
            GoogleMapsRelayStore.recordRawSeen(combined.take(90), "Menunggu arahan belokan dari Google Maps…")
            return null
        }

        val instructionCombined = instructionLines.joinToString(" · ")
        val maneuverSource = instructionCombined.lowercase(Locale.ROOT)
        val (arrowGlyph, maneuverLabel, maneuverKey) = detectManeuver(maneuverSource)

        // Prioritaskan jarak dari baris arahan belokan, baru fallback ke ringkasan ETA jika tidak ada
        val (distText, distMeters) = extractDistanceFromCandidates(instructionLines, etaLines, combined)

        val primaryInstruction = instructionLines
            .firstOrNull { !isDistanceOnly(it) }
            .orEmpty()

        val arrowPrefix = if (arrowGlyph.isNotBlank()) "$arrowGlyph " else ""
        val watchTitle = when {
            distText != null -> "$arrowPrefix$distText • $maneuverLabel"
            primaryInstruction.isNotBlank() -> "$arrowPrefix${primaryInstruction.take(44)}"
            else -> "$arrowPrefix$maneuverLabel"
        }

        val bodyParts = mutableListOf<String>()
        if (distText != null && primaryInstruction.isNotBlank()) {
            val cleanedStreet = stripRedundantPrefix(primaryInstruction)
            val detail = when {
                cleanedStreet.isNotBlank() && !cleanedStreet.equals(maneuverLabel, ignoreCase = true) -> cleanedStreet
                !primaryInstruction.equals(maneuverLabel, ignoreCase = true) -> primaryInstruction
                else -> ""
            }
            if (detail.isNotBlank()) bodyParts.add(detail)
        } else {
            instructionLines
                .drop(if (primaryInstruction.isNotBlank()) 1 else 0)
                .filter { !isDistanceOnly(it) && !it.equals(primaryInstruction, ignoreCase = true) && !watchTitle.contains(it, ignoreCase = true) }
                .forEach { bodyParts.add(it) }
        }

        val etaText = etaLines.joinToString(" · ")
        if (etaText.isNotBlank()) {
            bodyParts.add(etaText)
        }

        val watchBody = bodyParts
            .map { it.trim() }
            .filter { it.isNotBlank() && !it.equals(watchTitle, ignoreCase = true) && (distText != null || !it.equals(primaryInstruction, ignoreCase = true)) }
            .distinct()
            .joinToString(" | ")
            .take(180)

        val sig = "$maneuverKey|${distText.orEmpty()}|$watchTitle|$watchBody"
        return ParsedGoogleMapsNav(
            title = watchTitle,
            body = watchBody,
            signature = sig,
            maneuverKey = maneuverKey,
            distanceMeters = distMeters
        )
    }

    private fun isEtaOrSummaryLine(text: String): Boolean {
        val parts = text.split("·", "•", "|").map { it.trim() }.filter { it.isNotBlank() }
        if (parts.isEmpty()) return false
        return parts.all { part ->
            ETA_SEGMENT_REGEX.containsMatchIn(part) ||
                DURATION_SEGMENT_REGEX.containsMatchIn(part) ||
                CLOCK_ONLY_REGEX.matches(part) ||
                isDistanceOnly(part)
        } && parts.any { part ->
            ETA_SEGMENT_REGEX.containsMatchIn(part) ||
                DURATION_SEGMENT_REGEX.containsMatchIn(part) ||
                CLOCK_ONLY_REGEX.matches(part)
        }
    }

    private fun isDistanceOnly(text: String): Boolean {
        val match = DISTANCE_REGEX.matchEntire(text.trim()) ?: return false
        return match.value.isNotBlank()
    }

    private fun stripRedundantPrefix(text: String): String {
        return text
            .replace(MANEUVER_PREFIX_REGEX, "")
            .replace(Regex("""^(?:dalam\s+)?\d+(?:[.,]\d+)?\s*(?:km|m|ft|mi)\b[,\s•·-]*""", RegexOption.IGNORE_CASE), "")
            .replace("\\s+".toRegex(), " ")
            .trim()
            .trimStart(',', '-', '·', '•')
            .trim()
    }

    private fun extractDistanceFromCandidates(
        instructionLines: List<String>,
        etaLines: List<String>,
        fallbackText: String
    ): Pair<String?, Int?> {
        for (line in instructionLines) {
            val found = extractDistance(line)
            if (found.first != null) return found
        }
        for (line in etaLines) {
            val found = extractDistance(line)
            if (found.first != null) return found
        }
        return extractDistance(fallbackText)
    }

    private fun extractDistance(text: String): Pair<String?, Int?> {
        val match = DISTANCE_REGEX.find(text) ?: return Pair(null, null)
        val numStr = match.groupValues[1]
        val rawNum = numStr.replace(',', '.').toDoubleOrNull() ?: return Pair(match.value.trim(), null)
        val unit = match.groupValues[2].lowercase(Locale.ROOT)
        val meters = when (unit) {
            "km" -> (rawNum * 1000.0).toInt()
            "mi" -> (rawNum * 1609.34).toInt()
            "ft" -> (rawNum * 0.3048).toInt()
            else -> rawNum.toInt()
        }
        val pretty = "$numStr $unit"
        return Pair(pretty, meters)
    }

    private fun detectManeuver(lower: String): Triple<String, String, String> = when {
        lower.contains("putar balik") || lower.contains("u-turn") || lower.contains("uturn") ->
            Triple("", "Putar balik", "uturn")
        lower.contains("bundaran") || lower.contains("roundabout") ->
            Triple("", "Bundaran", "roundabout")
        lower.contains("tajam kiri") || lower.contains("sharp left") ->
            Triple("⬅️", "Belok tajam kiri", "sharp_left")
        lower.contains("agak kiri") || lower.contains("slight left") || lower.contains("keep left") || lower.contains("tetap di kiri") ->
            Triple("⬅️", "Agak kiri", "slight_left")
        lower.contains("belok kiri") || lower.contains("turn left") || lower.contains(" ke kiri") || lower.contains("on the left") ->
            Triple("⬅️", "Belok kiri", "left")
        lower.contains("tajam kanan") || lower.contains("sharp right") ->
            Triple("➡️", "Belok tajam kanan", "sharp_right")
        lower.contains("agak kanan") || lower.contains("slight right") || lower.contains("keep right") || lower.contains("tetap di kanan") ->
            Triple("➡️", "Agak kanan", "slight_right")
        lower.contains("belok kanan") || lower.contains("turn right") || lower.contains(" ke kanan") || lower.contains("on the right") ->
            Triple("➡️", "Belok kanan", "right")
        lower.contains("keluar") || lower.contains("exit") ->
            Triple("➡️", "Ambil jalur keluar", "exit")
        else ->
            Triple("", "Lurus", "straight")
    }

    private fun computeDistanceBucket(meters: Int?): Int {
        if (meters == null) return -1
        return when {
            meters <= 50 -> 50
            meters <= 100 -> 100
            meters <= 150 -> 150
            meters <= 200 -> 200
            meters <= 300 -> 300
            meters <= 400 -> 400
            meters <= 500 -> 500
            meters <= 1000 -> 1000
            else -> (meters / 1000) * 1000
        }
    }
}
