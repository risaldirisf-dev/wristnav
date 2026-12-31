package id.wristnav.rw5active.ui.screens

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
