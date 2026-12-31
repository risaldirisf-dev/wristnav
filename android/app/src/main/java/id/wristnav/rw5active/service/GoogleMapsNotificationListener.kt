package id.wristnav.rw5active.service

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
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
        }
    }

    fun setListenerConnected(connected: Boolean) {
        _listenerConnected.value = connected
        if (!connected) _activeForwarding.value = false
    }

    fun setActiveForwarding(active: Boolean) {
        _activeForwarding.value = active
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

    fun ensureRebind(context: Context) {
        if (!isPermissionGranted(context)) return
        try {
            val cn = ComponentName(context.applicationContext, GoogleMapsNotificationListener::class.java)
            NotificationListenerService.requestRebind(cn)
        } catch (_: Exception) {
        }
    }

    fun sendTestForward(context: Context) {
        val title = "⬅️ 200 m • Belok kiri"
        val body = "Jl. Jend. Sudirman | 12 mnt · 4,2 km (Tes Google Maps)"
        WatchBridgeManager(context.applicationContext)
            .pushExternalNavAlert(title, body, forceAlert = true)
        recordForwarded(title, body)
    }
}

class GoogleMapsNotificationListener : NotificationListenerService() {

    companion object {
        const val GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps"

        private val DISTANCE_REGEX = Regex(
            """(\d+(?:[.,]\d+)?)\s*(km|m|ft|mi)\b""",
            RegexOption.IGNORE_CASE
        )

        private val NON_NAV_KEYWORDS = listOf(
            "mengunduh", "downloading", "ulasan", "review", "linimasa", "timeline",
            "lokasi parkir", "parking location", "berbagi lokasi", "location sharing",
            "foto anda", "your photo", "kontribusi", "contribution", "pembaruan aplikasi"
        )

        private val NAV_KEYWORDS = listOf(
            "belok", "turn", "lurus", "straight", "continue", "head", "terus",
            "ke arah", "barat", "timur", "utara", "selatan", "ikuti", "ambil", "masuk", "tetap",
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
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        GoogleMapsRelayStore.load(this)
        GoogleMapsRelayStore.setListenerConnected(true)
        // Langsung cek apakah ada notifikasi navigasi Google Maps yang sudah aktif saat service terhubung
        try {
            activeNotifications
                ?.filter { it.packageName == GOOGLE_MAPS_PACKAGE }
                ?.forEach { onNotificationPosted(it) }
        } catch (_: Exception) {
        }
    }

    override fun onListenerDisconnected() {
        GoogleMapsRelayStore.setListenerConnected(false)
        super.onListenerDisconnected()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || sbn.packageName != GOOGLE_MAPS_PACKAGE) return
        GoogleMapsRelayStore.load(this)
        if (!GoogleMapsRelayStore.enabled.value) return

        // Jika navigasi bawaan aplikasi sedang berjalan, hindari bentrok instruksi di jam
        if (NavigationForegroundService.snapshot.value.isNavigating) return

        val notification = sbn.notification ?: return
        val parsed = parseGoogleMapsNotification(notification) ?: return

        val now = System.currentTimeMillis()
        val distBucket = computeDistanceBucket(parsed.distanceMeters)
        val maneuverChanged = parsed.maneuverKey != lastManeuverKey
        val enteredCriticalBucket = distBucket in listOf(50, 100, 200, 500) && distBucket != lastDistanceBucket
        val sameSignature = parsed.signature == lastSignature
        val elapsed = now - lastForwardTimeMs

        if (sameSignature) return
        if (!maneuverChanged && !enteredCriticalBucket && elapsed < 3500L) return

        val shouldAlert = maneuverChanged || enteredCriticalBucket || lastForwardTimeMs == 0L || elapsed >= 12000L
        watchBridge.pushExternalNavAlert(parsed.title, parsed.body, forceAlert = shouldAlert)
        GoogleMapsRelayStore.setActiveForwarding(true)
        GoogleMapsRelayStore.recordForwarded(parsed.title, parsed.body)

        lastSignature = parsed.signature
        lastManeuverKey = parsed.maneuverKey
        lastDistanceBucket = distBucket
        lastForwardTimeMs = now
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        if (sbn == null || sbn.packageName != GOOGLE_MAPS_PACKAGE) return
        lastSignature = ""
        lastManeuverKey = ""
        lastDistanceBucket = -1
        lastForwardTimeMs = 0L
        GoogleMapsRelayStore.setActiveForwarding(false)
    }

