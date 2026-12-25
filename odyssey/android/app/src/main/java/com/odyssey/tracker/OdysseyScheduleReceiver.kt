package com.odyssey.tracker

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/**
 * P8F-17 Block Schedule (tap-to-start): weekly schedules (days + start
 * time + pre-selected session type/config) synced from the web layer.
 * Each enabled schedule arms an exact alarm (inexact fallback when the
 * grant is missing). When the alarm fires it does NOT start a session by
 * itself: it posts a notification, and only tapping that notification
 * starts the pre-selected Timer/Pomodoro/Stopwatch session through the
 * native timer service. Schedules re-arm on sync, launch, and boot. A
 * trigger that finds a session already running is skipped silently.
 */
class OdysseyScheduleReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val appContext = context.applicationContext
        try {
            val id = intent?.getStringExtra(EXTRA_ID) ?: return
            val schedule = loadSchedules(appContext).firstOrNull { it.id == id } ?: return
            if (!schedule.enabled) return
            when (intent.action) {
                ACTION_START -> startFromNotification(appContext, schedule)
                else -> {
                    if (!isSessionRunning(appContext)) {
                        postStartNotification(appContext, schedule)
                    } else {
                        Log.d(TAG, "schedule ${schedule.id} skipped: session already running")
                    }
                    scheduleAll(appContext)
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "schedule receive failed: ${e.message}")
        }
    }

    private fun startFromNotification(context: Context, schedule: Sched) {
        // The tap itself dismisses the alert (auto-cancel), but cancel here
        // too so programmatic starts never leave a stale prompt.
        try {
            NotificationManagerCompat.from(context).cancel(START_NOTIFICATION_ID)
        } catch (_: Exception) {
        }
        if (isSessionRunning(context)) {
            Log.d(TAG, "schedule ${schedule.id} tap ignored: session already running")
            return
        }
        val now = System.currentTimeMillis()
        val started = when (schedule.mode) {
            "stopwatch" -> OdysseyFocusTimerService.start(
                context, 0L, 0L, "stopwatch", now
            )
            "pomodoro" -> {
                val planned = schedule.focusMin.coerceAtLeast(1) * 60_000L
                OdysseyFocusTimerService.start(
                    context, now + planned, planned, "pomodoro", now,
                    phase = "focus", segmentIndex = 0,
                    focusMin = schedule.focusMin, breakMin = schedule.breakMin,
                    breakCount = schedule.breakCount, plannedMs = planned,
                    bankedThrough = now, bankedSegment = -1,
                )
            }
            else -> {
                val planned = schedule.focusMin.coerceAtLeast(1) * 60_000L
                OdysseyFocusTimerService.start(
                    context, now + planned, planned, "timer", now,
                    phase = "focus", segmentIndex = 0,
                    focusMin = schedule.focusMin, breakMin = schedule.breakMin,
                    breakCount = schedule.breakCount, plannedMs = planned,
                    bankedThrough = now, bankedSegment = -1,
                )
            }
        }
        Log.d(TAG, "schedule ${schedule.id} tap start (${schedule.mode}) = $started")
    }

    private fun postStartNotification(context: Context, schedule: Sched) {
        ensureScheduleChannel(context)
        val label = when (schedule.mode) {
            "pomodoro" -> "Tap to start your Pomodoro (${schedule.focusMin}m focus)"
            "stopwatch" -> "Tap to start your Stopwatch session"
            else -> "Tap to start your Timer (${schedule.focusMin}m)"
        }
        val startIntent = Intent(context, OdysseyScheduleReceiver::class.java)
            .setAction(ACTION_START)
            .putExtra(EXTRA_ID, schedule.id)
        val contentIntent = PendingIntent.getBroadcast(
            context,
            START_REQUEST_BASE + (schedule.id.hashCode() and 0xFFFF),
            startIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification =
            NotificationCompat.Builder(context, SCHEDULE_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Scheduled focus time")
                .setContentText(label)
                .setContentIntent(contentIntent)
                .setAutoCancel(true)
                // Own group key + own default-importance channel: keeps this
                // prompt a standalone one-tap row instead of being bundled
                // with the silent watcher/screen-time notifications, where
                // tapping the summary only expands the bundle or opens the
                // app. Default importance stays silent (no heads-up/sound).
                .setGroup("odyssey_focus_schedule_start")
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                // Direct action for when the system bundles this prompt with
                // other Odyssey notifications (tapping a bundle row then
                // only expands it): expanding shows this button, one tap
                // starts the session.
                .addAction(0, "Start session", contentIntent)
                .build()
        NotificationManagerCompat.from(context).notify(START_NOTIFICATION_ID, notification)
        Log.d(TAG, "schedule ${schedule.id} notification posted (${schedule.mode})")
    }

    companion object {
        private const val TAG = "FocusSchedule"
        const val ACTION = "com.odyssey.tracker.ACTION_FOCUS_SCHEDULE"
        const val ACTION_START = "com.odyssey.tracker.ACTION_FOCUS_SCHEDULE_START"
        private const val EXTRA_ID = "schedule_id"
        private const val PREFS = "odyssey_prefs"
        const val KEY_SCHEDULES = "focus_schedules_json"
        private const val REQUEST_BASE = 4300
        private const val START_REQUEST_BASE = 4400
        private const val START_NOTIFICATION_ID = 4105
        const val SCHEDULE_CHANNEL_ID = "odyssey_schedule_start_channel"

        fun ensureScheduleChannel(context: Context) {
            val manager =
                context.getSystemService(Context.NOTIFICATION_SERVICE)
                    as? NotificationManager ?: return
            if (manager.getNotificationChannel(SCHEDULE_CHANNEL_ID) != null) return
            val channel =
                NotificationChannel(
                    SCHEDULE_CHANNEL_ID,
                    "Scheduled focus",
                    NotificationManager.IMPORTANCE_DEFAULT,
                )
            channel.description = "Tap to start a scheduled focus session"
            channel.setSound(null, null)
            channel.enableVibration(false)
            manager.createNotificationChannel(channel)
        }

        data class Sched(
            val id: String,
            val days: Set<Int>,
            val startMinute: Int,
            val durationMin: Int,
            val mode: String,
            val focusMin: Int,
            val breakMin: Int,
            val breakCount: Int,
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
                    val legacyDuration = o.optInt("durationMin", 25).coerceAtLeast(1)
                    val modeRaw = o.optString("mode", "timer")
                    val mode = if (modeRaw == "pomodoro" || modeRaw == "stopwatch") modeRaw else "timer"
                    out.add(
                        Sched(
                            id = id,
                            days = days,
                            startMinute = o.optInt("startMinute", -1).coerceIn(0, 23 * 60 + 59),
                            durationMin = legacyDuration,
                            mode = mode,
                            focusMin = o.optInt("focusMin", legacyDuration).coerceAtLeast(1),
                            breakMin = o.optInt("breakMin", if (mode == "pomodoro") 5 else 10)
                                .coerceAtLeast(0),
                            breakCount = o.optInt("breakCount", 0).coerceAtLeast(0),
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

        @Synchronized
        fun replaceSchedules(context: Context, json: String) {
            val incoming = JSONArray(json)
            val ids = (0 until incoming.length()).map { incoming.getJSONObject(it).getString("id") }.toSet()
            val removed = loadSchedules(context).filter { it.id !in ids }
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putString(KEY_SCHEDULES, json).apply()
            val alarms = context.getSystemService(AlarmManager::class.java)
            for (old in removed) {
                alarms?.cancel(pendingIntentFor(context, old.id))
            }
            scheduleAll(context)
        }

        @Synchronized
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
                    val trigger = nextTriggerMs(sched, now)
                    if (trigger == null) {
                        alarmManager.cancel(pendingIntent)
                        continue
                    }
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
            if (p.getBoolean("focus_session_paused", false)) return true
            if (p.getString("focus_session_mode", "timer") == "stopwatch") return true
            return p.getLong("focus_session_end_at", 0L) > System.currentTimeMillis()
        }
    }

}
