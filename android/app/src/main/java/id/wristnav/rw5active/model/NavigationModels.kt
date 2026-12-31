package id.wristnav.rw5active.model

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

enum class TransportMode(val label: String, val osrmProfile: String) {
    MOTORCYCLE("Motor", "driving"),
    CAR("Mobil", "driving"),
    BICYCLE("Sepeda", "bike"),
    FOOT("Jalan kaki", "foot")
}

enum class ManeuverType(val glyph: String, val label: String) {
    DEPART("⬆️", "Mulai"),
    STRAIGHT("⬆️", "Lurus"),
    SLIGHT_LEFT("↖️", "Agak kiri"),
    LEFT("⬅️", "Belok kiri"),
    SHARP_LEFT("⬅️", "Belok tajam kiri"),
    SLIGHT_RIGHT("↗️", "Agak kanan"),
    RIGHT("➡️", "Belok kanan"),
    SHARP_RIGHT("➡️", "Belok tajam kanan"),
    UTURN("↩️", "Putar balik"),
    ROUNDABOUT("🔄", "Bundaran"),
    ARRIVE("🏁", "Tiba di tujuan")
}

data class LatLngPoint(val lat: Double, val lng: Double)

data class PlaceItem(
    val name: String,
    val displayName: String,
    val point: LatLngPoint
)

data class RouteStep(
    val index: Int,
    val instruction: String,
    val streetName: String,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val cumulativeDistanceMeters: Double,
    val maneuver: ManeuverType,
    val location: LatLngPoint
)

data class ComputedRoute(
    val label: String,
    val mode: TransportMode,
    val totalDistanceMeters: Double,
    val totalDurationSeconds: Double,
    val geometry: List<LatLngPoint>,
    val steps: List<RouteStep>
)

data class VibrationRule(
    val id: String,
    val label: String,
    val distanceMeters: Int,
    val pulses: Int,
    val enabled: Boolean = true
)

data class NavigationSnapshot(
    val isNavigating: Boolean = false,
    val isRerouting: Boolean = false,
    val statusText: String = "Siap navigasi",
    val maneuver: ManeuverType = ManeuverType.STRAIGHT,
    val nextTurnDistanceMeters: Int = 0,
    val currentStreet: String = "-",
    val nextStreet: String = "-",
    val speedKmh: Int = 0,
    val etaClock: String = "--:--",
    val remainingMeters: Int = 0,
    val remainingMinutes: Int = 0,
    val gpsActive: Boolean = false,
    val gpsAccuracyMeters: Int? = null,
    val currentPoint: LatLngPoint? = null,
    val headingDeg: Float = 0f,
    val watchConnected: Boolean = false,
    val watchName: String = "Redmi Watch 5 Active",
    val watchBatteryPercent: Int? = null,
    val rerouteCount: Int = 0,
    val packetsSent: Int = 0
)

object DefaultConfig {
    val defaultRules = listOf(
        VibrationRule(id = "t500", label = "Persiapan belokan", distanceMeters = 500, pulses = 1, enabled = true),
        VibrationRule(id = "t200", label = "Belokan mendekat", distanceMeters = 200, pulses = 2, enabled = true),
        VibrationRule(id = "t50", label = "Belok sekarang", distanceMeters = 50, pulses = 3, enabled = true)
    )
    const val DEFAULT_GPS_INTERVAL_SECONDS: Int = 2
    const val OFF_ROUTE_THRESHOLD_METERS: Double = 45.0
    const val MAX_ACCEPTABLE_ACCURACY_METERS: Float = 55f
    const val DEFAULT_PREVENT_STRAIGHT_SPAM: Boolean = true
}

/**
 * Singleton state store agar MainActivity dan NavigationForegroundService selalu sinkron.
 */
object ActiveRouteStore {
    private val _origin = MutableStateFlow(
        PlaceItem("Monumen Nasional", "Gambir, Jakarta Pusat", LatLngPoint(-6.175392, 106.827153))
    )
    val origin: StateFlow<PlaceItem> = _origin

    private val _destination = MutableStateFlow(
        PlaceItem("Bundaran HI", "Jl. M.H. Thamrin, Jakarta Pusat", LatLngPoint(-6.194985, 106.823051))
    )
    val destination: StateFlow<PlaceItem> = _destination

