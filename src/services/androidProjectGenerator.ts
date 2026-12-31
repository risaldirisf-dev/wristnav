import JSZip from 'jszip';
import { WatchSettings } from '../types/navigation';

export interface ProjectFileEntry {
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'markdown';
  description: string;
  content: string;
}

export function generateAndroidProjectFiles(settings: WatchSettings): ProjectFileEntry[] {
  const t500 = settings.vibrationThresholds[0]?.distanceMeters ?? 500;
  const p500 = settings.vibrationThresholds[0]?.pulses ?? 1;
  const t200 = settings.vibrationThresholds[1]?.distanceMeters ?? 200;
  const p200 = settings.vibrationThresholds[1]?.pulses ?? 2;
  const t50 = settings.vibrationThresholds[2]?.distanceMeters ?? 50;
  const p50 = settings.vibrationThresholds[2]?.pulses ?? 3;

  return [
    {
      path: 'settings.gradle.kts',
      language: 'gradle',
      description: 'Konfigurasi root Gradle Android Studio',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "WristNavigation"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      language: 'gradle',
      description: 'Versi plugin Kotlin, Android Gradle Plugin, dan KSP',
      content: `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
    id("com.google.devtools.ksp") version "2.0.21-1.0.27" apply false
}
`,
    },
    {
      path: 'gradle.properties',
      language: 'gradle',
      description: 'Konfigurasi AndroidX, NonTransitiveRClass, dan memori JVM Gradle',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      language: 'gradle',
      description: 'GitHub Actions otomatis untuk build APK Android di cloud',
      content: `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-24.04
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v6
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Prepare Android SDK 35
        run: |
          SDK_ROOT="\${ANDROID_HOME:-\${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
          echo "ANDROID_HOME=\$SDK_ROOT" >> "\$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=\$SDK_ROOT" >> "\$GITHUB_ENV"
          SDKMANAGER=\$(command -v sdkmanager || find "\$SDK_ROOT/cmdline-tools" -type f -name sdkmanager 2>/dev/null | sort -V | tail -n 1 || true)
          if [ -n "\$SDKMANAGER" ]; then
            yes | "\$SDKMANAGER" --licenses > /dev/null 2>&1 || true
            "\$SDKMANAGER" --install "platform-tools" "platforms;android-35" "build-tools;35.0.0"
          else
            echo "sdkmanager not found at \$SDK_ROOT; relying on preinstalled SDK"
          fi

      - name: Setup Gradle 8.9
        uses: gradle/actions/setup-gradle@v6
        with:
          gradle-version: '8.9'

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon --stacktrace

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: wrist-navigation-rw5active-debug-apk
          path: app/build/outputs/apk/debug/*.apk
          if-no-files-found: error
`,
    },
    {
      path: 'app/proguard-rules.pro',
      language: 'gradle',
      description: 'Aturan ProGuard dasar proyek Android',
      content: `-keep class id.wristnav.rw5active.data.db.** { *; }
-keep class id.wristnav.rw5active.model.** { *; }
`,
    },
    {
      path: 'app/build.gradle.kts',
      language: 'gradle',
      description: 'Dependencies Compose, Fused Location, Room, OSMDroid, OkHttp, Coroutines',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.devtools.ksp")
}

android {
    namespace = "id.wristnav.rw5active"
    compileSdk = 35

    defaultConfig {
        applicationId = "id.wristnav.rw5active"
        minSdk = 26 // Android 8.0+
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0-rw5active"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation(platform("androidx.compose:compose-bom:2024.11.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    // GPS - Fused Location Provider
    implementation("com.google.android.gms:play-services-location:21.3.0")

    // Database riwayat perjalanan - Room
    implementation("androidx.room:room-runtime:2.6.1")
    implementation("androidx.room:room-ktx:2.6.1")
    ksp("androidx.room:room-compiler:2.6.1")

    // Peta OpenStreetMap native Android
    implementation("org.osmdroid:osmdroid-android:6.1.20")

    // Routing OSRM & Geocoding Nominatim
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      language: 'xml',
      description: 'Izin lokasi presisi, background, Bluetooth 5.3, Foreground Service, dan Notification',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />

    <!-- Foreground Service navigasi -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <!-- Bluetooth LE (Android 12+ & legacy Android 8-11) -->
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />

    <application
        android:allowBackup="true"
        android:label="Wrist Navigation"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize"
            android:theme="@android:style/Theme.Material.Light.NoActionBar">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".service.NavigationForegroundService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="location" />
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/model/NavigationModels.kt',
      language: 'kotlin',
      description: 'Model data, kalkulasi geometri Haversine/rute, dan state store bersama antara UI & Service',
      content: `package id.wristnav.rw5active.model

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.atan2
import kotlin.math.cos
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
    val watchConnected: Boolean = false,
    val watchName: String = "Redmi Watch 5 Active",
    val watchBatteryPercent: Int? = null,
    val rerouteCount: Int = 0,
    val packetsSent: Int = 0
)

object DefaultConfig {
    val defaultRules = listOf(
        VibrationRule(id = "t500", label = "Persiapan belokan", distanceMeters = ${t500}, pulses = ${p500}, enabled = true),
        VibrationRule(id = "t200", label = "Belokan mendekat", distanceMeters = ${t200}, pulses = ${p200}, enabled = true),
        VibrationRule(id = "t50", label = "Belok sekarang", distanceMeters = ${t50}, pulses = ${p50}, enabled = true)
    )
    const val DEFAULT_GPS_INTERVAL_SECONDS: Int = ${settings.gpsIntervalSeconds}
    const val OFF_ROUTE_THRESHOLD_METERS: Double = 45.0
    const val MAX_ACCEPTABLE_ACCURACY_METERS: Float = 55f
    const val DEFAULT_PREVENT_STRAIGHT_SPAM: Boolean = ${settings.preventStraightSpam}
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
        return "\${rounded.coerceAtLeast(0)} m"
    }

    fun formatEtaClock(remainingSeconds: Double): String {
        val target = Date(System.currentTimeMillis() + (remainingSeconds.coerceAtLeast(0.0) * 1000.0).toLong())
        return SimpleDateFormat("HH:mm", Locale.getDefault()).format(target)
    }
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/routing/OsrmClient.kt',
      language: 'kotlin',
      description: 'Klien lengkap OSRM Routing + Nominatim Indonesia Search + Reverse Geocoding + parser link Google Maps',
      content: `package id.wristnav.rw5active.routing

import id.wristnav.rw5active.model.ComputedRoute
import id.wristnav.rw5active.model.LatLngPoint
import id.wristnav.rw5active.model.ManeuverType
import id.wristnav.rw5active.model.PlaceItem
import id.wristnav.rw5active.model.RouteStep
import id.wristnav.rw5active.model.TransportMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern

class OsrmClient {
    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    fun parseCoordinatesOrMapsUrl(raw: String): LatLngPoint? {
        val input = raw.trim()
        if (input.isEmpty()) return null

        val patterns = listOf(
            Pattern.compile("!3d(-?\\\\d+\\\\.\\\\d+)!4d(-?\\\\d+\\\\.\\\\d+)"),
            Pattern.compile("@(-?\\\\d+\\\\.\\\\d+),\\\\s*(-?\\\\d+\\\\.\\\\d+)"),
            Pattern.compile("(?:[?&](?:q|ll|query|center)=|geo:)(-?\\\\d+\\\\.\\\\d+)(?:,|%2C)\\\\s*(-?\\\\d+\\\\.\\\\d+)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("^(-?\\\\d{1,2}\\\\.\\\\d{3,})\\\\s*[,\\\\s]\\\\s*(-?\\\\d{1,3}\\\\.\\\\d{3,})$")
        )
        for (pattern in patterns) {
            val m = pattern.matcher(input)
            if (m.find()) {
                val lat = m.group(1)?.toDoubleOrNull()
                val lng = m.group(2)?.toDoubleOrNull()
                if (lat != null && lng != null && lat in -90.0..90.0 && lng in -180.0..180.0) {
                    return LatLngPoint(lat, lng)
                }
            }
        }
        return null
    }

    suspend fun searchPlaces(query: String): Result<List<PlaceItem>> = withContext(Dispatchers.IO) {
        val trimmed = query.trim()
        if (trimmed.length < 2) return@withContext Result.success(emptyList())

        val directPoint = parseCoordinatesOrMapsUrl(trimmed)
        if (directPoint != null) {
            val item = reverseGeocode(directPoint.lat, directPoint.lng)
            return@withContext Result.success(listOf(item))
        }

        try {
            val encoded = URLEncoder.encode(trimmed, "UTF-8")
            val url = "https://nominatim.openstreetmap.org/search?format=jsonv2&q=\$encoded" +
                "&countrycodes=id&limit=6&addressdetails=1&accept-language=id"
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "WristNavigation-RW5Active/1.0 (Android)")
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    return@withContext Result.failure(IllegalStateException("Nominatim HTTP \${res.code}"))
                }
                val arr = JSONArray(res.body?.string().orEmpty())
                val list = mutableListOf<PlaceItem>()
                for (i in 0 until arr.length()) {
                    val obj = arr.getJSONObject(i)
                    val display = obj.optString("display_name")
                    val name = obj.optString("name").ifBlank { display.substringBefore(",").trim() }
                    list.add(
                        PlaceItem(
                            name = name,
                            displayName = display,
                            point = LatLngPoint(obj.getDouble("lat"), obj.getDouble("lon"))
                        )
                    )
                }
                Result.success(list)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun reverseGeocode(lat: Double, lng: Double): PlaceItem = withContext(Dispatchers.IO) {
        val fallback = PlaceItem(
            name = "Titik (\${String.format("%.6f", lat)}, \${String.format("%.6f", lng)})",
            displayName = "Koordinat GPS presisi",
            point = LatLngPoint(lat, lng)
        )
        try {
            val url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=\$lat&lon=\$lng&zoom=18&addressdetails=1&accept-language=id"
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "WristNavigation-RW5Active/1.0 (Android)")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@withContext fallback
                val obj = JSONObject(res.body?.string().orEmpty())
                val addr = obj.optJSONObject("address")
                val road = addr?.optString("road").orEmpty()
                val house = addr?.optString("house_number").orEmpty()
                val area = addr?.optString("village").orEmpty()
                    .ifBlank { addr?.optString("suburb").orEmpty() }
                val roadLabel = if (road.isNotBlank() && house.isNotBlank()) "\$road No.\$house" else road
                val shortName = obj.optString("name").ifBlank {
                    when {
                        roadLabel.isNotBlank() && area.isNotBlank() -> "\$roadLabel, \$area"
                        roadLabel.isNotBlank() -> roadLabel
                        area.isNotBlank() -> area
                        else -> obj.optString("display_name").substringBefore(",")
                    }
                }.ifBlank { fallback.name }
                PlaceItem(
                    name = shortName,
                    displayName = obj.optString("display_name", fallback.displayName),
                    point = LatLngPoint(lat, lng)
                )
            }
        } catch (_: Exception) {
            fallback
        }
    }

    suspend fun fetchRoutes(
        origin: LatLngPoint,
        destination: LatLngPoint,
        mode: TransportMode
    ): Result<List<ComputedRoute>> = withContext(Dispatchers.IO) {
        try {
            val coords = "\${origin.lng},\${origin.lat};\${destination.lng},\${destination.lat}"
            val url = "https://router.project-osrm.org/route/v1/\${mode.osrmProfile}/\$coords" +
                "?overview=full&geometries=geojson&steps=true&alternatives=true"

            val request = Request.Builder()
                .url(url)
                .header("User-Agent", "WristNavigation-RW5Active/1.0 (Android)")
                .build()

            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext Result.failure(IllegalStateException("HTTP \${response.code}"))
                }
                val json = JSONObject(response.body?.string().orEmpty())
                if (json.optString("code") != "Ok") {
                    return@withContext Result.failure(IllegalStateException("Rute tidak ditemukan"))
                }

                val routesArray = json.getJSONArray("routes")
                val parsed = mutableListOf<ComputedRoute>()
                for (rIdx in 0 until routesArray.length().coerceAtMost(3)) {
                    val r = routesArray.getJSONObject(rIdx)
                    val coordsArr = r.getJSONObject("geometry").getJSONArray("coordinates")
                    val geometry = (0 until coordsArr.length()).map { i ->
                        val c = coordsArr.getJSONArray(i)
                        LatLngPoint(lat = c.getDouble(1), lng = c.getDouble(0))
                    }

                    val steps = mutableListOf<RouteStep>()
                    val legs = r.getJSONArray("legs")
                    var sIdx = 0
                    var cumulative = 0.0
                    for (lIdx in 0 until legs.length()) {
                        val legSteps = legs.getJSONObject(lIdx).getJSONArray("steps")
                        for (i in 0 until legSteps.length()) {
                            val s = legSteps.getJSONObject(i)
                            val manObj = s.getJSONObject("maneuver")
                            val locArr = manObj.getJSONArray("location")
                            val maneuver = mapManeuver(
                                manObj.optString("type"),
                                manObj.optString("modifier")
                            )
                            val street = s.optString("name").ifBlank { "Jalan lokal" }
                            val dist = s.optDouble("distance", 0.0)
                            steps.add(
                                RouteStep(
                                    index = sIdx++,
                                    instruction = "\${maneuver.label} ke \$street",
                                    streetName = street,
                                    distanceMeters = dist,
                                    durationSeconds = s.optDouble("duration", 0.0),
                                    cumulativeDistanceMeters = cumulative,
                                    maneuver = maneuver,
                                    location = LatLngPoint(locArr.getDouble(1), locArr.getDouble(0))
                                )
                            )
                            cumulative += dist
                        }
                    }

                    val rawDur = r.optDouble("duration", 60.0)
                    val totalDist = r.optDouble("distance", 0.0)
                    val adjustedDur = when (mode) {
                        TransportMode.MOTORCYCLE -> (rawDur * 0.82).coerceAtLeast(60.0)
                        TransportMode.CAR -> (rawDur * 1.18).coerceAtLeast(60.0)
                        TransportMode.BICYCLE -> (totalDist / (15.0 / 3.6)).coerceAtLeast(60.0)
                        TransportMode.FOOT -> (totalDist / (4.8 / 3.6)).coerceAtLeast(60.0)
                    }

                    parsed.add(
                        ComputedRoute(
                            label = if (rIdx == 0) "Rute Utama" else "Alternatif \$rIdx",
                            mode = mode,
                            totalDistanceMeters = totalDist,
                            totalDurationSeconds = adjustedDur,
                            geometry = geometry,
                            steps = steps
                        )
                    )
                }
                Result.success(parsed)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun mapManeuver(type: String, modifier: String): ManeuverType = when {
        type == "arrive" -> ManeuverType.ARRIVE
        type == "depart" -> ManeuverType.DEPART
        type == "roundabout" || type == "rotary" -> ManeuverType.ROUNDABOUT
        modifier == "uturn" -> ManeuverType.UTURN
        modifier == "left" -> ManeuverType.LEFT
        modifier == "sharp left" -> ManeuverType.SHARP_LEFT
        modifier == "slight left" -> ManeuverType.SLIGHT_LEFT
        modifier == "right" -> ManeuverType.RIGHT
        modifier == "sharp right" -> ManeuverType.SHARP_RIGHT
        modifier == "slight right" -> ManeuverType.SLIGHT_RIGHT
        else -> ManeuverType.STRAIGHT
    }
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/haptics/VibrationEngine.kt',
      language: 'kotlin',
      description: 'Mesin getaran adaptif 500m / 200m / 50m anti-spam jalan lurus',
      content: `package id.wristnav.rw5active.haptics

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import id.wristnav.rw5active.model.ActiveRouteStore
import id.wristnav.rw5active.model.ManeuverType
import id.wristnav.rw5active.model.VibrationRule

class VibrationEngine(private val context: Context) {
    private val triggeredKeys = mutableSetOf<String>()

    fun resetForNewTrip() {
        triggeredKeys.clear()
    }

    fun evaluate(stepIndex: Int, maneuver: ManeuverType, distanceMeters: Int): VibrationRule? {
        if (ActiveRouteStore.preventStraightSpam.value &&
            (maneuver == ManeuverType.STRAIGHT || maneuver == ManeuverType.DEPART)
        ) {
            return null
        }

        val sorted = ActiveRouteStore.rules.value
            .filter { it.enabled }
            .sortedBy { it.distanceMeters }

        for (rule in sorted) {
            if (distanceMeters <= rule.distanceMeters) {
                val key = "\$stepIndex-\${rule.distanceMeters}"
                if (triggeredKeys.add(key)) {
                    vibratePhone(rule.pulses)
                    return rule
                }
            }
        }
        return null
    }

    fun vibratePhone(pulses: Int) {
        val count = pulses.coerceIn(1, 5)
        val timings = mutableListOf(0L)
        repeat(count) { idx ->
            timings.add(if (count == 1) 140L else if (count == 2) 110L else 85L)
            if (idx < count - 1) timings.add(95L)
        }
        val array = timings.toLongArray()

        val vibrator: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            manager.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createWaveform(array, -1))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(array, -1)
        }
    }
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/ble/WatchBridgeManager.kt',
      language: 'kotlin',
      description: 'Bridge Mi Fitness Notification + tes 1-klik + BLE GATT monitor baterai + intent Gadgetbridge',
      content: `package id.wristnav.rw5active.ble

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
import android.os.Build
import androidx.core.app.NotificationCompat
import id.wristnav.rw5active.model.GeoMath
import id.wristnav.rw5active.model.NavigationSnapshot
import java.util.UUID

class WatchBridgeManager(private val context: Context) {

    companion object {
        const val CHANNEL_WATCH_NAV = "wrist_nav_watch_alert"
        const val WATCH_ALERT_NOTIFICATION_ID = 5051
        val BATTERY_SERVICE_UUID: UUID = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb")
        val BATTERY_LEVEL_CHAR_UUID: UUID = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb")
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
        val title = "\${snapshot.maneuver.glyph} \$distLabel • \${snapshot.maneuver.label}"
        val body = "\${snapshot.nextStreet} | \${snapshot.speedKmh} km/j | ETA \${snapshot.etaClock}"
        val signature = "\$title|\${snapshot.nextStreet}|\${snapshot.etaClock}"

        if (!forcePulse && signature == lastDispatchedSignature) return false
        lastDispatchedSignature = signature
        dispatchRaw(title, body, forceAlert = forcePulse)
        return true
    }

    private fun dispatchRaw(title: String, body: String, forceAlert: Boolean) {
        val notification = NotificationCompat.Builder(context, CHANNEL_WATCH_NAV)
            .setSmallIcon(android.R.drawable.ic_menu_directions)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setOnlyAlertOnce(!forceAlert)
            .setOngoing(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        notificationManager.notify(WATCH_ALERT_NOTIFICATION_ID, notification)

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
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/data/db/TripDatabase.kt',
      language: 'kotlin',
      description: 'Database lokal Room untuk menyimpan & menghapus riwayat perjalanan',
      content: `package id.wristnav.rw5active.data.db

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "trip_history")
data class TripEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestampMillis: Long,
    val originName: String,
    val destinationName: String,
    val modeName: String,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val avgSpeedKmh: Int,
    val rerouteCount: Int
)

@Dao
interface TripDao {
    @Query("SELECT * FROM trip_history ORDER BY timestampMillis DESC")
    fun observeAllTrips(): Flow<List<TripEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTrip(trip: TripEntity)

    @Query("DELETE FROM trip_history WHERE id = :tripId")
    suspend fun deleteTrip(tripId: Long)
}

@Database(entities = [TripEntity::class], version = 1, exportSchema = false)
abstract class TripDatabase : RoomDatabase() {
    abstract fun tripDao(): TripDao

    companion object {
        @Volatile private var INSTANCE: TripDatabase? = null

        fun getInstance(context: Context): TripDatabase =
            INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    TripDatabase::class.java,
                    "wrist_navigation.db"
                ).build().also { INSTANCE = it }
            }
    }
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/service/NavigationForegroundService.kt',
      language: 'kotlin',
      description: 'Foreground Service lengkap: GPS presisi, hitung belokan real-time, auto-reroute OSRM, getaran & simpan Room DB',
      content: `package id.wristnav.rw5active.service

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

    private fun buildNotification(s: NavigationSnapshot): Notification =
        NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Wrist Navigation aktif")
            .setContentText("\${s.maneuver.label} • \${GeoMath.formatDistance(s.nextTurnDistanceMeters.toDouble())} • \${s.speedKmh} km/j")
            .setOngoing(true)
            .build()

    private fun updateForegroundNotification(s: NavigationSnapshot) {
        getSystemService(NotificationManager::class.java)
            .notify(NOTIFICATION_ID, buildNotification(s))
    }
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/ui/screens/MapComposable.kt',
      language: 'kotlin',
      description: 'Komponen peta OpenStreetMap interaktif (OSMDroid) di dalam Jetpack Compose',
      content: `package id.wristnav.rw5active.ui.screens

import android.graphics.Color
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import id.wristnav.rw5active.model.ComputedRoute
import id.wristnav.rw5active.model.LatLngPoint
import org.osmdroid.config.Configuration
import org.osmdroid.events.MapEventsReceiver
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline

@Composable
fun OsmNavigationMap(
    origin: LatLngPoint,
    destination: LatLngPoint,
    route: ComputedRoute?,
    riderPoint: LatLngPoint?,
    modifier: Modifier = Modifier,
    onTapMap: (LatLngPoint) -> Unit
) {
    val context = LocalContext.current
    val mapView = remember {
        Configuration.getInstance().userAgentValue = "WristNavigation-RW5Active/1.0"
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            controller.setZoom(15.5)
            controller.setCenter(GeoPoint(origin.lat, origin.lng))
        }
    }

    DisposableEffect(mapView) {
        mapView.onResume()
        onDispose {
            mapView.onPause()
            mapView.onDetach()
        }
    }

    AndroidView(
        factory = { mapView },
        modifier = modifier,
        update = { map ->
            map.overlays.clear()

            map.overlays.add(MapEventsOverlay(object : MapEventsReceiver {
                override fun singleTapConfirmedHelper(p: GeoPoint): Boolean {
                    onTapMap(LatLngPoint(p.latitude, p.longitude))
                    return true
                }

                override fun longPressHelper(p: GeoPoint): Boolean = false
            }))

            route?.let { r ->
                if (r.geometry.isNotEmpty()) {
                    val line = Polyline().apply {
                        outlinePaint.color = Color.parseColor("#2563EB")
                        outlinePaint.strokeWidth = 11f
                        setPoints(r.geometry.map { GeoPoint(it.lat, it.lng) })
                    }
                    map.overlays.add(line)
                }
            }

            val originMarker = Marker(map).apply {
                position = GeoPoint(origin.lat, origin.lng)
                title = "Titik Awal"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
            }
            map.overlays.add(originMarker)

            val destMarker = Marker(map).apply {
                position = GeoPoint(destination.lat, destination.lng)
                title = "Tujuan"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
            }
            map.overlays.add(destMarker)

            riderPoint?.let { rp ->
                val riderMarker = Marker(map).apply {
                    position = GeoPoint(rp.lat, rp.lng)
                    title = "Posisi GPS Anda"
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                }
                map.overlays.add(riderMarker)
                map.controller.animateTo(GeoPoint(rp.lat, rp.lng))
            } ?: run {
                map.controller.animateTo(GeoPoint(origin.lat, origin.lng))
            }

            map.invalidate()
        }
    )
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/MainActivity.kt',
      language: 'kotlin',
      description: 'Aplikasi Android Compose lengkap: izin runtime, GPS presisi, pencarian, peta OSMDroid, tes Mi Fitness, riwayat Room, dan pengaturan getaran',
      content: `package id.wristnav.rw5active

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import id.wristnav.rw5active.ble.WatchBridgeManager
import id.wristnav.rw5active.data.db.TripDatabase
import id.wristnav.rw5active.haptics.VibrationEngine
import id.wristnav.rw5active.model.*
import id.wristnav.rw5active.routing.OsrmClient
import id.wristnav.rw5active.service.NavigationForegroundService
import id.wristnav.rw5active.ui.screens.OsmNavigationMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            var isDark by remember { mutableStateOf(false) }
            MaterialTheme(colorScheme = if (isDark) darkColorScheme() else lightColorScheme()) {
                WristNavApp(onToggleTheme = { isDark = !isDark })
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WristNavApp(onToggleTheme: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val osrmClient = remember { OsrmClient() }
    val vibrationEngine = remember { VibrationEngine(context) }
    val tripDao = remember { TripDatabase.getInstance(context).tripDao() }

    var currentTab by remember { mutableIntStateOf(0) }
    var permissionMessage by remember { mutableStateOf<String?>(null) }

    val requiredPermissions = remember {
        buildList {
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            add(Manifest.permission.ACCESS_COARSE_LOCATION)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                add(Manifest.permission.BLUETOOTH_CONNECT)
                add(Manifest.permission.BLUETOOTH_SCAN)
            }
        }.toTypedArray()
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val denied = results.filterValues { !it }.keys
        permissionMessage = if (denied.isEmpty()) {
            "Semua izin aktif. Siap menggunakan GPS presisi & Mi Fitness."
        } else {
            "Sebagian izin ditolak. Aktifkan Lokasi Tepat, Notifikasi, dan Bluetooth di Pengaturan."
        }
    }

    LaunchedEffect(Unit) {
        val missing = requiredPermissions.any {
            ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing) {
            permissionLauncher.launch(requiredPermissions)
        }
    }

    val origin by ActiveRouteStore.origin.collectAsState()
    val destination by ActiveRouteStore.destination.collectAsState()
    val activeRoute by ActiveRouteStore.activeRoute.collectAsState()
    val navState by NavigationForegroundService.snapshot.collectAsState()
    val rules by ActiveRouteStore.rules.collectAsState()
    val preventSpam by ActiveRouteStore.preventStraightSpam.collectAsState()
    val gpsIntervalSec by ActiveRouteStore.gpsIntervalSeconds.collectAsState()
    val trips by tripDao.observeAllTrips().collectAsState(initial = emptyList())

    var selectedMode by remember { mutableStateOf(TransportMode.MOTORCYCLE) }
    var availableRoutes by remember { mutableStateOf<List<ComputedRoute>>(emptyList()) }
    var destQuery by remember { mutableStateOf(destination.name) }
    var searchResults by remember { mutableStateOf<List<PlaceItem>>(emptyList()) }
    var infoBanner by remember { mutableStateOf<String?>(null) }
    var locating by remember { mutableStateOf(false) }

    LaunchedEffect(origin.point, destination.point, selectedMode) {
        val res = osrmClient.fetchRoutes(origin.point, destination.point, selectedMode)
        res.onSuccess { list ->
            availableRoutes = list
            ActiveRouteStore.setActiveRoute(list.firstOrNull())
        }.onFailure { err ->
            infoBanner = "Gagal menghitung rute OSRM: \${err.message}"
        }
    }

    @SuppressLint("MissingPermission")
    fun lockPreciseGpsOrigin() {
        val hasFine = ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasFine) {
            permissionLauncher.launch(requiredPermissions)
            return
        }
        locating = true
        val fused = LocationServices.getFusedLocationProviderClient(context)
        val cts = CancellationTokenSource()
        fused.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cts.token)
            .addOnSuccessListener { loc ->
                if (loc != null) {
                    scope.launch {
                        val place = osrmClient.reverseGeocode(loc.latitude, loc.longitude)
                        ActiveRouteStore.setOrigin(place)
                        infoBanner = "Lokasi terkunci ±\${loc.accuracy.toInt()} m (\${place.name})"
                        locating = false
                    }
                } else {
                    infoBanner = "Gagal membaca GPS. Pastikan GPS HP aktif di luar ruangan."
                    locating = false
                }
            }
            .addOnFailureListener {
                infoBanner = "Error GPS: \${it.message}"
                locating = false
            }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Wrist Navigation", fontWeight = FontWeight.Bold) },
                actions = {
                    TextButton(onClick = onToggleTheme) { Text("Tema") }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = currentTab == 0,
                    onClick = { currentTab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = "Beranda") },
                    label = { Text("Beranda") }
                )
                NavigationBarItem(
                    selected = currentTab == 1,
                    onClick = { currentTab = 1 },
                    icon = { Icon(Icons.Default.Bluetooth, contentDescription = "Koneksi") },
                    label = { Text("Koneksi") }
                )
                NavigationBarItem(
                    selected = currentTab == 2,
                    onClick = { currentTab = 2 },
                    icon = { Icon(Icons.Default.History, contentDescription = "Riwayat") },
                    label = { Text("Riwayat") }
                )
                NavigationBarItem(
                    selected = currentTab == 3,
                    onClick = { currentTab = 3 },
                    icon = { Icon(Icons.Default.Settings, contentDescription = "Pengaturan") },
                    label = { Text("Pengaturan") }
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
        ) {
            permissionMessage?.let { msg ->
                Surface(tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                    Text(msg, modifier = Modifier.padding(12.dp), fontSize = 12.sp)
                }
            }

            when (currentTab) {
                0 -> {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // Lokasi Awal Presisi + Cari Tujuan / Link Google Maps
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = { lockPreciseGpsOrigin() },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.MyLocation, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text(if (locating) "Mengunci..." else "GPS Presisi", maxLines = 1)
                            }
                            OutlinedTextField(
                                value = destQuery,
                                onValueChange = { destQuery = it },
                                label = { Text("Tujuan / link Maps") },
                                singleLine = true,
                                modifier = Modifier.weight(1.7f),
                                trailingIcon = {
                                    IconButton(onClick = {
                                        scope.launch {
                                            osrmClient.searchPlaces(destQuery).onSuccess {
                                                searchResults = it
                                                if (it.size == 1) {
                                                    ActiveRouteStore.setDestination(it.first())
                                                    destQuery = it.first().name
                                                    searchResults = emptyList()
                                                }
                                            }
                                        }
                                    }) {
                                        Icon(Icons.Default.Search, contentDescription = "Cari")
                                    }
                                }
                            )
                        }

                        if (searchResults.isNotEmpty()) {
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column {
                                    searchResults.take(4).forEach { item ->
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable {
                                                    ActiveRouteStore.setDestination(item)
                                                    destQuery = item.name
                                                    searchResults = emptyList()
                                                }
                                                .padding(12.dp)
                                        ) {
                                            Text(item.name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                            Text(item.displayName, fontSize = 11.sp, maxLines = 1)
                                        }
                                        HorizontalDivider()
                                    }
                                }
                            }
                        }

                        // Pilihan mode kendaraan
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            TransportMode.entries.forEach { mode ->
                                FilterChip(
                                    selected = selectedMode == mode,
                                    onClick = { selectedMode = mode },
                                    label = { Text(mode.label, fontSize = 12.sp) }
                                )
                            }
                        }

                        // Pilihan alternatif rute
                        if (availableRoutes.size > 1) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                availableRoutes.forEach { route ->
                                    AssistChip(
                                        onClick = { ActiveRouteStore.setActiveRoute(route) },
                                        label = { Text("\${route.label} • \${GeoMath.formatDistance(route.totalDistanceMeters)}", fontSize = 11.sp) }
                                    )
                                }
                            }
                        }

                        infoBanner?.let {
                            Text(it, fontSize = 12.sp, color = MaterialTheme.colorScheme.primary)
                        }

                        // Peta OpenStreetMap interaktif
                        Card(modifier = Modifier.fillMaxWidth().weight(1f)) {
                            OsmNavigationMap(
                                origin = origin.point,
                                destination = destination.point,
                                route = activeRoute,
                                riderPoint = navState.currentPoint,
                                modifier = Modifier.fillMaxSize(),
                                onTapMap = { tapped ->
                                    scope.launch {
                                        val place = osrmClient.reverseGeocode(tapped.lat, tapped.lng)
                                        ActiveRouteStore.setDestination(place)
                                        destQuery = place.name
                                    }
                                }
                            )
                        }

                        // Kartu Status Live Navigasi (cerminan Redmi Watch 5 Active)
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    "\${navState.maneuver.glyph} \${GeoMath.formatDistance(navState.nextTurnDistanceMeters.toDouble())} • \${navState.maneuver.label}",
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text("\${navState.nextStreet}  •  \${navState.speedKmh} km/j  •  ETA \${navState.etaClock}", fontSize = 13.sp)
                                Text(
                                    "Status: \${navState.statusText}  •  GPS ±\${navState.gpsAccuracyMeters ?: "-"} m  •  Paket: \${navState.packetsSent}",
                                    fontSize = 11.sp
                                )
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = {
                                    val i = Intent(context, NavigationForegroundService::class.java).apply {
                                        action = NavigationForegroundService.ACTION_START
                                    }
                                    context.startForegroundService(i)
                                },
                                enabled = activeRoute != null && !navState.isNavigating,
                                modifier = Modifier.weight(1f).height(52.dp)
                            ) { Text("Mulai Navigasi") }

                            OutlinedButton(
                                onClick = {
                                    val i = Intent(context, NavigationForegroundService::class.java).apply {
                                        action = NavigationForegroundService.ACTION_STOP
                                    }
                                    context.startService(i)
                                },
                                modifier = Modifier.weight(1f).height(52.dp)
                            ) { Text("Hentikan") }
                        }
                    }
                }

                1 -> {
                    val bondedWatch = remember { WatchBridgeManager(context).findBondedRedmiWatch() }
                    Column(
                        modifier = Modifier.fillMaxSize().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Redmi Watch 5 Active (Mi Fitness Bridge)", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                Text(
                                    if (bondedWatch != null) "Bluetooth terdeteksi: \${bondedWatch.name ?: "Redmi Watch"}"
                                    else "Belum terdeteksi di Bluetooth bonded. Pastikan sudah pairing di Mi Fitness."
                                )
                                Text("Baterai: \${navState.watchBatteryPercent?.let { "\$it%" } ?: "Tidak diekspos firmware"}")
                            }
                        }

                        Button(
                            onClick = {
                                val i = Intent(context, NavigationForegroundService::class.java).apply {
                                    action = NavigationForegroundService.ACTION_TEST_WATCH
                                }
                                context.startService(i)
                            },
                            modifier = Modifier.fillMaxWidth().height(52.dp)
                        ) {
                            Text("Kirim Tes Notifikasi & Getaran ke Jam")
                        }

                        OutlinedButton(
                            onClick = {
                                val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                                    data = Uri.fromParts("package", context.packageName, null)
                                }
                                context.startActivity(intent)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Buka Pengaturan Baterai / Izin Aplikasi")
                        }

                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("Checklist Sebelum Uji di Jalan", fontWeight = FontWeight.Bold)
                                Text("1. Mi Fitness → Notifikasi Aplikasi → centang Wrist Navigation.")
                                Text("2. Penghemat baterai → Tidak ada pembatasan.")
                                Text("3. Aktifkan Mulai Otomatis (Xiaomi/POCO/Redmi).")
                                Text("4. Tekan tombol tes di atas untuk memastikan jam bergetar.")
                            }
                        }
                    }
                }

                2 -> {
                    if (trips.isEmpty()) {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Text("Belum ada riwayat perjalanan tersimpan.")
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize().padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            items(trips, key = { it.id }) { trip ->
                                val dateText = SimpleDateFormat("dd MMM yyyy • HH:mm", Locale("id", "ID"))
                                    .format(Date(trip.timestampMillis))
                                Card(modifier = Modifier.fillMaxWidth()) {
                                    Row(
                                        modifier = Modifier.padding(14.dp).fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text("\${trip.originName} → \${trip.destinationName}", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                            Text("\$dateText • \${trip.modeName}", fontSize = 12.sp)
                                            Text("\${GeoMath.formatDistance(trip.distanceMeters)} • \${trip.avgSpeedKmh} km/j • Reroute \${trip.rerouteCount}×", fontSize = 12.sp)
                                        }
                                        IconButton(onClick = {
                                            scope.launch(Dispatchers.IO) { tripDao.deleteTrip(trip.id) }
                                        }) {
                                            Icon(Icons.Default.Delete, contentDescription = "Hapus")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                3 -> {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text("Pengaturan Getaran & Hemat Baterai", fontWeight = FontWeight.Bold, fontSize = 18.sp)

                        rules.forEachIndexed { idx, rule ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier.padding(14.dp).fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Checkbox(
                                            checked = rule.enabled,
                                            onCheckedChange = { checked ->
                                                ActiveRouteStore.setRules(
                                                    rules.toMutableList().also { list ->
                                                        list[idx] = rule.copy(enabled = checked)
                                                    }
                                                )
                                            }
                                        )
                                        Column {
                                            Text(rule.label, fontWeight = FontWeight.SemiBold)
                                            Text("\${rule.distanceMeters} m • \${rule.pulses}× getaran", fontSize = 12.sp)
                                        }
                                    }
                                    TextButton(onClick = { vibrationEngine.vibratePhone(rule.pulses) }) {
                                        Text("Uji")
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Hindari getaran berlebih saat jalan lurus")
                            Switch(
                                checked = preventSpam,
                                onCheckedChange = { ActiveRouteStore.setPreventStraightSpam(it) }
                            )
                        }

                        Text("Interval GPS (detik)", fontWeight = FontWeight.SemiBold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(1, 2, 5).forEach { sec ->
                                FilterChip(
                                    selected = gpsIntervalSec == sec,
                                    onClick = { ActiveRouteStore.setGpsIntervalSeconds(sec) },
                                    label = { Text("\$sec dtk") }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
`,
    },
    {
      path: 'docs/PROTOKOL_REDMI_WATCH_5_ACTIVE.md',
      language: 'markdown',
      description: 'Dokumentasi jujur kompatibilitas firmware HyperOS & protokol BLE Xiaomi',
      content: `# Dokumentasi Riset Teknis: Xiaomi Redmi Watch 5 Active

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
   - HP menjalankan \`NavigationForegroundService\` + Fused Location Provider + OSRM routing.
   - Setiap perubahan manuver & ambang batas getaran (${t500}m, ${t200}m, ${t50}m), aplikasi mengirim notifikasi high-priority berisi panah Unicode, jarak besar, nama jalan, kecepatan, dan ETA.
   - Mi Fitness meneruskan notifikasi tersebut secara otomatis lewat jalur BLE terenkripsi ke Redmi Watch 5 Active.
2. **Mode Eksperimental Gadgetbridge (Xiaomi Protobuf)**
   - Gadgetbridge mendukung Redmi Watch 5 Active secara *experimental* lewat driver **Xiaomi Protobuf**.
   - Kekurangan: Membutuhkan ekstraksi *auth key* setelah pairing awal di Mi Fitness dan menggantikan Mi Fitness sebagai host aktif.
`,
    },
    {
      path: 'docs/PANDUAN_BUILD_APK.md',
      language: 'markdown',
      description: 'Panduan langkah demi langkah compile APK di Android Studio & uji di Redmi Watch 5 Active',
      content: `# Panduan Build APK & Pengujian Fisik (Redmi Watch 5 Active)

> Catatan transparan: Source code di ZIP ini sudah lengkap untuk di-*build* di Android Studio, tetapi belum dikompilasi menjadi \`.apk\` biner maupun diuji fisik di perangkat.

## Langkah Build APK
1. Ekstrak \`WristNavigation-RedmiWatch5Active.zip\`.
2. Buka **Android Studio** (disarankan Ladybug / Meerkat dengan JDK 17).
3. Pilih **Open** → arahkan ke folder hasil ekstrak.
4. Tunggu *Gradle Sync* selesai (Android Studio akan menyiapkan Gradle Wrapper dan mengunduh dependencies otomatis).
5. Pastikan menu **Build → Build Bundle(s) / APK(s) → Build APK(s)** berjalan sukses.
6. Pasang \`app/build/outputs/apk/debug/app-debug.apk\` ke HP Android 8.0+.

## Langkah Uji Pertama di Redmi Watch 5 Active
1. Pastikan jam sudah terhubung normal di **Mi Fitness**.
2. Buka **Wrist Navigation** → setujui izin **Lokasi Tepat**, **Notifikasi**, dan **Bluetooth**.
3. Buka **Mi Fitness** → Perangkat → Notifikasi Aplikasi → aktifkan **Wrist Navigation**.
4. Di tab **Koneksi** Wrist Navigation, tekan **Kirim Tes Notifikasi & Getaran ke Jam**.
   - Verifikasi apakah pesan \`⬅️ 150 m • Belok kiri\` muncul & menggetarkan jam.
5. Di tab **Beranda**, tekan **GPS Presisi**, masukkan tujuan atau tempel link Google Maps, pilih mode kendaraan, lalu tekan **Mulai Navigasi**.

## Checklist Pengujian Fisik (Tandai Setelah Diuji)
- [ ] Notifikasi tes muncul di Redmi Watch 5 Active (< 2 detik)
- [ ] Panah Unicode tampil terbaca di layar 320 × 385
- [ ] Getaran 500m / 200m / 50m terasa saat layar HP mati
- [ ] Auto-reroute aktif saat menyimpang > 45 meter
- [ ] Konsumsi baterai selama 1 jam perjalanan motor
`,
    },
  ];
}

export async function downloadAndroidProjectZip(settings: WatchSettings): Promise<void> {
  const zip = new JSZip();
  const files = generateAndroidProjectFiles(settings);
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'WristNavigation-RedmiWatch5Active.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
