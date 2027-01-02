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
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />

    <!-- Bluetooth LE (Android 12+ & legacy Android 8-11) -->
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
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

        <service
            android:name=".service.GoogleMapsNotificationListener"
            android:enabled="true"
            android:exported="true"
            android:label="Wrist Navigation — Google Maps Relay"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_background.xml',
      language: 'xml',
      description: 'Latar gradasi biru navigasi untuk logo adaptif Wrist Navigation',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:endX="100"
                android:endY="100"
                android:startX="8"
                android:startY="8"
                android:type="linear">
                <item android:color="#FF1E3A8A" android:offset="0" />
                <item android:color="#FF2563EB" android:offset="0.52" />
                <item android:color="#FF0EA5E9" android:offset="1" />
            </gradient>
        </aapt:attr>
    </path>
    <path
        android:fillColor="#1AFFFFFF"
        android:pathData="M54,18a36,36 0,1 1,0 72a36,36 0,1 1,0 -72z" />
    <path
        android:fillColor="#14FFFFFF"
        android:pathData="M54,30a24,24 0,1 1,0 48a24,24 0,1 1,0 -48z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
      language: 'xml',
      description: 'Ikon vektor smartwatch persegi dengan panah navigasi biru-putih & titik GPS hijau',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- Top & bottom subtle watch straps -->
    <path
        android:fillColor="#33FFFFFF"
        android:pathData="M43,23h22c2,0 3,1 3,3v5H40v-5c0,-2 1,-3 3,-3zM40,77h28v5c0,2 -1,3 -3,3H43c-2,0 -3,-1 -3,-3v-5z" />
    <!-- Side digital crown -->
    <path
        android:fillColor="#FFE2E8F0"
        android:pathData="M75.5,47h2.5c1.1,0 2,0.9 2,2v8c0,1.1 -0.9,2 -2,2h-2.5V47z" />
    <!-- Watch metallic outer bezel -->
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M43,28h22c6.1,0 11,4.9 11,11v30c0,6.1 -4.9,11 -11,11H43c-6.1,0 -11,-4.9 -11,-11V39c0,-6.1 4.9,-11 11,-11z" />
    <!-- Deep midnight watch screen -->
    <path
        android:fillColor="#FF0F172A"
        android:pathData="M43.5,31.5h21c4.4,0 8,3.6 8,8v29c0,4.4 -3.6,8 -8,8h-21c-4.4,0 -8,-3.6 -8,-8v-29c0,-4.4 3.6,-8 8,-8z" />
    <!-- Subtle blue route glow on watch screen -->
    <path
        android:fillColor="#333B82F6"
        android:pathData="M54,39a15,15 0,1 1,0 30a15,15 0,1 1,0 -30z" />
    <!-- Crisp blue-white navigation arrow -->
    <path
        android:fillColor="#FF38BDF8"
        android:pathData="M54,39L64.5,64.5L54,58.8L43.5,64.5Z" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M54,39L64.5,64.5L54,58.8Z" />
    <!-- Emerald live GPS status dot -->
    <path
        android:fillColor="#FF34D399"
        android:pathData="M65.5,39a3,3 0,1 1,0 6a3,3 0,1 1,0 -6z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_monochrome.xml',
      language: 'xml',
      description: 'Varian monokrom untuk ikon bertema Android 13+',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#00000000"
        android:pathData="M43,29h22c5.5,0 10,4.5 10,10v30c0,5.5 -4.5,10 -10,10H43c-5.5,0 -10,-4.5 -10,-10V39c0,-5.5 4.5,-10 10,-10z"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="5" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M54,40L64,65L54,59.5L44,65Z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_stat_wristnav.xml',
      language: 'xml',
      description: 'Ikon notifikasi status bar putih polos untuk Android & Redmi Watch 5 Active',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M12,2L4,21L12,17L20,21Z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      language: 'xml',
      description: 'Adaptive launcher icon (Android 8.0+)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      language: 'xml',
      description: 'Adaptive round launcher icon (Android 8.0+)',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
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
    DEPART("", "Mulai"),
    STRAIGHT("", "Lurus"),
    SLIGHT_LEFT("⬅️", "Agak kiri"),
    LEFT("⬅️", "Belok kiri"),
    SHARP_LEFT("⬅️", "Belok tajam kiri"),
    SLIGHT_RIGHT("➡️", "Agak kanan"),
    RIGHT("➡️", "Belok kanan"),
    SHARP_RIGHT("➡️", "Belok tajam kanan"),
    UTURN("", "Putar balik"),
    ROUNDABOUT("", "Bundaran"),
    ARRIVE("", "Tiba di tujuan")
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

    fun formatDuration(seconds: Double): String {
        val mins = (seconds / 60.0).roundToInt().coerceAtLeast(1)
        if (mins >= 60) {
            val h = mins / 60
            val m = mins % 60
            return if (m == 0) "\$h jam" else "\$h jam \$m mnt"
        }
        return "\$mins mnt"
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
                    val distKm = totalDist / 1000.0
                    val adjustedDur = when (mode) {
                        TransportMode.MOTORCYCLE -> {
                            val osrmDur = rawDur * 1.32
                            val maxAvgKmh = when {
                                distKm < 15.0 -> 32.0
                                distKm <= 60.0 -> 42.0
                                else -> 48.0
                            }
                            val minDurFromSpeed = totalDist / (maxAvgKmh / 3.6)
                            maxOf(osrmDur, minDurFromSpeed).coerceAtLeast(60.0)
                        }
                        TransportMode.CAR -> {
                            val osrmDur = rawDur * 1.25
                            val maxAvgKmh = when {
                                distKm < 15.0 -> 35.0
                                distKm <= 60.0 -> 55.0
                                else -> 70.0
                            }
                            val minDurFromSpeed = totalDist / (maxAvgKmh / 3.6)
                            maxOf(osrmDur, minDurFromSpeed).coerceAtLeast(60.0)
                        }
                        TransportMode.BICYCLE -> (totalDist / (14.5 / 3.6)).coerceAtLeast(60.0)
                        TransportMode.FOOT -> (totalDist / (4.5 / 3.6)).coerceAtLeast(60.0)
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
        val prefix = if (snapshot.maneuver.glyph.isNotBlank()) "\${snapshot.maneuver.glyph} " else ""
        val title = "\$prefix\$distLabel • \${snapshot.maneuver.label}"
        val body = "\${snapshot.nextStreet} | \${snapshot.speedKmh} km/j | ETA \${snapshot.etaClock}"
        val signature = "\$title|\${snapshot.nextStreet}|\${snapshot.etaClock}"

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
            .setContentText("\${s.maneuver.label} • \${GeoMath.formatDistance(s.nextTurnDistanceMeters.toDouble())} • \${s.speedKmh} km/j")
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
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/service/GoogleMapsNotificationListener.kt',
      language: 'kotlin',
      description: 'NotificationListenerService gratis tanpa API key untuk meneruskan instruksi navigasi Google Maps (Bahasa Indonesia & Inggris) langsung ke Redmi Watch 5 Active melalui Mi Fitness / Gadgetbridge',
      content: `package id.wristnav.rw5active.service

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
        _lastRawPreview.value = "[\$stamp] \$preview"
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
                    data = Uri.parse("package:\${context.packageName}")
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
                data = Uri.parse("package:\${context.packageName}")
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
            """(\\d+(?:[.,]\\d+)?)\\s*(km|m|ft|mi)\\b""",
            RegexOption.IGNORE_CASE
        )

        private val ETA_SEGMENT_REGEX = Regex(
            """^(?:tiba|eta|arrives?|estimasi(?:\\s+tiba)?)\\s+(?:pukul\\s+|at\\s+)?\\d{1,2}[:.]\\d{2}\\b""",
            RegexOption.IGNORE_CASE
        )

        private val DURATION_SEGMENT_REGEX = Regex(
            """^\\d+\\s*(?:mnt|min|menit|jam|hr|h)(?:\\s+\\d+\\s*(?:mnt|min|menit))?$""",
            RegexOption.IGNORE_CASE
        )

        private val CLOCK_ONLY_REGEX = Regex("""^\\d{1,2}[:.]\\d{2}$""")

        private val ARRIVAL_PHRASE_REGEX = Regex(
            """\\b(?:anda\\s+telah\\s+tiba(?:\\s+di\\s+tujuan)?|tiba\\s+di\\s+tujuan|you\\s+have\\s+arrived(?:\\s+at\\s+(?:your\\s+)?destination)?|arrived\\s+at\\s+(?:your\\s+)?destination)\\b""",
            RegexOption.IGNORE_CASE
        )

        private val PLACEHOLDER_LINE_REGEX = Regex(
            """^(?:memulai\\s+navigasi|starting\\s+navigation|navigasi\\s+dimulai|navigation\\s+started|navigasi|navigation|menghitung\\s+rute|calculating\\s+route|menghitung\\s+ulang(?:\\s+rute)?|rerouting|mencari\\s+(?:sinyal\\s+)?gps|searching\\s+for\\s+gps|menghubungkan\\s+ke\\s+gps|memuat\\s+rute|loading\\s+route|google\\s+maps|maps)(?:[.…\\s!]*)$""",
            RegexOption.IGNORE_CASE
        )

        private val MANEUVER_PREFIX_REGEX = Regex(
            """^(?:(?:dalam\\s+)?\\d+(?:[.,]\\d+)?\\s*(?:km|m|ft|mi)\\b[,\\s•·-]*)?(?:putar\\s+balik|u-?turn|belok\\s+(?:tajam\\s+|agak\\s+)?(?:kiri|kanan)|turn\\s+(?:sharp\\s+|slight\\s+)?(?:left|right)|tajam\\s+(?:kiri|kanan)|agak\\s+(?:kiri|kanan)|slight\\s+(?:left|right)|keep\\s+(?:left|right)|tetap\\s+di\\s+(?:kiri|kanan)|keluar|exit|bundaran|roundabout)(?:\\s+(?:dalam|in)\\s+\\d+(?:[.,]\\d+)?\\s*(?:km|m|ft|mi)\\b)?\\s*(?:(?:ke|menuju|di|onto|toward|towards|on|via)\\s+)?""",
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
                val msg = "Google Maps tidak ditemukan di bilah notif (\${allNotifs.size} aktif: \${pkgs.ifBlank { "kosong" }}). Cek Izin Notif Maps!"
                GoogleMapsRelayStore.setDiagnostic(msg)
                msg
            } else {
                var forwarded = 0
                mapsNotifs.forEach { sbn ->
                    if (handleGoogleMapsSbn(sbn, force = true)) forwarded++
                }
                if (forwarded > 0) {
                    "Berhasil membaca & meneruskan \$forwarded notifikasi Google Maps!"
                } else {
                    "Ditemukan \${mapsNotifs.size} notif Google Maps — cek catatan diagnostik di kartu."
                }
            }
        } catch (e: Exception) {
            val msg = "Gagal memindai notif: \${e.message ?: "error"}"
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
            .replace('\\u00A0', ' ')
            .replace('\\u2009', ' ')
            .replace('\\u202F', ' ')
            .replace("\\\\s+".toRegex(), " ")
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
                "Teks kosong (ongoing=\$isOngoing, cat=\${notification.category ?: "-"})",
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
            val sanitized = line.replace(ARRIVAL_PHRASE_REGEX, " ").replace("\\\\s+".toRegex(), " ").trim()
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

        val arrowPrefix = if (arrowGlyph.isNotBlank()) "\$arrowGlyph " else ""
        val watchTitle = when {
            distText != null -> "\$arrowPrefix\$distText • \$maneuverLabel"
            primaryInstruction.isNotBlank() -> "\$arrowPrefix\${primaryInstruction.take(44)}"
            else -> "\$arrowPrefix\$maneuverLabel"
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

        val sig = "\$maneuverKey|\${distText.orEmpty()}|\$watchTitle|\$watchBody"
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
            .replace(Regex("""^(?:dalam\\s+)?\\d+(?:[.,]\\d+)?\\s*(?:km|m|ft|mi)\\b[,\\s•·-]*""", RegexOption.IGNORE_CASE), "")
            .replace("\\\\s+".toRegex(), " ")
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
        val pretty = "\$numStr \$unit"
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
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/ui/theme/Theme.kt',
      language: 'kotlin',
      description: 'Sistem desain modern Wrist Navigation (palet Terang/Gelap yang nyaman di mata)',
      content: `package id.wristnav.rw5active.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object WristColors {
    val NavBlue = Color(0xFF2563EB)
    val NavBlueSoft = Color(0xFFEFF6FF)
    val NavBlueDarkTint = Color(0xFF1E3A8A)
    val Emerald = Color(0xFF10B981)
    val Amber = Color(0xFFF59E0B)
    val Rose = Color(0xFFEF4444)
    val Pink = Color(0xFFEC4899)
    val Indigo = Color(0xFF6366F1)
}

private val LightColors = lightColorScheme(
    primary = WristColors.NavBlue,
    onPrimary = Color.White,
    primaryContainer = WristColors.NavBlueSoft,
    onPrimaryContainer = Color(0xFF1D4ED8),
    background = Color(0xFFF4F6F9),
    onBackground = Color(0xFF0F172A),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF0F172A),
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = Color(0xFF64748B),
    outline = Color(0xFFE2E8F0)
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF3B82F6),
    onPrimary = Color.White,
    primaryContainer = Color(0xFF1E293B),
    onPrimaryContainer = Color(0xFF93C5FD),
    background = Color(0xFF0B0F17),
    onBackground = Color(0xFFF8FAFC),
    surface = Color(0xFF131A26),
    onSurface = Color(0xFFF8FAFC),
    surfaceVariant = Color(0xFF1E293B),
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = Color(0xFF263244)
)

