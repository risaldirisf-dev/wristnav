package id.wristnav.rw5active.routing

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
            Pattern.compile("!3d(-?\\d+\\.\\d+)!4d(-?\\d+\\.\\d+)"),
            Pattern.compile("@(-?\\d+\\.\\d+),\\s*(-?\\d+\\.\\d+)"),
            Pattern.compile("(?:[?&](?:q|ll|query|center)=|geo:)(-?\\d+\\.\\d+)(?:,|%2C)\\s*(-?\\d+\\.\\d+)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("^(-?\\d{1,2}\\.\\d{3,})\\s*[,\\s]\\s*(-?\\d{1,3}\\.\\d{3,})$")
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
            val url = "https://nominatim.openstreetmap.org/search?format=jsonv2&q=$encoded" +
                "&countrycodes=id&limit=6&addressdetails=1&accept-language=id"
            val req = Request.Builder()
                .url(url)
                .header("User-Agent", "WristNavigation-RW5Active/1.0 (Android)")
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    return@withContext Result.failure(IllegalStateException("Nominatim HTTP ${res.code}"))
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
            name = "Titik (${String.format("%.6f", lat)}, ${String.format("%.6f", lng)})",
            displayName = "Koordinat GPS presisi",
            point = LatLngPoint(lat, lng)
        )
        try {
            val url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=$lat&lon=$lng&zoom=18&addressdetails=1&accept-language=id"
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
                val roadLabel = if (road.isNotBlank() && house.isNotBlank()) "$road No.$house" else road
                val shortName = obj.optString("name").ifBlank {
                    when {
                        roadLabel.isNotBlank() && area.isNotBlank() -> "$roadLabel, $area"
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
            val coords = "${origin.lng},${origin.lat};${destination.lng},${destination.lat}"
            val url = "https://router.project-osrm.org/route/v1/${mode.osrmProfile}/$coords" +
                "?overview=full&geometries=geojson&steps=true&alternatives=true"

            val request = Request.Builder()
                .url(url)
                .header("User-Agent", "WristNavigation-RW5Active/1.0 (Android)")
                .build()

            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext Result.failure(IllegalStateException("HTTP ${response.code}"))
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
                                    instruction = "${maneuver.label} ke $street",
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
                            label = if (rIdx == 0) "Rute Utama" else "Alternatif $rIdx",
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
