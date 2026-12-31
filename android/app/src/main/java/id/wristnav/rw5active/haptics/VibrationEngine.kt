package id.wristnav.rw5active.haptics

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
                val key = "$stepIndex-${rule.distanceMeters}"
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
