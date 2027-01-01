package id.wristnav.rw5active.service

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import id.wristnav.rw5active.R
import id.wristnav.rw5active.ble.WatchBridgeManager
import id.wristnav.rw5active.data.db.TripDatabase
import id.wristnav.rw5active.data.db.TripEntity
import id.wristnav.rw5active.haptics.VibrationEngine
import id.wristnav.rw5active.model.ActiveRouteStore
import id.wristnav.rw5active.model.DefaultConfig
import id.wristnav.rw5active.model.GeoMath
import id.wristnav.rw5active.model.LatLngPoint
import id.wristnav.rw5active.model.ManeuverType
import id.wristnav.rw5active.model.NavigationSnapshot
import id.wristnav.rw5active.routing.OsrmClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

class NavigationForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "wrist_nav_fg_service"
        const val NOTIFICATION_ID = 101
        const val ACTION_START = "id.wristnav.ACTION_START"
        const val ACTION_STOP = "id.wristnav.ACTION_STOP"
        const val ACTION_TEST_WATCH = "id.wristnav.ACTION_TEST_WATCH"

        private val _snapshot = MutableStateFlow(NavigationSnapshot())
        val snapshot: StateFlow<NavigationSnapshot> = _snapshot
    }

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var fusedClient: FusedLocationProviderClient
    private lateinit var watchBridge: WatchBridgeManager
    private lateinit var vibrationEngine: VibrationEngine
    private val osrmClient = OsrmClient()
    private var wakeLock: PowerManager.WakeLock? = null

    private var reroutingInProgress = false
    private var rerouteCount = 0
    private var packetsSent = 0
    private var tripStartMillis = 0L

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val loc: Location = result.lastLocation ?: return
            val accuracy = if (loc.hasAccuracy()) loc.accuracy else 999f

            // Filter sinyal GPS kasar agar tidak memicu false reroute
            if (accuracy > DefaultConfig.MAX_ACCEPTABLE_ACCURACY_METERS) {
                _snapshot.value = _snapshot.value.copy(
                    gpsActive = true,
                    gpsAccuracyMeters = accuracy.toInt()
                )
                return
            }

            val currentPoint = LatLngPoint(loc.latitude, loc.longitude)
            val speedKmh = if (loc.hasSpeed()) (loc.speed * 3.6).toInt().coerceAtLeast(0) else 0
            val route = ActiveRouteStore.activeRoute.value ?: return

            val (offRouteMeters, traveledMeters) = GeoMath.projectOntoRoute(currentPoint, route.geometry)

            // Deteksi keluar jalur -> hitung ulang otomatis
            if (offRouteMeters > DefaultConfig.OFF_ROUTE_THRESHOLD_METERS && !reroutingInProgress) {
                triggerAutoReroute(currentPoint)
                return
            }

            val totalDist = route.totalDistanceMeters.coerceAtLeast(1.0)
            val remainingMeters = (totalDist - traveledMeters).coerceAtLeast(0.0)
            val remainingSeconds = route.totalDurationSeconds * (remainingMeters / totalDist)
            val etaClock = GeoMath.formatEtaClock(remainingSeconds)

            var currentStep = route.steps.firstOrNull()
            var nextStep = route.steps.getOrNull(1) ?: currentStep
            for (i in route.steps.indices) {
                val s = route.steps[i]
                if (s.cumulativeDistanceMeters <= traveledMeters) {
                    currentStep = s
                    nextStep = route.steps.getOrNull(i + 1) ?: s
                }
            }

            val nextTurnDist = ((nextStep?.cumulativeDistanceMeters ?: totalDist) - traveledMeters)
                .coerceAtLeast(0.0)
                .toInt()

            val arrived = remainingMeters <= 25.0
            val maneuver = if (arrived) ManeuverType.ARRIVE else (nextStep?.maneuver ?: ManeuverType.STRAIGHT)
            val nextStreet = if (arrived) ActiveRouteStore.destination.value.name else (nextStep?.streetName ?: "-")

            val updated = _snapshot.value.copy(
                isNavigating = !arrived,
                isRerouting = false,
                statusText = if (arrived) "Tiba di tujuan" else "Navigasi berjalan",
                maneuver = maneuver,
                nextTurnDistanceMeters = if (arrived) 0 else nextTurnDist,
                currentStreet = currentStep?.streetName ?: "-",
                nextStreet = nextStreet,
                speedKmh = speedKmh,
                etaClock = etaClock,
                remainingMeters = remainingMeters.toInt(),
                remainingMinutes = (remainingSeconds / 60.0).toInt().coerceAtLeast(0),
                gpsActive = true,
                gpsAccuracyMeters = accuracy.toInt(),
                currentPoint = currentPoint,
                headingDeg = if (loc.hasBearing()) loc.bearing else _snapshot.value.headingDeg,
                rerouteCount = rerouteCount,
                packetsSent = packetsSent
            )

            val hitRule = if (arrived) null else vibrationEngine.evaluate(
                stepIndex = nextStep?.index ?: 0,
                maneuver = maneuver,
                distanceMeters = nextTurnDist
            )

            val dispatched = watchBridge.pushTurnInstruction(updated, forcePulse = hitRule != null || arrived)
            if (dispatched) {
                packetsSent += 1
            }

            _snapshot.value = updated.copy(packetsSent = packetsSent)
            updateForegroundNotification(_snapshot.value)

            if (arrived) {
                vibrationEngine.vibratePhone(3)
                saveTripRecord(route.mode.label, totalDist, route.totalDurationSeconds)
                stopNavigation(markArrived = true)
            }
        }
    }

    private fun triggerAutoReroute(fromPoint: LatLngPoint) {
        reroutingInProgress = true
        rerouteCount += 1
        _snapshot.value = _snapshot.value.copy(
            isRerouting = true,
            statusText = "Keluar jalur — menghitung ulang…"
        )
        vibrationEngine.vibratePhone(2)
        val dest = ActiveRouteStore.destination.value.point
        val mode = ActiveRouteStore.activeRoute.value?.mode ?: id.wristnav.rw5active.model.TransportMode.MOTORCYCLE

        serviceScope.launch {
            val result = osrmClient.fetchRoutes(fromPoint, dest, mode)
            result.onSuccess { routes ->
                routes.firstOrNull()?.let { newRoute ->
                    ActiveRouteStore.setActiveRoute(newRoute)
                    vibrationEngine.resetForNewTrip()
                }
            }
            reroutingInProgress = false
            _snapshot.value = _snapshot.value.copy(
                isRerouting = false,
                statusText = "Rute diperbarui",
                rerouteCount = rerouteCount
            )
        }
    }

    private fun saveTripRecord(modeLabel: String, distMeters: Double, fallbackDurationSec: Double) {
        val elapsedSec = if (tripStartMillis > 0L) {
            ((System.currentTimeMillis() - tripStartMillis) / 1000.0).coerceAtLeast(10.0)
        } else {
            fallbackDurationSec.coerceAtLeast(10.0)
        }
        val avgSpeed = ((distMeters / elapsedSec) * 3.6).toInt().coerceAtLeast(1)
        val entity = TripEntity(
            timestampMillis = System.currentTimeMillis(),
            originName = ActiveRouteStore.origin.value.name,
            destinationName = ActiveRouteStore.destination.value.name,
            modeName = modeLabel,
            distanceMeters = distMeters,
            durationSeconds = elapsedSec,
            avgSpeedKmh = avgSpeed,
            rerouteCount = rerouteCount
        )
        serviceScope.launch(Dispatchers.IO) {
            TripDatabase.getInstance(applicationContext).tripDao().insertTrip(entity)
        }
    }

    override fun onCreate() {
        super.onCreate()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
        watchBridge = WatchBridgeManager(this)
        vibrationEngine = VibrationEngine(this)
        watchBridge.onConnectionStateChanged = { connected, name, battery ->
            _snapshot.value = _snapshot.value.copy(
                watchConnected = connected,
                watchName = name,
                watchBatteryPercent = battery
            )
        }
        ensureChannel()
    }

    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopNavigation(markArrived = false)
                return START_NOT_STICKY
            }
            ACTION_TEST_WATCH -> {
                watchBridge.sendTestNotification()
                vibrationEngine.vibratePhone(2)
                return START_NOT_STICKY
            }
        }

        vibrationEngine.resetForNewTrip()
        rerouteCount = 0
        packetsSent = 0
        tripStartMillis = System.currentTimeMillis()

        val pm = getSystemService(POWER_SERVICE) as PowerManager
        if (wakeLock?.isHeld != true) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "WristNav::GpsLock").apply {
                acquire(2 * 60 * 60 * 1000L)
            }
        }

        startForeground(NOTIFICATION_ID, buildNotification(_snapshot.value))

        watchBridge.findBondedRedmiWatch()?.let { device ->
            _snapshot.value = _snapshot.value.copy(
                watchConnected = true,
                watchName = device.name ?: "Redmi Watch 5 Active"
            )
            watchBridge.attachBatteryMonitor(device)
        }

        val intervalMs = ActiveRouteStore.gpsIntervalSeconds.value * 1000L
        val req = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, intervalMs)
            .setMinUpdateDistanceMeters(3f)
            .setWaitForAccurateLocation(true)
            .build()

        try {
            fusedClient.requestLocationUpdates(req, locationCallback, Looper.getMainLooper())
        } catch (_: SecurityException) {
            _snapshot.value = _snapshot.value.copy(statusText = "Izin lokasi belum diberikan")
        }
        return START_STICKY
    }

    private fun stopNavigation(markArrived: Boolean) {
        try {
            fusedClient.removeLocationUpdates(locationCallback)
        } catch (_: SecurityException) {
        }
        watchBridge.release()
        if (wakeLock?.isHeld == true) wakeLock?.release()
        _snapshot.value = _snapshot.value.copy(
            isNavigating = false,
            isRerouting = false,
            gpsActive = false,
            statusText = if (markArrived) "Tiba di tujuan" else "Navigasi dihentikan"
        )
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        serviceScope.cancel()
        watchBridge.release()
        if (wakeLock?.isHeld == true) wakeLock?.release()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Layanan Navigasi Latar Belakang",
                NotificationManager.IMPORTANCE_LOW
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
    }

    private fun buildNotification(s: NavigationSnapshot): Notification {
        val logo = WatchBridgeManager.loadAppLogoBitmap(this)
        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_wristnav)
            .setColor(0xFF2563EB.toInt())
            .setContentTitle("Wrist Navigation aktif")
            .setContentText("${s.maneuver.label} • ${GeoMath.formatDistance(s.nextTurnDistanceMeters.toDouble())} • ${s.speedKmh} km/j")
            .setOngoing(true)
        if (logo != null) {
            builder.setLargeIcon(logo)
        }
        return builder.build()
    }

    private fun updateForegroundNotification(s: NavigationSnapshot) {
        getSystemService(NotificationManager::class.java)
            .notify(NOTIFICATION_ID, buildNotification(s))
    }
}