@Composable
fun WristNavigationTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content
    )
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/ui/screens/MapComposable.kt',
      language: 'kotlin',
      description: 'Peta modern gaya Google Maps (CartoDB Voyager Terang, Dark Matter Malam, Esri Satelit + label jalan) dengan pin vektor & garis rute glow biru',
      content: `package id.wristnav.rw5active.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.drawable.BitmapDrawable
import android.view.HapticFeedbackConstants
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
import org.osmdroid.tileprovider.MapTileProviderBasic
import org.osmdroid.tileprovider.tilesource.OnlineTileSourceBase
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.util.MapTileIndex
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import org.osmdroid.views.overlay.TilesOverlay
import kotlin.math.roundToInt

// Peta jalan gratis tanpa API key dengan cakupan gang/desa Indonesia lengkap hingga zoom 19
private val OsmStreetSource: OnlineTileSourceBase = object : OnlineTileSourceBase(
    "OpenStreetMapStandard",
    0,
    19,
    256,
    ".png",
    arrayOf("https://tile.openstreetmap.org/")
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "\$baseUrl\$z/\$x/\$y.png"
    }
}

// Filter malam slate-navy lembut (putih -> #161B26, teks hitam -> putih lembut) agar nyaman berkendara malam
private val DarkMapColorFilter = ColorMatrixColorFilter(
    floatArrayOf(
        -0.82f, 0f, 0f, 0f, 231f,
        0f, -0.80f, 0f, 0f, 231f,
        0f, 0f, -0.74f, 0f, 227f,
        0f, 0f, 0f, 1f, 0f
    )
)

private val EsriSatelliteSource: OnlineTileSourceBase = object : OnlineTileSourceBase(
    "EsriWorldImagery",
    0,
    19,
    256,
    "",
    arrayOf("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/")
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "\$baseUrl\$z/\$y/\$x"
    }
}

// Layer garis & nama jalan transparan di atas citra satelit (Esri Transportation)
private val EsriRoadLabelsSource: OnlineTileSourceBase = object : OnlineTileSourceBase(
    "EsriRoadLabels",
    0,
    19,
    256,
    "",
    arrayOf("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/")
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "\$baseUrl\$z/\$y/\$x"
    }
}

private fun createDotMarker(context: Context, fillColor: Int, haloColor: Int): BitmapDrawable {
    val size = (36 * context.resources.displayMetrics.density).toInt().coerceAtLeast(68)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val cx = size / 2f
    val cy = size / 2f

    val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = haloColor }
    val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fillColor }

    canvas.drawCircle(cx, cy, size * 0.45f, haloPaint)
    canvas.drawCircle(cx, cy, size * 0.28f, borderPaint)
    canvas.drawCircle(cx, cy, size * 0.19f, fillPaint)
    return BitmapDrawable(context.resources, bmp)
}

private fun createNavigationArrow(context: Context, headingDeg: Float): BitmapDrawable {
    val size = (46 * context.resources.displayMetrics.density).toInt().coerceAtLeast(92)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val cx = size / 2f
    val cy = size / 2f

    val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(72, 37, 99, 235) }
    val discPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#BFDBFE")
        style = Paint.Style.STROKE
        strokeWidth = size * 0.055f
    }

    canvas.drawCircle(cx, cy, size * 0.45f, shadowPaint)
    canvas.drawCircle(cx, cy, size * 0.36f, discPaint)
    canvas.drawCircle(cx, cy, size * 0.36f, ringPaint)

    canvas.save()
    canvas.rotate(headingDeg, cx, cy)
    val arrowPath = Path().apply {
        moveTo(cx, cy - size * 0.22f)
        lineTo(cx - size * 0.17f, cy + size * 0.18f)
        lineTo(cx, cy + size * 0.08f)
        lineTo(cx + size * 0.17f, cy + size * 0.18f)
        close()
    }
    val arrowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#2563EB") }
    canvas.drawPath(arrowPath, arrowPaint)
    canvas.restore()

    return BitmapDrawable(context.resources, bmp)
}

@Composable
fun OsmNavigationMap(
    origin: LatLngPoint,
    destination: LatLngPoint,
    route: ComputedRoute?,
    riderPoint: LatLngPoint?,
    headingDeg: Float,
    isNavigating: Boolean,
    useSatellite: Boolean,
    isDark: Boolean = false,
    recenterTrigger: Int,
    modifier: Modifier = Modifier,
    onTapMap: (LatLngPoint) -> Unit,
    onLongPressMap: (LatLngPoint) -> Unit = {}
) {
    val context = LocalContext.current
    val mapView = remember {
        Configuration.getInstance().userAgentValue = "WristNavigation-RW5Active/1.2 (https://github.com/risaldirisf-dev/wristnav)"
        MapView(context).apply {
            setTileSource(OsmStreetSource)
            overlayManager.tilesOverlay.setColorFilter(if (isDark) DarkMapColorFilter else null)
            setBackgroundColor(if (isDark) Color.parseColor("#161B26") else Color.parseColor("#EEF2F6"))
            setMultiTouchControls(true)
            isTilesScaledToDpi = true
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            controller.setZoom(15.5)
            controller.setCenter(GeoPoint(origin.lat, origin.lng))
        }
    }

    val satelliteLabelsOverlay = remember {
        val provider = MapTileProviderBasic(context.applicationContext, EsriRoadLabelsSource)
        TilesOverlay(provider, context.applicationContext).apply {
            loadingBackgroundColor = Color.TRANSPARENT
            loadingLineColor = Color.TRANSPARENT
        }
    }

    val originDrawable = remember {
        createDotMarker(
            context,
            Color.parseColor("#10B981"),
            Color.argb(72, 16, 185, 129)
        )
    }
    val destDrawable = remember {
        createDotMarker(
            context,
            Color.parseColor("#EF4444"),
            Color.argb(72, 239, 68, 68)
        )
    }
    val headingBucket = (((headingDeg / 5f).roundToInt() * 5) % 360 + 360) % 360
    val arrowDrawable = remember(headingBucket) {
        createNavigationArrow(context, headingBucket.toFloat())
    }
    val lastRouteKey = remember { arrayOf("") }
    val lastRecenter = remember { intArrayOf(0) }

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
            val desiredSource = if (useSatellite) EsriSatelliteSource else OsmStreetSource
            if (map.tileProvider.tileSource.name() != desiredSource.name()) {
                map.setTileSource(desiredSource)
            }
            map.overlayManager.tilesOverlay.setColorFilter(
                if (!useSatellite && isDark) DarkMapColorFilter else null
            )
            map.setBackgroundColor(
                when {
                    useSatellite -> Color.parseColor("#0F172A")
                    isDark -> Color.parseColor("#161B26")
                    else -> Color.parseColor("#EEF2F6")
                }
            )

            map.overlays.clear()

            if (useSatellite) {
                map.overlays.add(satelliteLabelsOverlay)
            }

            map.overlays.add(MapEventsOverlay(object : MapEventsReceiver {
                override fun singleTapConfirmedHelper(p: GeoPoint): Boolean {
                    onTapMap(LatLngPoint(p.latitude, p.longitude))
                    return true
                }

                override fun longPressHelper(p: GeoPoint): Boolean {
                    map.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                    onLongPressMap(LatLngPoint(p.latitude, p.longitude))
                    return true
                }
            }))

            // Garis rute ala Google Maps: glow lembut + casing biru tua + inti biru cerah
            route?.let { r ->
                if (r.geometry.size >= 2) {
                    val geoPoints = r.geometry.map { GeoPoint(it.lat, it.lng) }
                    val glowLine = Polyline().apply {
                        outlinePaint.color = Color.argb(if (useSatellite || isDark) 96 else 65, 56, 189, 248)
                        outlinePaint.strokeWidth = 28f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                        setPoints(geoPoints)
                    }
                    val casingLine = Polyline().apply {
                        outlinePaint.color = Color.parseColor(if (isDark || useSatellite) "#FFFFFF" else "#1E40AF")
                        outlinePaint.strokeWidth = 16f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                        setPoints(geoPoints)
                    }
                    val coreLine = Polyline().apply {
                        outlinePaint.color = Color.parseColor(if (isDark || useSatellite) "#2563EB" else "#3B82F6")
                        outlinePaint.strokeWidth = 11f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                        setPoints(geoPoints)
                    }
                    map.overlays.add(glowLine)
                    map.overlays.add(casingLine)
                    map.overlays.add(coreLine)

                    val key = "\${r.totalDistanceMeters}-\${r.geometry.first().lat}-\${r.geometry.last().lat}"
                    if (!isNavigating && key != lastRouteKey[0]) {
                        lastRouteKey[0] = key
                        val box = BoundingBox.fromGeoPoints(geoPoints)
                        map.post {
                            try {
                                map.zoomToBoundingBox(box, true, 160)
                            } catch (_: Exception) {
                                map.controller.animateTo(GeoPoint(origin.lat, origin.lng))
                            }
                        }
                    }
                }
            }

            map.overlays.add(Marker(map).apply {
                position = GeoPoint(origin.lat, origin.lng)
                icon = originDrawable
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                title = "Titik Awal"
            })

            map.overlays.add(Marker(map).apply {
                position = GeoPoint(destination.lat, destination.lng)
                icon = destDrawable
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                title = "Tujuan"
            })

            riderPoint?.let { rp ->
                map.overlays.add(Marker(map).apply {
                    position = GeoPoint(rp.lat, rp.lng)
                    icon = arrowDrawable
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                    title = "Posisi GPS Anda"
                })
                if (isNavigating) {
                    map.controller.animateTo(GeoPoint(rp.lat, rp.lng))
                }
            }

            if (recenterTrigger != lastRecenter[0]) {
                lastRecenter[0] = recenterTrigger
                val target = riderPoint ?: origin
                map.controller.setZoom(17.5)
                map.controller.animateTo(GeoPoint(target.lat, target.lng))
            }

            map.invalidate()
        }
    )
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/ui/screens/WatchPreviewCard.kt',
      language: 'kotlin',
      description: 'Pratinjau langsung layar Redmi Watch 5 Active (rasio 320x385) di dalam aplikasi Android',
      content: `package id.wristnav.rw5active.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.wristnav.rw5active.model.GeoMath
