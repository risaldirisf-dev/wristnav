package id.wristnav.rw5active.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.drawable.BitmapDrawable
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
import org.osmdroid.tileprovider.tilesource.OnlineTileSourceBase
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.util.MapTileIndex
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.MapEventsOverlay
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import kotlin.math.roundToInt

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
        return "$baseUrl$z/$y/$x"
    }
}

private fun createDotMarker(context: Context, fillColor: Int, haloColor: Int): BitmapDrawable {
    val size = (34 * context.resources.displayMetrics.density).toInt().coerceAtLeast(64)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val cx = size / 2f
    val cy = size / 2f

    val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = haloColor }
    val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = fillColor }

    canvas.drawCircle(cx, cy, size * 0.44f, haloPaint)
    canvas.drawCircle(cx, cy, size * 0.27f, borderPaint)
    canvas.drawCircle(cx, cy, size * 0.19f, fillPaint)
    return BitmapDrawable(context.resources, bmp)
}

private fun createNavigationArrow(context: Context, headingDeg: Float): BitmapDrawable {
    val size = (44 * context.resources.displayMetrics.density).toInt().coerceAtLeast(88)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val cx = size / 2f
    val cy = size / 2f

    val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(65, 37, 99, 235) }
    val discPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
    val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#DBEAFE")
        style = Paint.Style.STROKE
        strokeWidth = size * 0.05f
    }

    canvas.drawCircle(cx, cy, size * 0.44f, shadowPaint)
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
    recenterTrigger: Int,
    modifier: Modifier = Modifier,
    onTapMap: (LatLngPoint) -> Unit
) {
    val context = LocalContext.current
    val mapView = remember {
        Configuration.getInstance().userAgentValue = "WristNavigation-RW5Active/1.0"
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            isTilesScaledToDpi = true
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            controller.setZoom(15.5)
            controller.setCenter(GeoPoint(origin.lat, origin.lng))
        }
    }

    val originDrawable = remember {
        createDotMarker(
            context,
            Color.parseColor("#10B981"),
            Color.argb(65, 16, 185, 129)
        )
    }
    val destDrawable = remember {
        createDotMarker(
            context,
            Color.parseColor("#EF4444"),
            Color.argb(65, 239, 68, 68)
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
            val desiredSource = if (useSatellite) EsriSatelliteSource else TileSourceFactory.MAPNIK
            if (map.tileProvider.tileSource.name() != desiredSource.name()) {
                map.setTileSource(desiredSource)
            }

            map.overlays.clear()

            map.overlays.add(MapEventsOverlay(object : MapEventsReceiver {
                override fun singleTapConfirmedHelper(p: GeoPoint): Boolean {
                    onTapMap(LatLngPoint(p.latitude, p.longitude))
                    return true
                }

                override fun longPressHelper(p: GeoPoint): Boolean = false
            }))

            // Garis rute dengan efek glow biru seperti G Navigation
            route?.let { r ->
                if (r.geometry.size >= 2) {
                    val geoPoints = r.geometry.map { GeoPoint(it.lat, it.lng) }
                    val glowLine = Polyline().apply {
                        outlinePaint.color = Color.argb(72, 14, 165, 233)
                        outlinePaint.strokeWidth = 24f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                        setPoints(geoPoints)
                    }
                    val coreLine = Polyline().apply {
                        outlinePaint.color = Color.parseColor("#2563EB")
                        outlinePaint.strokeWidth = 11f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                        setPoints(geoPoints)
                    }
                    map.overlays.add(glowLine)
                    map.overlays.add(coreLine)

                    val key = "${r.totalDistanceMeters}-${r.geometry.first().lat}-${r.geometry.last().lat}"
                    if (!isNavigating && key != lastRouteKey[0]) {
                        lastRouteKey[0] = key
                        val box = BoundingBox.fromGeoPoints(geoPoints)
                        map.post {
                            try {
                                map.zoomToBoundingBox(box, true, 120)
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
