package id.wristnav.rw5active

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
            infoBanner = "Gagal menghitung rute OSRM: ${err.message}"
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
                        infoBanner = "Lokasi terkunci ±${loc.accuracy.toInt()} m (${place.name})"
                        locating = false
                    }
                } else {
                    infoBanner = "Gagal membaca GPS. Pastikan GPS HP aktif di luar ruangan."
                    locating = false
                }
            }
            .addOnFailureListener {
                infoBanner = "Error GPS: ${it.message}"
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
                                        label = { Text("${route.label} • ${GeoMath.formatDistance(route.totalDistanceMeters)}", fontSize = 11.sp) }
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
                                    "${navState.maneuver.glyph} ${GeoMath.formatDistance(navState.nextTurnDistanceMeters.toDouble())} • ${navState.maneuver.label}",
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text("${navState.nextStreet}  •  ${navState.speedKmh} km/j  •  ETA ${navState.etaClock}", fontSize = 13.sp)
                                Text(
                                    "Status: ${navState.statusText}  •  GPS ±${navState.gpsAccuracyMeters ?: "-"} m  •  Paket: ${navState.packetsSent}",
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
                                    if (bondedWatch != null) "Bluetooth terdeteksi: ${bondedWatch.name ?: "Redmi Watch"}"
                                    else "Belum terdeteksi di Bluetooth bonded. Pastikan sudah pairing di Mi Fitness."
                                )
                                Text("Baterai: ${navState.watchBatteryPercent?.let { "$it%" } ?: "Tidak diekspos firmware"}")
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
                                            Text("${trip.originName} → ${trip.destinationName}", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                            Text("$dateText • ${trip.modeName}", fontSize = 12.sp)
                                            Text("${GeoMath.formatDistance(trip.distanceMeters)} • ${trip.avgSpeedKmh} km/j • Reroute ${trip.rerouteCount}×", fontSize = 12.sp)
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
                                            Text("${rule.distanceMeters} m • ${rule.pulses}× getaran", fontSize = 12.sp)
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
                                    label = { Text("$sec dtk") }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
