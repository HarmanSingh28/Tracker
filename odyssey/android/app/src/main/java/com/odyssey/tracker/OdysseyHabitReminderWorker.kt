package com.odyssey.tracker

import android.annotation.SuppressLint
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
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * HD6/HD9: one alarm per habit with a fixed time and a reason to alert - an
 * explicit reminder (HD6), or a planned time missed yesterday (HD9).
 *
 * The web owns the rules (planned today, done today, missed yesterday) and
 * sends the answers in the schedule payload. This receiver only checks that the
 * stored answer is still the one the alarm was armed for, then posts a single
 * notification - the two features never stack. No polling, nothing idle.
 */
@SuppressLint("NewApi")
class OdysseyHabitReminderWorker : BroadcastReceiver() {

    companion object {
        const val TAG = "OdysseyHabitReminder"
        const val ACTION = "com.odyssey.tracker.ACTION_HABIT_REMINDER"
        const val CHANNEL_ID = "odyssey_habit_reminder_channel"
        const val EXTRA_HABIT_ID = "habitId"
        const val EXTRA_REMINDER_TIME = "reminderTime"
        const val EXTRA_SLOT = "slot"
        private const val PREF_SLOTS = "habit_reminder_slots"
        private const val REQUEST_BASE = 6200
        private const val NOTIFICATION_BASE = 6200
        private const val QUIET_START = 23
        private const val QUIET_END = 6
        private val TIME_FORMAT = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Habit Reminders",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "One alert at a time you chose for a habit"
                }
                (context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager)
                    ?.createNotificationChannel(channel)
            }
        }

        /** Replaces the whole alarm set from the latest synced schedule. */
        fun armHabitReminders(context: Context) {
            val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
            // The existing notifications switch is the off switch for every alert.
            if (!prefs.getBoolean("cadence_notifications_enabled", true)) {
                cancelHabitReminders(context)
                return
            }

            val due = mutableListOf<Pair<String, String>>()
            val raw = prefs.getString("latest_schedule_json", null)
            val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
            if (!raw.isNullOrBlank()) {
                try {
                    val json = JSONObject(raw)
                    if (json.optString("dateStr", "") == today) {
                        val habits = json.optJSONArray("habits")
                        if (habits != null) {
                            for (i in 0 until habits.length()) {
                                val habit = habits.getJSONObject(i)
                                val explicitReminder = habit.optString("reminderTime", "").trim()
                                val time = habit.optString("nudgeTime", "").trim()
                                val match = TIME_FORMAT.matchEntire(time) ?: continue
                                // HD9: without an explicit reminder time, only a
                                // habit with a fixed plan time that was missed
                                // yesterday earns the "don't miss twice" nudge.
                                if (explicitReminder.isEmpty() &&
                                    !habit.optBoolean("missedYesterday", false)) continue
                                val hour = match.groupValues[1].toInt()
                                // Quiet hours: never arm an alert that would be dropped anyway.
                                if (hour >= QUIET_START || hour < QUIET_END) continue
                                if (!habit.optBoolean("scheduledToday", false)) continue
                                if (habit.optBoolean("completedToday", true)) continue
                                due.add(Pair(habit.optString("id", ""), time))
                            }
                        }
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Could not read habit reminders from schedule: ${e.message}")
                }
            }

            cancelHabitReminders(context)
            val alarms = due.filter { it.first.isNotBlank() }.sortedBy { it.first }
            if (alarms.isEmpty()) return

            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            alarms.forEachIndexed { slot, entry ->
                val parts = entry.second.split(":")
                val cal = Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, parts[0].toInt())
                    set(Calendar.MINUTE, parts[1].toInt())
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                if (cal.timeInMillis <= System.currentTimeMillis() + 2000) {
                    cal.add(Calendar.DAY_OF_YEAR, 1)
                }
                val intent = Intent(context, OdysseyHabitReminderWorker::class.java).apply {
                    action = ACTION
                    putExtra(EXTRA_HABIT_ID, entry.first)
                    putExtra(EXTRA_REMINDER_TIME, entry.second)
                    putExtra(EXTRA_SLOT, slot)
                }
                val pending = PendingIntent.getBroadcast(
                    context,
                    REQUEST_BASE + slot,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                try {
                    alarmManager.setWindow(
                        AlarmManager.RTC_WAKEUP,
                        cal.timeInMillis,
                        10 * 60 * 1000L,
                        pending
                    )
                } catch (e: Exception) {
                    Log.w(TAG, "Could not arm habit reminder for ${entry.first}: ${e.message}")
                }
            }
            prefs.edit().putInt(PREF_SLOTS, alarms.size).apply()
            Log.d(TAG, "Armed ${alarms.size} habit reminder(s)")
        }

        fun cancelHabitReminders(context: Context) {
            val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
            val slots = prefs.getInt(PREF_SLOTS, 0)
            if (slots == 0) return
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            for (slot in 0 until slots) {
                val intent = Intent(context, OdysseyHabitReminderWorker::class.java).apply {
                    action = ACTION
                }
                val pending = PendingIntent.getBroadcast(
                    context,
                    REQUEST_BASE + slot,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                alarmManager.cancel(pending)
            }
            prefs.edit().putInt(PREF_SLOTS, 0).apply()
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            armHabitReminders(context)
            // Gatekeeper: after reboot the watcher must be the one to set the
            // Accessibility component's initial state (off for payment/
            // launchpad foreground, on otherwise) before any app checks it.
            val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
            if (prefs.getBoolean("reels_counting_enabled", false)) {
                OdysseyFallbackReelService.start(context)
            }
            return
        }

        val habitId = intent.getStringExtra(EXTRA_HABIT_ID) ?: return
        val reminderTime = intent.getStringExtra(EXTRA_REMINDER_TIME) ?: return
        val slot = intent.getIntExtra(EXTRA_SLOT, -1)
        if (slot < 0) return

        val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("cadence_notifications_enabled", true)) return
        val now = Calendar.getInstance()
        val hour = now.get(Calendar.HOUR_OF_DAY)
        if (hour >= QUIET_START || hour < QUIET_END) {
            armHabitReminders(context)
            return
        }

        val pendingResult = goAsync()
        Thread {
            try {
                val raw = prefs.getString("latest_schedule_json", null)
                val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
                var habitName = ""
                var stillDue = false
                var missedYesterday = false
                if (!raw.isNullOrBlank()) {
                    val json = JSONObject(raw)
                    // A schedule from a previous day cannot answer today's question.
                    if (json.optString("dateStr", "") == today) {
                        val habits = json.optJSONArray("habits")
                        if (habits != null) {
                            for (i in 0 until habits.length()) {
                                val habit = habits.getJSONObject(i)
                                if (habit.optString("id", "") != habitId) continue
                                habitName = habit.optString("name", "").ifBlank { "a habit" }
                                stillDue = habit.optString("nudgeTime", "") == reminderTime &&
                                    habit.optBoolean("scheduledToday", false) &&
                                    !habit.optBoolean("completedToday", true)
                                missedYesterday = habit.optBoolean("missedYesterday", false)
                                break
                            }
                        }
                    }
                }

                if (stillDue) {
                    // One alarm, one notification. A missed yesterday only
                    // changes the wording; it never stacks a second alert.
                    postNotification(context, slot, habitName, missedYesterday)
                } else {
                    Log.d(TAG, "Reminder for $habitId is no longer due; skipping")
                }
                // Re-arm from the freshest payload so the next day gets its own alarm.
                armHabitReminders(context)
            } catch (e: Exception) {
                Log.w(TAG, "Habit reminder check failed: ${e.message}")
            } finally {
                pendingResult.finish()
            }
        }.start()
    }

    private fun postNotification(context: Context, slot: Int, habitName: String, missedYesterday: Boolean) {
        ensureChannel(context)
        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val openPending = PendingIntent.getActivity(
            context,
            REQUEST_BASE + 1000 + slot,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val body = if (missedYesterday) {
            "$habitName was due yesterday. One missed day is fine - give it another go today."
        } else {
            "Time for $habitName. Open Odyssey when you're ready."
        }
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(if (missedYesterday) "Don't miss twice" else "Habit reminder")
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openPending)
        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_BASE + slot, builder.build())
            Log.d(TAG, "Posted habit reminder for $habitName")
        } catch (e: SecurityException) {
            Log.w(TAG, "POST_NOTIFICATIONS permission not granted: ${e.message}")
        }
    }
}
