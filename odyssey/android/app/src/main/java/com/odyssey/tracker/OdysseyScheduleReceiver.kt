package com.odyssey.tracker

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/**
 * P8F-17 Block Schedule: weekly schedules (days + start time + duration)
 * synced from the web layer. Each enabled schedule arms an exact alarm
 * (inexact fallback when the grant is missing); when it fires, this
 * receiver starts a single-segment Timer focus session through the native
 * timer service, so enforcement runs while Odyssey is closed. Schedules
 * re-arm on sync, launch, and boot. If a session is already running the
 * trigger is skipped ( schedules never stack sessions).
 */
class OdysseyScheduleReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val appContext = context.applicationContext
        try {
            val id = intent?.getStringExtra(EXTRA_ID) ?: return
            val schedule = loadSchedules(appContext).firstOrNull { it.id == id } ?: return
            if (!schedule.enabled) return
            if (isSessionRunning(appContext)) {
                Log.d(TAG, "schedule ${schedule.id} skipped: session already running")
            } else {
                val now = System.currentTimeMillis()
                val durationMs = schedule.durationMin.coerceAtLeast(1) * 60_000L
                val started = OdysseyFocusTimerService.start(
                    appContext,
                    now + durationMs,
                    durationMs,
                    "timer",
                    now,
                    phase = "focus",
                    segmentIndex = 0,
                    focusMin = schedule.durationMin,
                    breakMin = 0,
                    breakCount = 0,
                    plannedMs = durationMs,
                    bankedThrough = now,
                    bankedSegment = -1,
                )
                Log.d(TAG, "schedule ${schedule.id} fired, session started=$started")
            }
            scheduleAll(appContext)
        } catch (e: Exception) {
            Log.w(TAG, "schedule receive failed: ${e.message}")
        }
    }

    companion object {
        private const val TAG = "FocusSchedule"
        const val ACTION = "com.odyssey.tracker.ACTION_FOCUS_SCHEDULE"
        private const val EXTRA_ID = "schedule_id"
        private const val PREFS = "odyssey_prefs"
        const val KEY_SCHEDULES = "focus_schedules_json"
        private const val REQUEST_BASE = 4300

        data class Sched(
            val id: String,
            val days: Set<Int>,
            val startMinute: Int,
            val durationMin: Int,
            val enabled: Boolean,
        )

        fun loadSchedules(context: Context): List<Sched> {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(KEY_SCHEDULES, null) ?: return emptyList()
            return try {
                val arr = JSONArray(raw)
                val out = mutableListOf<Sched>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").takeIf { it.isNotEmpty() } ?: continue
                    val daysArr = o.optJSONArray("days") ?: JSONArray()
                    val days = mutableSetOf<Int>()
                    for (j in 0 until daysArr.length()) {
                        val d = daysArr.optInt(j, 0)
                        if (d in 1..7) days.add(d)
                    }
                    out.add(
                        Sched(
                            id = id,
                            days = days,
                            startMinute = o.optInt("startMinute", -1).coerceIn(0, 23 * 60 + 59),
                            durationMin = o.optInt("durationMin", 25).coerceAtLeast(1),
                            enabled = o.optBoolean("enabled", true),
                        )
                    )
                }
                out
            } catch (_: Exception) {
                emptyList()
            }
        }

        /** Next trigger strictly after [now] for a schedule, or null when no day matches. */
        fun nextTriggerMs(sched: Sched, now: Long): Long? {
            if (sched.days.isEmpty()) return null
            val base = Calendar.getInstance().apply { timeInMillis = now }
            for (offset in 0..7) {
                val cal = base.clone() as Calendar
                cal.add(Calendar.DAY_OF_YEAR, offset)
                val dowSun1 = cal.get(Calendar.DAY_OF_WEEK)
                val monBased = (dowSun1 + 5) % 7 + 1
                if (monBased !in sched.days) continue
                cal.set(Calendar.HOUR_OF_DAY, sched.startMinute / 60)
                cal.set(Calendar.MINUTE, sched.startMinute % 60)
                cal.set(Calendar.SECOND, 0)
                cal.set(Calendar.MILLISECOND, 0)
                val trigger = cal.timeInMillis
                if (trigger > now) return trigger
            }
            return null
        }

        fun scheduleAll(context: Context) {
            try {
                val alarmManager = context.getSystemService(Context.ALARM_SERVICE)
                    as? AlarmManager ?: return
                val now = System.currentTimeMillis()
                for (sched in loadSchedules(context)) {
                    val pendingIntent = pendingIntentFor(context, sched.id)
                    if (!sched.enabled) {
                        alarmManager.cancel(pendingIntent)
                        continue
                    }
                    val trigger = nextTriggerMs(sched, now) ?: continue
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                        !alarmManager.canScheduleExactAlarms()
                    ) {
                        alarmManager.setAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, trigger, pendingIntent
                        )
                    } else {
                        alarmManager.setExactAndAllowWhileIdle(
                            AlarmManager.RTC_WAKEUP, trigger, pendingIntent
                        )
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "scheduleAll failed: ${e.message}")
            }
        }

        private fun pendingIntentFor(context: Context, id: String): PendingIntent {
            val intent = Intent(context, OdysseyScheduleReceiver::class.java)
                .setAction(ACTION)
                .putExtra(EXTRA_ID, id)
            return PendingIntent.getBroadcast(
                context,
                REQUEST_BASE + (id.hashCode() and 0xFFFF),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun isSessionRunning(context: Context): Boolean {
            val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (!p.getBoolean("focus_session_running", false)) return false
            if (p.getString("focus_session_mode", "timer") == "stopwatch") return true
            return p.getLong("focus_session_end_at", 0L) > System.currentTimeMillis()
        }
    }
}