    private val _activeRoute = MutableStateFlow<ComputedRoute?>(null)
    val activeRoute: StateFlow<ComputedRoute?> = _activeRoute

    private val _rules = MutableStateFlow(DefaultConfig.defaultRules)
    val rules: StateFlow<List<VibrationRule>> = _rules

    private val _preventStraightSpam = MutableStateFlow(DefaultConfig.DEFAULT_PREVENT_STRAIGHT_SPAM)
    val preventStraightSpam: StateFlow<Boolean> = _preventStraightSpam

    private val _gpsIntervalSeconds = MutableStateFlow(DefaultConfig.DEFAULT_GPS_INTERVAL_SECONDS)
    val gpsIntervalSeconds: StateFlow<Int> = _gpsIntervalSeconds

    fun setOrigin(item: PlaceItem) { _origin.value = item }
    fun setDestination(item: PlaceItem) { _destination.value = item }
    fun setActiveRoute(route: ComputedRoute?) { _activeRoute.value = route }
    fun setRules(next: List<VibrationRule>) { _rules.value = next }
    fun setPreventStraightSpam(value: Boolean) { _preventStraightSpam.value = value }
    fun setGpsIntervalSeconds(seconds: Int) { _gpsIntervalSeconds.value = seconds }
}

object GeoMath {
    private const val EARTH_RADIUS_M = 6371000.0

    fun haversineMeters(a: LatLngPoint, b: LatLngPoint): Double {
        val dLat = Math.toRadians(b.lat - a.lat)
        val dLng = Math.toRadians(b.lng - a.lng)
        val lat1 = Math.toRadians(a.lat)
        val lat2 = Math.toRadians(b.lat)
        val sinLat = sin(dLat / 2.0)
        val sinLng = sin(dLng / 2.0)
        val h = sinLat * sinLat + cos(lat1) * cos(lat2) * sinLng * sinLng
        return 2.0 * EARTH_RADIUS_M * atan2(sqrt(h), sqrt(1.0 - h))
    }

    /**
     * Mengembalikan Pair(jarakMinimumKeRuteMeter, jarakTempuhDiSepanjangRuteMeter)
     */
    fun projectOntoRoute(point: LatLngPoint, geometry: List<LatLngPoint>): Pair<Double, Double> {
        if (geometry.isEmpty()) return Pair(0.0, 0.0)
        if (geometry.size == 1) return Pair(haversineMeters(point, geometry.first()), 0.0)

        var bestDist = Double.MAX_VALUE
        var bestTraveled = 0.0
        var acc = 0.0
        for (i in 0 until geometry.size - 1) {
            val a = geometry[i]
            val b = geometry[i + 1]
            val d = haversineMeters(point, a)
            if (d < bestDist) {
                bestDist = d
                bestTraveled = acc
            }
            acc += haversineMeters(a, b)
        }
        val dLast = haversineMeters(point, geometry.last())
        if (dLast < bestDist) {
            bestDist = dLast
            bestTraveled = acc
        }
        return Pair(bestDist, bestTraveled)
    }

    fun formatDistance(meters: Double): String {
        if (meters >= 1000.0) {
            return String.format(Locale("id", "ID"), "%.1f km", meters / 1000.0)
        }
        val rounded = if (meters < 50.0) (meters / 5.0).toInt() * 5 else (meters / 10.0).toInt() * 10
        return "${rounded.coerceAtLeast(0)} m"
    }

    fun formatDuration(seconds: Double): String {
        val mins = (seconds / 60.0).roundToInt().coerceAtLeast(1)
        if (mins >= 60) {
            val h = mins / 60
            val m = mins % 60
            return if (m == 0) "$h jam" else "$h jam $m mnt"
        }
        return "$mins mnt"
    }

    fun formatEtaClock(remainingSeconds: Double): String {
        val target = Date(System.currentTimeMillis() + (remainingSeconds.coerceAtLeast(0.0) * 1000.0).toLong())
        return SimpleDateFormat("HH:mm", Locale.getDefault()).format(target)
    }
}
