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
                toastMessage = "Rute belum termuat: ${err.message}"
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
                        toastMessage = "Lokasi presisi ±${loc.accuracy.toInt()} m"
                        locating = false
                    }
                } else {
                    toastMessage = "Sinyal GPS belum terkunci. Coba di area terbuka."
                    locating = false
                }
            }
            .addOnFailureListener {
                toastMessage = "Gagal membaca GPS: ${it.message}"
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
                                        toastMessage = "Tujuan: ${place.name}"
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
                                                text = "${navState.maneuver.label} · ${navState.nextStreet}",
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
                                                    text = "±$acc m",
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
                                                    "${navState.speedKmh}",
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
                                                "ETA ${navState.etaClock} · ${GeoMath.formatDuration(navState.remainingMinutes * 60.0)}",
                                                color = MaterialTheme.colorScheme.onSurface,
                                                fontSize = 16.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                            Text(
                                                "Sisa ${GeoMath.formatDistance(navState.remainingMeters.toDouble())} · GPS ±${navState.gpsAccuracyMeters ?: "-"} m",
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
                                                            "${GeoMath.formatDistance(r.totalDistanceMeters)} · ${GeoMath.formatDuration(r.totalDurationSeconds)}",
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
                                            "Baterai: ${navState.watchBatteryPercent?.let { "$it%" } ?: "Dikelola Mi Fitness"}",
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
                                            "Notif HP: ${if (hasAppNotifPerm) "Aktif" else "MATI"} · Akses G-Maps: ${if (hasNotifAccess) "Aktif" else "BELUM"} · Relay: ${if (gmapsConnected) "Terhubung" else "Belum"} · Baterai: ${if (hasBatteryUnrestricted) "Bebas" else "DIBATASI"}",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Text(
                                            "Status: $gmapsDiag",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        if (gmapsLastRaw.isNotBlank()) {
                                            Text(
                                                "Terbaca ($gmapsRawCount×): $gmapsLastRaw",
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
                                                "Terakhir diteruskan · $gmapsLastTime ($gmapsCount×)",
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
                                value = "${trips.size} trip",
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
                                                    "${trip.originName} → ${trip.destinationName}",
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 14.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    "$dateText · ${trip.modeName} · ${GeoMath.formatDistance(trip.distanceMeters)}",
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
                                                        Text("${rule.distanceMeters} m · ${rule.pulses}× getaran", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                                        Text("Pembaruan setiap $gpsIntervalSec detik", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                                                    "$sec dtk",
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