    private fun parseGoogleMapsNotification(notification: Notification): ParsedGoogleMapsNav? {
        val extras = notification.extras ?: return null
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val titleBig = extras.getCharSequence(Notification.EXTRA_TITLE_BIG)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()
        val infoText = extras.getCharSequence(Notification.EXTRA_INFO_TEXT)?.toString()?.trim().orEmpty()
        val summaryText = extras.getCharSequence(Notification.EXTRA_SUMMARY_TEXT)?.toString()?.trim().orEmpty()
        val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.mapNotNull { it?.toString()?.trim() }
            ?.filter { it.isNotBlank() }
            ?.joinToString(" · ")
            .orEmpty()

        val bestTitle = if (titleBig.length > title.length) titleBig else title
        val primaryText = listOf(bigText, text, lines)
            .filter { it.isNotBlank() }
            .maxByOrNull { it.length }
            .orEmpty()

        val combined = listOf(bestTitle, primaryText, subText, infoText, summaryText)
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString(" · ")
        if (combined.isBlank()) return null

        val lower = combined.lowercase(Locale.ROOT)
        if (NON_NAV_KEYWORDS.any { lower.contains(it) }) return null

        val isOngoing = (notification.flags and Notification.FLAG_ONGOING_EVENT) != 0
        val isNavCategory = notification.category == Notification.CATEGORY_NAVIGATION
        val hasDistance = DISTANCE_REGEX.containsMatchIn(combined)
        val hasNavKeyword = NAV_KEYWORDS.any { lower.contains(it) }

        // Terima semua notifikasi navigasi ongoing Google Maps (selama bukan ulasan/unduh/linimasa)
        if (!isNavCategory && !isOngoing && !(hasDistance && hasNavKeyword)) {
            return null
        }

        val (glyph, maneuverLabel, maneuverKey) = detectManeuver(lower)
        val (distText, distMeters) = extractDistance(title, primaryText)

        val watchTitle = when {
            maneuverKey == "arrive" -> "$glyph $maneuverLabel"
            distText != null -> "$glyph $distText • $maneuverLabel"
            else -> "$glyph $maneuverLabel"
        }

        val mainInstruction = listOf(primaryText, title)
            .firstOrNull { it.isNotBlank() && it != distText }
            ?.replace("\\s+".toRegex(), " ")
            ?.trim()
            .orEmpty()

        val etaPart = listOf(subText, infoText)
            .firstOrNull { it.isNotBlank() }
            ?.replace("\\s+".toRegex(), " ")
            ?.trim()
            .orEmpty()

        val watchBody = listOf(mainInstruction, etaPart)
            .filter { it.isNotBlank() }
            .distinct()
            .joinToString("\n")
            .ifBlank { combined }

        val sig = "$maneuverKey|${distText.orEmpty()}|$mainInstruction|$etaPart"
        return ParsedGoogleMapsNav(
            title = watchTitle,
            body = watchBody,
            signature = sig,
            maneuverKey = maneuverKey,
            distanceMeters = distMeters
        )
    }

    private fun extractDistance(title: String, text: String): Pair<String?, Int?> {
        val match = DISTANCE_REGEX.find(title) ?: DISTANCE_REGEX.find(text) ?: return Pair(null, null)
        val rawNum = match.groupValues[1].replace(',', '.').toDoubleOrNull() ?: return Pair(match.value, null)
        val unit = match.groupValues[2].lowercase(Locale.ROOT)
        val meters = when (unit) {
            "km" -> (rawNum * 1000.0).toInt()
            "mi" -> (rawNum * 1609.34).toInt()
            "ft" -> (rawNum * 0.3048).toInt()
            else -> rawNum.toInt()
        }
        val pretty = match.value.replace("\\s+".toRegex(), " ").trim()
        return Pair(pretty, meters)
    }

    private fun detectManeuver(lower: String): Triple<String, String, String> = when {
        lower.contains("tiba") || lower.contains("arrived") || lower.contains("tujuan di ") || lower.contains("destination is on") ->
            Triple("🏁", "Tiba di tujuan", "arrive")
        lower.contains("putar balik") || lower.contains("u-turn") || lower.contains("uturn") ->
            Triple("↩️", "Putar balik", "uturn")
        lower.contains("bundaran") || lower.contains("roundabout") ->
            Triple("🔄", "Bundaran", "roundabout")
        lower.contains("tajam kiri") || lower.contains("sharp left") ->
            Triple("↙️", "Tajam kiri", "sharp_left")
        lower.contains("agak kiri") || lower.contains("slight left") || lower.contains("keep left") || lower.contains("tetap di kiri") ->
            Triple("↖️", "Agak kiri", "slight_left")
        lower.contains("belok kiri") || lower.contains("turn left") || lower.contains(" ke kiri") || lower.contains("on the left") ->
            Triple("⬅️", "Belok kiri", "left")
        lower.contains("tajam kanan") || lower.contains("sharp right") ->
            Triple("↘️", "Tajam kanan", "sharp_right")
        lower.contains("agak kanan") || lower.contains("slight right") || lower.contains("keep right") || lower.contains("tetap di kanan") ->
            Triple("↗️", "Agak kanan", "slight_right")
        lower.contains("belok kanan") || lower.contains("turn right") || lower.contains(" ke kanan") || lower.contains("on the right") ->
            Triple("➡️", "Belok kanan", "right")
        lower.contains("keluar") || lower.contains("exit") ->
            Triple("↗️", "Ambil jalur keluar", "exit")
        else ->
            Triple("⬆️", "Lurus", "straight")
    }

    private fun computeDistanceBucket(meters: Int?): Int {
        if (meters == null) return -1
        return when {
            meters <= 50 -> 50
            meters <= 100 -> 100
            meters <= 200 -> 200
            meters <= 500 -> 500
            meters <= 1000 -> 1000
            else -> (meters / 1000) * 1000
        }
    }
}