import id.wristnav.rw5active.model.ManeuverType
import id.wristnav.rw5active.model.NavigationSnapshot
import id.wristnav.rw5active.ui.theme.WristColors

@Composable
fun WatchPreviewCard(
    snapshot: NavigationSnapshot,
    showMapConcept: Boolean,
    onToggleMode: (Boolean) -> Unit
) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Segmented pill: Teks | Peta
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surfaceVariant)
                .padding(4.dp)
        ) {
            listOf(false to "Teks (RW5 Active)", true to "Peta (Konsep G Nav)").forEach { (isMap, label) ->
                val selected = showMapConcept == isMap
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(CircleShape)
                        .background(if (selected) MaterialTheme.colorScheme.surface else Color.Transparent)
                        .clickable { onToggleMode(isMap) }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        fontSize = 12.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        color = if (selected) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }

        // Metallic watch casing matching 320x385 ratio
        Box(
            modifier = Modifier
                .width(196.dp)
                .height(234.dp)
                .clip(RoundedCornerShape(36.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFF334155), Color(0xFF0F172A), Color.Black)))
                .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(36.dp))
                .padding(9.dp)
        ) {
            val distText = if (snapshot.nextTurnDistanceMeters > 0) {
                GeoMath.formatDistance(snapshot.nextTurnDistanceMeters.toDouble())
            } else {
                "150 m"
            }
            val streetText = if (snapshot.nextStreet != "-" && snapshot.nextStreet.isNotBlank()) {
                snapshot.nextStreet
            } else {
                "Jl. M.H. Thamrin"
            }
            val etaText = if (snapshot.etaClock != "--:--") snapshot.etaClock else "10:24"
            val speedText = if (snapshot.speedKmh > 0) snapshot.speedKmh else 47

            if (showMapConcept) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .clip(RoundedCornerShape(28.dp))
                        .background(Color(0xFFEFEFF1))
                ) {
                    // Stylized road & blue route line
                    Box(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .width(24.dp)
                            .fillMaxHeight()
                            .background(Color.White)
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 56.dp)
                            .fillMaxWidth()
                            .height(18.dp)
                            .background(Color.White)
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(bottom = 52.dp)
                            .width(7.dp)
                            .height(104.dp)
                            .clip(CircleShape)
                            .background(WristColors.NavBlue)
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(top = 61.dp)
                            .width(92.dp)
                            .height(7.dp)
                            .clip(CircleShape)
                            .background(WristColors.NavBlue)
                    )

                    // Top ETA bar
                    Surface(
                        color = Color(0xCC0F172A),
                        shape = CircleShape,
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 8.dp)
                    ) {
                        Text(
                            text = "7 menit · 2.4 km · \$etaText",
                            color = Color.White,
                            fontSize = 8.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }

                    // Speed stack
                    Column(
                        modifier = Modifier
                            .align(Alignment.CenterStart)
                            .padding(start = 7.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(CircleShape)
                                .background(Color.White)
                                .border(2.dp, WristColors.Rose, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("50", color = Color(0xFF0F172A), fontSize = 9.sp, fontWeight = FontWeight.ExtraBold)
                        }
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .clip(CircleShape)
                                .background(WristColors.NavBlue),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("\$speedText", color = Color.White, fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold)
                        }
                    }

                    // Center blue arrow
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(bottom = 58.dp)
                            .size(28.dp)
                            .clip(CircleShape)
                            .background(Color.White)
                            .border(1.5.dp, Color(0xFFDBEAFE), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Navigation,
                            contentDescription = null,
                            tint = WristColors.NavBlue,
                            modifier = Modifier.size(16.dp)
                        )
                    }

                    // Bottom dark maneuver strip
                    Column(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .background(Color(0xDC0F172A))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = maneuverVectorIcon(snapshot.maneuver),
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = distText,
                                color = Color(0xFFFCD34D),
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        Text(
                            text = streetText,
                            color = Color.White,
                            fontSize = 9.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            } else {
                // High-contrast Notification Mode (100% Compatible RW5 Active)
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .clip(RoundedCornerShape(28.dp))
                        .background(Color(0xFF070B14))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.SpaceBetween,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(etaText, color = Color(0xFFCBD5E1), fontSize = 9.5.sp, fontWeight = FontWeight.SemiBold)
                        Box(
                            modifier = Modifier
                                .clip(CircleShape)
                                .background(WristColors.NavBlue.copy(alpha = 0.25f))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text("\$speedText km/j", color = Color(0xFF93C5FD), fontSize = 9.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(
                            modifier = Modifier
                                .size(54.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(WristColors.NavBlue),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = maneuverVectorIcon(snapshot.maneuver),
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(34.dp)
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = distText,
                            color = Color(0xFFFCD34D),
                            fontSize = 26.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }

                    Text(
                        text = streetText,
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

fun maneuverVectorIcon(maneuver: ManeuverType) = when (maneuver) {
    ManeuverType.LEFT, ManeuverType.SHARP_LEFT -> Icons.Rounded.TurnLeft
    ManeuverType.SLIGHT_LEFT -> Icons.Rounded.TurnSlightLeft
    ManeuverType.RIGHT, ManeuverType.SHARP_RIGHT -> Icons.Rounded.TurnRight
    ManeuverType.SLIGHT_RIGHT -> Icons.Rounded.TurnSlightRight
    ManeuverType.UTURN -> Icons.Rounded.UTurnLeft
    ManeuverType.ROUNDABOUT -> Icons.Rounded.RoundaboutRight
    ManeuverType.ARRIVE -> Icons.Rounded.Flag
    else -> Icons.Rounded.Straight
}
`,
    },
    {
      path: 'app/src/main/java/id/wristnav/rw5active/MainActivity.kt',
      language: 'kotlin',
      description: 'UI Android Jetpack Compose baru: Map-First full screen, floating search card, pill bottom nav bar, animasi halus, tema gelap/terang, dan layar Sesuaikan Tampilan',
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
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.LifecycleOwner
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import id.wristnav.rw5active.ble.WatchBridgeManager
import id.wristnav.rw5active.data.db.TripDatabase
import id.wristnav.rw5active.haptics.VibrationEngine
import id.wristnav.rw5active.model.*
import id.wristnav.rw5active.routing.OsrmClient
import id.wristnav.rw5active.service.GoogleMapsRelayStore
import id.wristnav.rw5active.service.NavigationForegroundService
import id.wristnav.rw5active.ui.screens.OsmNavigationMap
import id.wristnav.rw5active.ui.screens.WatchPreviewCard
import id.wristnav.rw5active.ui.screens.maneuverVectorIcon
import id.wristnav.rw5active.ui.theme.WristColors
import id.wristnav.rw5active.ui.theme.WristNavigationTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            var isDark by remember { mutableStateOf(false) }
            WristNavigationTheme(darkTheme = isDark) {
                WristNavApp(
                    isDark = isDark,
                    onToggleTheme = { isDark = !isDark }
                )
            }
        }
    }
}

private enum class AppTab(val label: String, val icon: ImageVector) {
    HOME("Beranda", Icons.Rounded.Home),
    CONNECTION("Koneksi", Icons.Rounded.Bluetooth),
    HISTORY("Riwayat", Icons.Rounded.History),
    SETTINGS("Pengaturan", Icons.Rounded.Settings)
}

@Composable
fun WristNavApp(
    isDark: Boolean,
    onToggleTheme: () -> Unit
) {
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val scope = rememberCoroutineScope()
    val osrmClient = remember { OsrmClient() }
    val vibrationEngine = remember { VibrationEngine(context) }
    val tripDao = remember { TripDatabase.getInstance(context).tripDao() }

    var currentTab by remember { mutableStateOf(AppTab.HOME) }
    var useSatellite by remember { mutableStateOf(false) }
    var recenterTrigger by remember { mutableIntStateOf(0) }
    var showMapConceptPreview by remember { mutableStateOf(false) }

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

    var toastMessage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(toastMessage) {
        if (toastMessage != null) {
            delay(3200L)
            toastMessage = null
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val denied = results.filterValues { !it }.keys
        toastMessage = if (denied.isEmpty()) {
            null
        } else {
            "Aktifkan izin Lokasi Tepat, Notifikasi & Bluetooth agar navigasi penuh."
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

    val gmapsEnabled by GoogleMapsRelayStore.enabled.collectAsState()
    val gmapsConnected by GoogleMapsRelayStore.listenerConnected.collectAsState()
    val gmapsActive by GoogleMapsRelayStore.activeForwarding.collectAsState()
    val gmapsLastTitle by GoogleMapsRelayStore.lastTitle.collectAsState()
    val gmapsLastBody by GoogleMapsRelayStore.lastBody.collectAsState()
    val gmapsLastTime by GoogleMapsRelayStore.lastTime.collectAsState()
    val gmapsCount by GoogleMapsRelayStore.forwardedCount.collectAsState()
    val gmapsRawCount by GoogleMapsRelayStore.rawSeenCount.collectAsState()
    val gmapsLastRaw by GoogleMapsRelayStore.lastRawPreview.collectAsState()
    val gmapsDiag by GoogleMapsRelayStore.lastDiagnostic.collectAsState()
    var hasNotifAccess by remember { mutableStateOf(GoogleMapsRelayStore.isPermissionGranted(context)) }
    var hasAppNotifPerm by remember { mutableStateOf(NotificationManagerCompat.from(context).areNotificationsEnabled()) }
    var hasBatteryUnrestricted by remember { mutableStateOf(GoogleMapsRelayStore.isBatteryOptimizationIgnored(context)) }

    LaunchedEffect(Unit) {
        GoogleMapsRelayStore.load(context)
        hasNotifAccess = GoogleMapsRelayStore.isPermissionGranted(context)
        hasAppNotifPerm = NotificationManagerCompat.from(context).areNotificationsEnabled()
        hasBatteryUnrestricted = GoogleMapsRelayStore.isBatteryOptimizationIgnored(context)
        if (hasNotifAccess && !gmapsConnected) GoogleMapsRelayStore.ensureRebind(context)
    }

    DisposableEffect(context) {
        val lifecycle = (context as? LifecycleOwner)?.lifecycle
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                hasNotifAccess = GoogleMapsRelayStore.isPermissionGranted(context)
                hasAppNotifPerm = NotificationManagerCompat.from(context).areNotificationsEnabled()
                hasBatteryUnrestricted = GoogleMapsRelayStore.isBatteryOptimizationIgnored(context)
                if (hasNotifAccess && !GoogleMapsRelayStore.listenerConnected.value) {
                    GoogleMapsRelayStore.ensureRebind(context)
                }
            }
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer) }
    }

    var selectedMode by remember { mutableStateOf(TransportMode.MOTORCYCLE) }
    var availableRoutes by remember { mutableStateOf<List<ComputedRoute>>(emptyList()) }
    var destQuery by remember { mutableStateOf(destination.name) }
    var searchResults by remember { mutableStateOf<List<PlaceItem>>(emptyList()) }
    var searching by remember { mutableStateOf(false) }
    var locating by remember { mutableStateOf(false) }
    var originAccuracy by remember { mutableStateOf<Int?>(null) }

    LaunchedEffect(origin.point, destination.point, selectedMode) {
        osrmClient.fetchRoutes(origin.point, destination.point, selectedMode)
            .onSuccess { list ->
                availableRoutes = list
                ActiveRouteStore.setActiveRoute(list.firstOrNull())
            }
            .onFailure { err ->
                toastMessage = "Rute belum termuat: \${err.message}"
            }
    }

    fun performSearch() {
        focusManager.clearFocus()
        if (destQuery.trim().length < 2) return
        searching = true
        scope.launch {
            osrmClient.searchPlaces(destQuery).onSuccess { list ->
                searchResults = list
                if (list.size == 1) {
                    ActiveRouteStore.setDestination(list.first())
                    destQuery = list.first().name
                    searchResults = emptyList()
                }
            }.onFailure {
                toastMessage = "Pencarian gagal, periksa koneksi internet."
            }
            searching = false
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
                        originAccuracy = loc.accuracy.toInt()
                        recenterTrigger += 1
                        toastMessage = "Lokasi presisi ±\${loc.accuracy.toInt()} m"
                        locating = false
                    }
                } else {
                    toastMessage = "Sinyal GPS belum terkunci. Coba di area terbuka."
                    locating = false
                }
            }
            .addOnFailureListener {
                toastMessage = "Gagal membaca GPS: \${it.message}"
                locating = false
            }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        AnimatedContent(
            targetState = currentTab,
            transitionSpec = {
                fadeIn(animationSpec = tween(200)) togetherWith fadeOut(animationSpec = tween(160))
            },
            label = "tabTransition",
            modifier = Modifier.fillMaxSize()
        ) { tab ->
            when (tab) {
                AppTab.HOME -> {
                    Box(modifier = Modifier.fillMaxSize()) {
                        // FULL-BLEED MAP CANVAS (Google Maps / G Navigation ergonomics)
                        OsmNavigationMap(
                            origin = origin.point,
                            destination = destination.point,
                            route = activeRoute,
                            riderPoint = navState.currentPoint,
                            headingDeg = navState.headingDeg,
                            isNavigating = navState.isNavigating,
                            useSatellite = useSatellite,
                            isDark = isDark,
                            recenterTrigger = recenterTrigger,
                            modifier = Modifier.fillMaxSize(),
                            onTapMap = {
                                focusManager.clearFocus()
                                searchResults = emptyList()
                            },
                            onLongPressMap = { pressed ->
                                if (!navState.isNavigating) {
                                    focusManager.clearFocus()
                                    searchResults = emptyList()
                                    val temp = PlaceItem("Titik pilihan", "Memuat alamat…", pressed)
                                    ActiveRouteStore.setDestination(temp)
                                    destQuery = "Memuat alamat…"
                                    toastMessage = "Tujuan dipilih — mencari alamat…"
                                    scope.launch {
                                        val place = osrmClient.reverseGeocode(pressed.lat, pressed.lng)
                                        ActiveRouteStore.setDestination(place)
                                        destQuery = place.name
                                        toastMessage = "Tujuan: \${place.name}"
                                    }
                                }
                            }
                        )

                        // TOP FLOATING AREA: Either Search Card (Idle) OR Dark Maneuver Banner (Navigating)
                        Column(
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .fillMaxWidth()
                                .statusBarsPadding()
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (navState.isNavigating) {
                                // G Navigation-inspired High-Contrast Top Turn Banner
                                Surface(
                                    color = Color(0xEB0F172A),
                                    shape = RoundedCornerShape(24.dp),
                                    shadowElevation = 10.dp,
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier.padding(14.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(56.dp)
                                                .clip(RoundedCornerShape(16.dp))
                                                .background(WristColors.NavBlue),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = maneuverVectorIcon(navState.maneuver),
                                                contentDescription = null,
                                                tint = Color.White,
                                                modifier = Modifier.size(34.dp)
                                            )
                                        }
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = GeoMath.formatDistance(navState.nextTurnDistanceMeters.toDouble()),
                                                color = Color(0xFFFCD34D),
                                                fontSize = 28.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                lineHeight = 30.sp
                                            )
                                            Text(
                                                text = "\${navState.maneuver.label} · \${navState.nextStreet}",
                                                color = Color.White,
                                                fontSize = 14.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                }
                            } else {
                                // Clean Floating White/Dark Search Card
                                Surface(
                                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.96f),
                                    shape = RoundedCornerShape(24.dp),
                                    shadowElevation = 8.dp,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
                                ) {
                                    Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                                        // Origin row
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(12.dp))
                                                .clickable { lockPreciseGpsOrigin() }
                                                .padding(vertical = 6.dp, horizontal = 4.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(10.dp)
                                                    .clip(CircleShape)
                                                    .background(WristColors.Emerald)
                                            )
                                            Text(
                                                text = if (locating) "Mengunci GPS presisi…" else origin.name,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                                modifier = Modifier.weight(1f)
                                            )
                                            originAccuracy?.let { acc ->
                                                Text(
                                                    text = "±\$acc m",
                                                    color = WristColors.Emerald,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                            Icon(
                                                imageVector = Icons.Rounded.MyLocation,
                                                contentDescription = "GPS Presisi",
                                                tint = WristColors.Emerald,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }

                                        HorizontalDivider(
                                            color = MaterialTheme.colorScheme.outline.copy(alpha = 0.6f),
                                            modifier = Modifier.padding(vertical = 4.dp)
                                        )

                                        // Destination input row
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(vertical = 4.dp, horizontal = 4.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(10.dp)
                                                    .clip(CircleShape)
                                                    .background(WristColors.Rose)
                                            )
                                            Box(modifier = Modifier.weight(1f)) {
                                                if (destQuery.isEmpty()) {
                                                    Text(
                                                        "Mau ke mana? / tempel link Maps",
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                        fontSize = 14.sp
                                                    )
                                                }
                                                BasicTextField(
                                                    value = destQuery,
                                                    onValueChange = { destQuery = it },
                                                    singleLine = true,
                                                    textStyle = TextStyle(
                                                        color = MaterialTheme.colorScheme.onSurface,
                                                        fontSize = 14.sp,
                                                        fontWeight = FontWeight.Medium
                                                    ),
                                                    cursorBrush = SolidColor(WristColors.NavBlue),
                                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                                                    keyboardActions = KeyboardActions(onSearch = { performSearch() }),
                                                    modifier = Modifier.fillMaxWidth()
                                                )
                                            }
                                            if (destQuery.isNotEmpty()) {
                                                Icon(
                                                    imageVector = Icons.Rounded.Close,
                                                    contentDescription = "Hapus",
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    modifier = Modifier
                                                        .size(20.dp)
                                                        .clickable {
                                                            destQuery = ""
                                                            searchResults = emptyList()
                                                        }
                                                )
                                            }
                                            Surface(
                                                color = WristColors.NavBlue,
                                                shape = CircleShape,
                                                modifier = Modifier
                                                    .size(34.dp)
                                                    .clickable { performSearch() }
                                            ) {
                                                Box(contentAlignment = Alignment.Center) {
                                                    Icon(
                                                        imageVector = Icons.Rounded.Search,
                                                        contentDescription = "Cari",
                                                        tint = Color.White,
                                                        modifier = Modifier.size(18.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }

                                // Smooth expandable search results
                                AnimatedVisibility(
                                    visible = searchResults.isNotEmpty() || searching,
                                    enter = fadeIn() + expandVertically(),
                                    exit = fadeOut() + shrinkVertically()
                                ) {
                                    Surface(
                                        color = MaterialTheme.colorScheme.surface,
                                        shape = RoundedCornerShape(20.dp),
                                        shadowElevation = 8.dp,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        if (searching) {
                                            Text(
                                                "Mencari lokasi…",
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                fontSize = 13.sp,
                                                modifier = Modifier.padding(16.dp)
                                            )
                                        } else {
                                            Column {
                                                searchResults.take(5).forEachIndexed { idx, item ->
                                                    Row(
                                                        modifier = Modifier
                                                            .fillMaxWidth()
                                                            .clickable {
                                                                ActiveRouteStore.setDestination(item)
                                                                destQuery = item.name
                                                                searchResults = emptyList()
                                                                focusManager.clearFocus()
                                                            }
                                                            .padding(horizontal = 14.dp, vertical = 12.dp),
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                                    ) {
                                                        Icon(
                                                            imageVector = Icons.Rounded.LocationOn,
                                                            contentDescription = null,
                                                            tint = WristColors.Rose,
                                                            modifier = Modifier.size(20.dp)
                                                        )
                                                        Column(modifier = Modifier.weight(1f)) {
                                                            Text(
                                                                item.name,
                                                                color = MaterialTheme.colorScheme.onSurface,
                                                                fontSize = 14.sp,
                                                                fontWeight = FontWeight.SemiBold,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                            Text(
                                                                item.displayName,
                                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                                fontSize = 12.sp,
                                                                maxLines = 1,
                                                                overflow = TextOverflow.Ellipsis
                                                            )
                                                        }
                                                    }
                                                    if (idx < searchResults.take(5).lastIndex) {
                                                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }

                                // Quick status pill for Google Maps -> Watch Notification Relay
                                AnimatedVisibility(visible = !navState.isNavigating && searchResults.isEmpty() && !searching) {
                                    val relayReady = hasNotifAccess && gmapsEnabled
                                    val dotColor = when {
                                        gmapsActive -> WristColors.Emerald
                                        relayReady -> WristColors.NavBlue
                                        !gmapsEnabled -> MaterialTheme.colorScheme.onSurfaceVariant
                                        else -> WristColors.Amber
                                    }
                                    val statusLabel = when {
                                        gmapsActive -> "Google Maps → Jam aktif"
                                        relayReady -> "Teruskan notif Google Maps siap"
                                        !gmapsEnabled -> "Relay Google Maps nonaktif"
                                        else -> "Aktifkan relay notif Google Maps"
                                    }
                                    Surface(
                                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                                        shape = RoundedCornerShape(999.dp),
                                        shadowElevation = 4.dp,
                                        modifier = Modifier
                                            .padding(top = 2.dp)
                                            .clickable { currentTab = AppTab.CONNECTION }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(8.dp)
                                                    .clip(CircleShape)
                                                    .background(dotColor)
                                            )
                                            Text(
                                                statusLabel,
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            Icon(
                                                imageVector = Icons.Rounded.ChevronRight,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // RIGHT FLOATING MAP UTILITY FABS (Layers + Recenter GPS)
                        Column(
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .navigationBarsPadding()
                                .padding(end = 16.dp, bottom = if (navState.isNavigating) 210.dp else 290.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Surface(
                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.96f),
                                shape = CircleShape,
                                shadowElevation = 6.dp,
                                modifier = Modifier
                                    .size(46.dp)
                                    .clickable { useSatellite = !useSatellite }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.Layers,
                                        contentDescription = "Ganti peta satelit",
                                        tint = if (useSatellite) WristColors.NavBlue else MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.size(22.dp)
                                    )
                                }
                            }
                            Surface(
                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.96f),
                                shape = CircleShape,
                                shadowElevation = 6.dp,
                                modifier = Modifier
                                    .size(46.dp)
                                    .clickable {
                                        recenterTrigger += 1
                                        lockPreciseGpsOrigin()
                                    }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.MyLocation,
                                        contentDescription = "Pusatkan GPS",
                                        tint = WristColors.Emerald,
                                        modifier = Modifier.size(22.dp)
                                    )
                                }
                            }
                        }

                        // BOTTOM FLOATING ROUTE / LIVE DASHBOARD SHEET (above floating pill nav bar)
                        Surface(
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.97f),
                            shape = RoundedCornerShape(28.dp),
                            shadowElevation = 12.dp,
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .fillMaxWidth()
                                .navigationBarsPadding()
                                .padding(start = 14.dp, end = 14.dp, bottom = 86.dp)
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f), RoundedCornerShape(28.dp))
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                // Subtle drag handle
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.CenterHorizontally)
                                        .width(38.dp)
                                        .height(4.dp)
                                        .clip(CircleShape)
                                        .background(MaterialTheme.colorScheme.outline)
                                )

                                if (navState.isNavigating) {
                                    // ACTIVE NAVIGATION DASHBOARD
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        // Speedometer Circle
                                        Box(
                                            modifier = Modifier
                                                .size(56.dp)
                                                .clip(CircleShape)
                                                .background(if (navState.speedKmh > 60) WristColors.Rose else WristColors.NavBlue),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                Text(
                                                    "\${navState.speedKmh}",
                                                    color = Color.White,
                                                    fontSize = 20.sp,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    lineHeight = 20.sp
                                                )
                                                Text("km/j", color = Color.White.copy(alpha = 0.85f), fontSize = 9.sp)
                                            }
                                        }

                                        Column(
                                            modifier = Modifier
                                                .weight(1f)
                                                .padding(horizontal = 14.dp)
                                        ) {
                                            Text(
                                                "ETA \${navState.etaClock} · \${GeoMath.formatDuration(navState.remainingMinutes * 60.0)}",
                                                color = MaterialTheme.colorScheme.onSurface,
                                                fontSize = 16.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                            Text(
                                                "Sisa \${GeoMath.formatDistance(navState.remainingMeters.toDouble())} · GPS ±\${navState.gpsAccuracyMeters ?: "-"} m",
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                fontSize = 12.sp
                                            )
                                        }

                                        Button(
                                            onClick = {
                                                val i = Intent(context, NavigationForegroundService::class.java).apply {
                                                    action = NavigationForegroundService.ACTION_STOP
                                                }
                                                context.startService(i)
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = WristColors.Rose),
                                            shape = RoundedCornerShape(16.dp),
                                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp)
                                        ) {
                                            Icon(Icons.Rounded.Stop, contentDescription = null, modifier = Modifier.size(18.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("Stop", fontWeight = FontWeight.Bold)
                                        }
                                    }
                                } else {
                                    // ROUTE PLANNING SHEET
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        TransportMode.entries.forEach { mode ->
                                            val selected = selectedMode == mode
                                            val bg by animateColorAsState(
                                                if (selected) WristColors.NavBlue else MaterialTheme.colorScheme.surfaceVariant,
                                                label = "modeBg"
                                            )
                                            val fg by animateColorAsState(
                                                if (selected) Color.White else MaterialTheme.colorScheme.onSurface,
                                                label = "modeFg"
                                            )
                                            val icon = when (mode) {
                                                TransportMode.MOTORCYCLE -> Icons.Rounded.TwoWheeler
                                                TransportMode.CAR -> Icons.Rounded.DirectionsCar
                                                TransportMode.BICYCLE -> Icons.Rounded.DirectionsBike
                                                TransportMode.FOOT -> Icons.Rounded.DirectionsWalk
                                            }
                                            Row(
                                                modifier = Modifier
                                                    .clip(CircleShape)
                                                    .background(bg)
                                                    .clickable { selectedMode = mode }
                                                    .padding(horizontal = 14.dp, vertical = 9.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Icon(icon, contentDescription = null, tint = fg, modifier = Modifier.size(17.dp))
                                                Text(mode.label, color = fg, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                            }
                                        }
                                    }

                                    Text(
                                        "Tekan lama titik di peta untuk memilih tujuan",
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )

                                    // Route summary / alternatives
                                    if (availableRoutes.isNotEmpty()) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            availableRoutes.forEach { r ->
                                                val isChosen = activeRoute?.label == r.label
                                                Surface(
                                                    color = if (isChosen) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                                                    shape = RoundedCornerShape(16.dp),
                                                    modifier = Modifier
                                                        .border(
                                                            width = if (isChosen) 1.5.dp else 0.dp,
                                                            color = if (isChosen) WristColors.NavBlue else Color.Transparent,
                                                            shape = RoundedCornerShape(16.dp)
                                                        )
                                                        .clickable { ActiveRouteStore.setActiveRoute(r) }
                                                ) {
                                                    Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp)) {
                                                        Text(
                                                            "\${GeoMath.formatDistance(r.totalDistanceMeters)} · \${GeoMath.formatDuration(r.totalDurationSeconds)}",
                                                            color = if (isChosen) WristColors.NavBlue else MaterialTheme.colorScheme.onSurface,
                                                            fontSize = 13.sp,
                                                            fontWeight = FontWeight.Bold
                                                        )
                                                        Text(
                                                            r.label,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            fontSize = 11.sp
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    Button(
                                        onClick = {
                                            val i = Intent(context, NavigationForegroundService::class.java).apply {
                                                action = NavigationForegroundService.ACTION_START
                                            }
                                            context.startForegroundService(i)
                                        },
                                        enabled = activeRoute != null,
                                        shape = RoundedCornerShape(18.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = WristColors.NavBlue),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(54.dp)
                                    ) {
                                        Icon(Icons.Rounded.Navigation, contentDescription = null, modifier = Modifier.size(20.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text("Mulai Navigasi", fontSize = 16.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }

                AppTab.CONNECTION -> {
                    val bondedWatch = remember { WatchBridgeManager(context).findBondedRedmiWatch() }
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .statusBarsPadding()
                            .verticalScroll(rememberScrollState())
                            .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 104.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        ScreenTitle(
                            title = "Koneksi Smartwatch",
                            subtitle = "Integrasi aman tanpa root dengan Mi Fitness"
                        )

                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(24.dp),
                            shadowElevation = 2.dp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
                        ) {
                            Row(
                                modifier = Modifier.padding(18.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(56.dp)
                                        .clip(RoundedCornerShape(18.dp))
                                        .background(
                                            if (bondedWatch != null) WristColors.Emerald.copy(alpha = 0.14f)
                                            else MaterialTheme.colorScheme.surfaceVariant
                                        ),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = if (bondedWatch != null) Icons.Rounded.BluetoothConnected else Icons.Rounded.Watch,
                                        contentDescription = null,
                                        tint = if (bondedWatch != null) WristColors.Emerald else MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.size(28.dp)
                                    )
                                }
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (bondedWatch != null) bondedWatch.name ?: "Redmi Watch 5 Active" else "Belum terdeteksi",
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 16.sp,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = if (bondedWatch != null) "Bluetooth bonded · Siap menerima notifikasi" else "Pastikan jam sudah pairing di Mi Fitness",
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(Icons.Rounded.BatteryChargingFull, contentDescription = null, tint = WristColors.Emerald, modifier = Modifier.size(15.dp))
                                        Text(
                                            "Baterai: \${navState.watchBatteryPercent?.let { "\$it%" } ?: "Dikelola Mi Fitness"}",
                                            fontSize = 12.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }

                        Button(
                            onClick = {
                                val i = Intent(context, NavigationForegroundService::class.java).apply {
                                    action = NavigationForegroundService.ACTION_TEST_WATCH
                                }
                                context.startService(i)
                                toastMessage = "Notifikasi tes dikirim ke jam!"
                            },
                            shape = RoundedCornerShape(18.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = WristColors.NavBlue),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(54.dp)
                        ) {
                            Icon(Icons.Rounded.NotificationsActive, contentDescription = null, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Kirim Tes Notifikasi ke Jam", fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        }

                        // GOOGLE MAPS NOTIFICATION RELAY CARD (GRATIS, TANPA API KEY)
                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(24.dp),
                            shadowElevation = 2.dp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(
                                    width = 1.dp,
                                    color = if (hasNotifAccess && gmapsEnabled) WristColors.Emerald.copy(alpha = 0.45f)
                                    else MaterialTheme.colorScheme.outline.copy(alpha = 0.6f),
                                    shape = RoundedCornerShape(24.dp)
                                )
                        ) {
                            Column(
                                modifier = Modifier.padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(48.dp)
                                            .clip(RoundedCornerShape(16.dp))
                                            .background(
                                                when {
                                                    hasNotifAccess && gmapsEnabled -> WristColors.Emerald.copy(alpha = 0.14f)
                                                    !hasNotifAccess -> WristColors.Amber.copy(alpha = 0.16f)
                                                    else -> MaterialTheme.colorScheme.surfaceVariant
                                                }
                                            ),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.ForwardToInbox,
                                            contentDescription = null,
                                            tint = when {
                                                hasNotifAccess && gmapsEnabled -> WristColors.Emerald
                                                !hasNotifAccess -> WristColors.Amber
                                                else -> MaterialTheme.colorScheme.onSurfaceVariant
                                            },
                                            modifier = Modifier.size(24.dp)
                                        )
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            "Teruskan Notif Google Maps",
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 15.sp,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            when {
                                                !hasNotifAccess -> "Perlu izin Akses Notifikasi"
                                                !gmapsEnabled -> "Nonaktif"
                                                gmapsActive -> "Aktif meneruskan rute Google Maps"
                                                gmapsConnected -> "Layanan terhubung • Menunggu Google Maps"
                                                else -> "Izin aktif • Ketuk Tes atau buka ulang Akses Notifikasi"
                                            },
                                            fontSize = 12.sp,
                                            color = when {
                                                !hasNotifAccess -> WristColors.Amber
                                                hasNotifAccess && gmapsEnabled && gmapsConnected -> WristColors.Emerald
                                                hasNotifAccess && gmapsEnabled -> WristColors.NavBlue
                                                else -> MaterialTheme.colorScheme.onSurfaceVariant
                                            }
                                        )
                                    }
                                    Switch(
                                        checked = gmapsEnabled,
                                        onCheckedChange = { checked ->
                                            GoogleMapsRelayStore.setEnabled(context, checked)
                                            if (checked && !hasNotifAccess) {
                                                GoogleMapsRelayStore.openPermissionSettings(context)
                                            }
                                        }
                                    )
                                }

                                Text(
                                    "Navigasi langsung di aplikasi Google Maps tanpa API key—setiap arah belok & jarak otomatis diteruskan ke Redmi Watch 5 Active melalui Mi Fitness.",
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )

                                if (!hasAppNotifPerm) {
                                    Button(
                                        onClick = { GoogleMapsRelayStore.openAppNotificationSettings(context) },
                                        shape = RoundedCornerShape(16.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = WristColors.Rose),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                    ) {
                                        Icon(Icons.Rounded.NotificationsOff, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text("Aktifkan Izin Notifikasi HP", fontWeight = FontWeight.Bold)
                                    }
                                }

                                if (!hasNotifAccess) {
                                    Button(
                                        onClick = { GoogleMapsRelayStore.openPermissionSettings(context) },
                                        shape = RoundedCornerShape(16.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = WristColors.Amber),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                    ) {
                                        Icon(Icons.Rounded.Security, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text("Izinkan Akses Notifikasi", fontWeight = FontWeight.Bold)
                                    }
                                } else {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        OutlinedButton(
                                            onClick = {
                                                if (GoogleMapsRelayStore.listenerConnected.value) {
                                                    toastMessage = GoogleMapsRelayStore.triggerManualScan(context)
                                                } else if (!hasNotifAccess) {
                                                    toastMessage = "Aktifkan Akses Notifikasi dulu."
                                                    GoogleMapsRelayStore.openPermissionSettings(context)
                                                } else {
                                                    GoogleMapsRelayStore.triggerManualScan(context)
                                                    toastMessage = "Menyambung ulang layanan Google Maps…"
                                                    scope.launch {
                                                        delay(1600L)
                                                        if (GoogleMapsRelayStore.listenerConnected.value) {
                                                            toastMessage = GoogleMapsRelayStore.triggerManualScan(context)
                                                        } else {
                                                            val msg = "Relay masih tidur. Matikan lalu nyalakan ulang Akses Notifikasi & atur Baterai ke Tanpa Pembatasan."
                                                            GoogleMapsRelayStore.setDiagnostic(msg)
                                                            toastMessage = msg
                                                        }
                                                    }
                                                }
                                            },
                                            shape = RoundedCornerShape(16.dp),
                                            modifier = Modifier
                                                .weight(1f)
                                                .height(46.dp)
                                        ) {
                                            Text("Scan G-Maps", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                        OutlinedButton(
                                            onClick = {
                                                GoogleMapsRelayStore.sendTestForward(context)
                                                toastMessage = "Tes notif dikirim ke jam!"
                                            },
                                            shape = RoundedCornerShape(16.dp),
                                            modifier = Modifier
                                                .weight(1f)
                                                .height(46.dp)
                                        ) {
                                            Text("Tes ke Jam", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                    }
                                }

                                // Panel diagnostik langsung agar mudah melacak di langkah mana notif berhenti
                                Surface(
                                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(3.dp)
                                    ) {
                                        Text(
                                            "Diagnostik Langsung",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            "Notif HP: \${if (hasAppNotifPerm) "Aktif" else "MATI"} · Akses G-Maps: \${if (hasNotifAccess) "Aktif" else "BELUM"} · Relay: \${if (gmapsConnected) "Terhubung" else "Belum"} · Baterai: \${if (hasBatteryUnrestricted) "Bebas" else "DIBATASI"}",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            "Status: \$gmapsDiag",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        if (gmapsLastRaw.isNotBlank()) {
                                            Text(
                                                "Terbaca (\$gmapsRawCount×): \$gmapsLastRaw",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 2,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                                        ) {
                                            TextButton(
                                                onClick = {
                                                    if (!gmapsConnected) {
                                                        GoogleMapsRelayStore.openPermissionSettings(context)
                                                    } else {
                                                        GoogleMapsRelayStore.openGoogleMapsNotificationSettings(context)
                                                    }
                                                },
                                                contentPadding = PaddingValues(horizontal = 0.dp, vertical = 2.dp)
                                            ) {
                                                Text(
                                                    if (!gmapsConnected) "Buka Akses Notif →" else "Izin Notif Maps →",
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                            TextButton(
                                                onClick = {
                                                    if (!hasBatteryUnrestricted) {
                                                        GoogleMapsRelayStore.openBatteryOptimizationSettings(context)
                                                    } else {
                                                        GoogleMapsRelayStore.openAutoStartSettings(context)
                                                    }
                                                },
                                                contentPadding = PaddingValues(horizontal = 0.dp, vertical = 2.dp)
                                            ) {
                                                Text(
                                                    if (!hasBatteryUnrestricted) "Bebaskan Baterai →" else "Auto-Start →",
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }

                                Surface(
                                    color = WristColors.Amber.copy(alpha = 0.12f),
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        "Agar tidak putus keesokan hari (Redmi/HyperOS): aktifkan Mulai Otomatis (Auto-Start), pilih Baterai → Tanpa Pembatasan, dan kunci aplikasi di Recent Apps. Di Mi Fitness → Notifikasi Aplikasi, aktifkan Wrist Navigation dan MATIKAN 'Terima hanya saat layar terkunci'.",
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.padding(11.dp)
                                    )
                                }

                                if (gmapsLastTitle.isNotBlank()) {
                                    Surface(
                                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                                        shape = RoundedCornerShape(16.dp),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            Text(
                                                "Terakhir diteruskan · \$gmapsLastTime (\$gmapsCount×)",
                                                fontSize = 11.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                            Text(
                                                gmapsLastTitle,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            if (gmapsLastBody.isNotBlank()) {
                                                Text(
                                                    gmapsLastBody,
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        SettingRowCard(
                            icon = Icons.Rounded.Tune,
                            iconBg = WristColors.Indigo,
                            title = "Izin & Optimasi Baterai",
                            subtitle = "Atur Tanpa Pembatasan agar GPS tetap aktif",
                            onClick = {
                                val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                                    data = Uri.fromParts("package", context.packageName, null)
                                }
                                context.startActivity(intent)
                            }
                        )

                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(24.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
                        ) {
                            Column(
                                modifier = Modifier.padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("Panduan singkat sebelum berkendara", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                listOf(
                                    "Buka Mi Fitness → Perangkat → Notifikasi Aplikasi → aktifkan Wrist Navigation.",
                                    "Atur Penghemat Baterai Wrist Navigation ke 'Tidak ada pembatasan'.",
                                    "Aktifkan Mulai Otomatis pada HP Xiaomi, Redmi, atau POCO.",
                                    "Tekan tombol tes di atas untuk memastikan jam bergetar."
                                ).forEach { line ->
                                    Row(
                                        verticalAlignment = Alignment.Top,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = WristColors.Emerald, modifier = Modifier.size(18.dp))
                                        Text(line, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }

                AppTab.HISTORY -> {
                    val totalMeters = trips.sumOf { it.distanceMeters }
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .statusBarsPadding()
                            .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 92.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        ScreenTitle(
                            title = "Riwayat Perjalanan",
                            subtitle = "Tersimpan otomatis di perangkat (Room DB)"
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            StatTile(
                                title = "Total jarak",
                                value = GeoMath.formatDistance(totalMeters),
                                modifier = Modifier.weight(1f)
                            )
                            StatTile(
                                title = "Perjalanan",
                                value = "\${trips.size} trip",
                                modifier = Modifier.weight(1f)
                            )
                        }

                        if (trips.isEmpty()) {
                            Surface(
                                color = MaterialTheme.colorScheme.surface,
                                shape = RoundedCornerShape(24.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
                            ) {
                                Column(
                                    modifier = Modifier.padding(32.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Rounded.Route, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(36.dp))
                                    Text("Belum ada perjalanan", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                    Text(
                                        "Riwayat akan muncul otomatis setelah navigasi selesai.",
                                        fontSize = 13.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        } else {
                            LazyColumn(
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                                contentPadding = PaddingValues(bottom = 16.dp)
                            ) {
                                items(trips, key = { it.id }) { trip ->
                                    val dateText = SimpleDateFormat("dd MMM · HH:mm", Locale("id", "ID"))
                                        .format(Date(trip.timestampMillis))
                                    Surface(
                                        color = MaterialTheme.colorScheme.surface,
                                        shape = RoundedCornerShape(22.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(22.dp))
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(16.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(
                                                modifier = Modifier.weight(1f),
                                                verticalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Text(
                                                    "\${trip.originName} → \${trip.destinationName}",
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 14.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    "\$dateText · \${trip.modeName} · \${GeoMath.formatDistance(trip.distanceMeters)}",
                                                    fontSize = 12.sp,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            IconButton(onClick = {
                                                scope.launch(Dispatchers.IO) { tripDao.deleteTrip(trip.id) }
                                            }) {
                                                Icon(
                                                    Icons.Rounded.DeleteOutline,
                                                    contentDescription = "Hapus",
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                AppTab.SETTINGS -> {
                    var expandVibration by remember { mutableStateOf(true) }
                    var expandBattery by remember { mutableStateOf(false) }

                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .statusBarsPadding()
                            .verticalScroll(rememberScrollState())
                            .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 108.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        ScreenTitle(
                            title = "Sesuaikan tampilan",
                            subtitle = "Optimalkan layar jam 320 × 385, getaran & tema"
                        )

                        // Watch Preview Card (mirrors user's uploaded screenshot!)
                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(26.dp),
                            shadowElevation = 2.dp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(26.dp))
                        ) {
                            Box(modifier = Modifier.padding(18.dp)) {
                                WatchPreviewCard(
                                    snapshot = navState,
                                    showMapConcept = showMapConceptPreview,
                                    onToggleMode = { showMapConceptPreview = it }
                                )
                            }
                        }

                        // Theme Switch Row
                        SettingRowCard(
                            icon = if (isDark) Icons.Rounded.DarkMode else Icons.Rounded.LightMode,
                            iconBg = WristColors.Amber,
                            title = "Tema tampilan",
                            subtitle = if (isDark) "Mode Gelap aktif (nyaman malam)" else "Mode Terang aktif (nyaman siang)",
                            trailing = {
                                Switch(
                                    checked = isDark,
                                    onCheckedChange = { onToggleTheme() }
                                )
                            },
                            onClick = onToggleTheme
                        )

                        // Vibration Section (Expandable matching screenshot pink circle)
                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(24.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
                        ) {
                            Column {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { expandVibration = !expandVibration }
                                        .padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(46.dp)
                                            .clip(CircleShape)
                                            .background(WristColors.Pink),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(Icons.Rounded.Vibration, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Getaran", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                        Text(
                                            if (preventSpam) "Anti-spam jalan lurus aktif" else "Semua instruksi bergetar",
                                            fontSize = 12.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Icon(
                                        imageVector = Icons.Rounded.ChevronRight,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.rotate(if (expandVibration) 90f else 0f)
                                    )
                                }

                                AnimatedVisibility(visible = expandVibration) {
                                    Column(
                                        modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 14.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.6f))
                                        rules.forEachIndexed { idx, rule ->
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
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
                                                        Text(rule.label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                                        Text("\${rule.distanceMeters} m · \${rule.pulses}× getaran", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                    }
                                                }
                                                TextButton(onClick = { vibrationEngine.vibratePhone(rule.pulses) }) {
                                                    Text("Uji", fontWeight = FontWeight.Bold)
                                                }
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth().padding(start = 12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Text("Cegah getaran di jalan lurus", fontSize = 13.sp)
                                            Switch(
                                                checked = preventSpam,
                                                onCheckedChange = { ActiveRouteStore.setPreventStraightSpam(it) }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Battery / GPS interval
                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(24.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
                        ) {
                            Column {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { expandBattery = !expandBattery }
                                        .padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(46.dp)
                                            .clip(CircleShape)
                                            .background(WristColors.Indigo),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(Icons.Rounded.Schedule, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Interval GPS & Baterai", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                        Text("Pembaruan setiap \$gpsIntervalSec detik", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Icon(
                                        imageVector = Icons.Rounded.ChevronRight,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.rotate(if (expandBattery) 90f else 0f)
                                    )
                                }

                                AnimatedVisibility(visible = expandBattery) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        listOf(1, 2, 5).forEach { sec ->
                                            val chosen = gpsIntervalSec == sec
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .clip(RoundedCornerShape(14.dp))
                                                    .background(if (chosen) WristColors.Indigo else MaterialTheme.colorScheme.surfaceVariant)
                                                    .clickable { ActiveRouteStore.setGpsIntervalSeconds(sec) }
                                                    .padding(vertical = 10.dp),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text(
                                                    "\$sec dtk",
                                                    color = if (chosen) Color.White else MaterialTheme.colorScheme.onSurface,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 13.sp
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Reset button matching screenshot
                        Surface(
                            color = MaterialTheme.colorScheme.surface,
                            shape = RoundedCornerShape(22.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(22.dp))
                                .clickable {
                                    ActiveRouteStore.setRules(DefaultConfig.defaultRules)
                                    ActiveRouteStore.setPreventStraightSpam(true)
                                    ActiveRouteStore.setGpsIntervalSeconds(2)
                                }
                        ) {
                            Text(
                                "Pulihkan default",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 14.sp,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 16.dp)
                                    .wrapContentWidth(Alignment.CenterHorizontally)
                            )
                        }
                    }
                }
            }
        }

        // FLOATING PILL BOTTOM NAVIGATION BAR (faithful to user's attached reference screenshot!)
        Surface(
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.96f),
            shape = CircleShape,
            shadowElevation = 14.dp,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 12.dp)
                .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), CircleShape)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 6.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                AppTab.entries.forEach { tab ->
                    val active = currentTab == tab
                    val pillColor by animateColorAsState(
                        targetValue = if (active) MaterialTheme.colorScheme.primaryContainer else Color.Transparent,
                        animationSpec = tween(180),
                        label = "navPill"
                    )
                    val contentColor by animateColorAsState(
                        targetValue = if (active) WristColors.NavBlue else MaterialTheme.colorScheme.onSurfaceVariant,
                        animationSpec = tween(180),
                        label = "navColor"
                    )
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(CircleShape)
                            .background(pillColor)
                            .clickable { currentTab = tab }
                            .padding(vertical = 8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            imageVector = tab.icon,
                            contentDescription = tab.label,
                            tint = contentColor,
                            modifier = Modifier.size(21.dp)
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = tab.label,
                            color = contentColor,
                            fontSize = 10.sp,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1
                        )
                    }
                }
            }
        }

        // GLOBAL FLOATING TOAST PILL (visible cleanly on every tab)
        AnimatedVisibility(
            visible = toastMessage != null,
            enter = fadeIn(animationSpec = tween(180)),
            exit = fadeOut(animationSpec = tween(180)),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(
                    top = when {
                        currentTab != AppTab.HOME -> 12.dp
                        navState.isNavigating -> 104.dp
                        else -> 132.dp
                    },
                    start = 16.dp,
                    end = 16.dp
                )
        ) {
            toastMessage?.let { msg ->
                Surface(
                    color = Color(0xEB0F172A),
                    shape = CircleShape,
                    shadowElevation = 8.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = msg,
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Tutup",
                            tint = Color.White.copy(alpha = 0.75f),
                            modifier = Modifier
                                .size(15.dp)
                                .clickable { toastMessage = null }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ScreenTitle(title: String, subtitle: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(
            text = title,
            fontSize = 24.sp,
            fontWeight = FontWeight.ExtraBold,
            color = MaterialTheme.colorScheme.onBackground
        )
        Text(
            text = subtitle,
            fontSize = 13.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
private fun StatTile(title: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(22.dp),
        modifier = modifier.border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(22.dp))
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(title, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(4.dp))
            Text(value, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}

@Composable
private fun SettingRowCard(
    icon: ImageVector,
    iconBg: Color,
    title: String,
    subtitle: String,
    trailing: (@Composable () -> Unit)? = null,
    onClick: () -> Unit
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(24.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(24.dp))
            .clickable { onClick() }
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(46.dp)
                    .clip(CircleShape)
                    .background(iconBg),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
                Text(subtitle, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (trailing != null) {
                trailing()
            } else {
                Icon(
                    imageVector = Icons.Rounded.ChevronRight,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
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
