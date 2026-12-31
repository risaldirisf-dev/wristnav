package id.wristnav.rw5active.ui.screens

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
                            text = "7 menit · 2.4 km · $etaText",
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
                            Text("$speedText", color = Color.White, fontSize = 9.5.sp, fontWeight = FontWeight.ExtraBold)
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
                            Text("$speedText km/j", color = Color(0xFF93C5FD), fontSize = 9.sp, fontWeight = FontWeight.Bold)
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
