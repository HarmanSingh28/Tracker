package com.odyssey.tracker

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * OdysseyCadenceNotificationWorker
 *
 * Runs outside the app at every XX:57 (3 minutes before the next hour starts).
 * - Reads the next hour's task from latest_schedule_json.
 * - If the upcoming hour is Sleep or Rest, silently skips the notification.
 * - Announces a TASK once: if the upcoming hour is a continuation of a task
 *   that started earlier (payload `blockStartHour`), it stays silent — one
 *   notification per upcoming hour, never one per hour of a long task
 *   (owner 2026-10-29).
 * - Otherwise, dispatches a high-priority heads-up notification with:
 *     1. "Roger that" action button -> Dismisses the notification.
 *     2. "Update Task" action button (and card tap) -> Opens the app directly
 *        to that hour's edit pop-up (identical to the 3-dots modal in planner).
 */
@SuppressLint("NewApi")
class OdysseyCadenceNotificationWorker : BroadcastReceiver() {

    companion object {
        const val TAG = "OdysseyCadenceWorker"
        const val ALARM_ACTION = "com.odyssey.tracker.ACTION_CADENCE_NOTIFICATION"
        const val CHANNEL_ID = "odyssey_cadence_channel"
        const val NOTIFICATION_ID = 5757
        private const val REQUEST_CODE = 5701

        fun ensureNotificationChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Hourly Cadence & Task Reminders",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Notifies you at XX:57 about your upcoming hour block"
                    enableLights(true)
                    lightColor = Color.CYAN
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 150, 100, 150)
                }
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                manager?.createNotificationChannel(channel)
            }
        }

        fun scheduleNextCadenceNotification(context: Context) {
            val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
            // Respect the user's explicit choice; default to enabled for existing installs.
            if (!prefs.getBoolean("cadence_notifications_enabled", true)) {
                Log.d(TAG, "Cadence notifications disabled by user - not arming")
                return
            }
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, OdysseyCadenceNotificationWorker::class.java).apply {
                action = ALARM_ACTION
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val cal = Calendar.getInstance().apply {
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                if (get(Calendar.MINUTE) >= 57) {
                    add(Calendar.HOUR_OF_DAY, 1)
                }
                set(Calendar.MINUTE, 57)
            }

            // Guard against edge cases where target time might already have elapsed in this minute
            if (cal.timeInMillis <= System.currentTimeMillis() + 2000) {
                cal.add(Calendar.HOUR_OF_DAY, 1)
            }

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        cal.timeInMillis,
                        pendingIntent
                    )
                } else {
                    alarmManager.set(
                        AlarmManager.RTC_WAKEUP,
                        cal.timeInMillis,
                        pendingIntent
                    )
                }

                prefs.edit()
                    .putBoolean("cadence_notifications_enabled", true)
                    .apply()

                Log.d(TAG, "Next cadence notification scheduled for: ${cal.time}")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to schedule cadence notification: ${e.message}", e)
            }
        }

        fun dispatchCadenceNotificationNow(context: Context, forceTest: Boolean = false) {
            ensureNotificationChannel(context)
            Thread {
                try {
                    val worker = OdysseyCadenceNotificationWorker()
                    worker.processAndDispatchNotification(context, forceTest)
                    Log.d(TAG, "Immediate cadence notification dispatched (forceTest=$forceTest)")
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to dispatch immediate cadence notification: ${e.message}", e)
                }
            }.start()
        }

        fun cancelCadenceNotification(context: Context) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, OdysseyCadenceNotificationWorker::class.java).apply {
                action = ALARM_ACTION
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                REQUEST_CODE,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.cancel(pendingIntent)

            context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
                .edit()
                .putBoolean("cadence_notifications_enabled", false)
                .apply()

            Log.d(TAG, "Cancelled cadence notification alarm.")
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        Log.d(TAG, "XX:57 Cadence notification alarm received! Evaluating upcoming hour...")

        val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("cadence_notifications_enabled", true)) {
            Log.d(TAG, "Cadence notifications disabled - dropping trigger")
            return
        }

        ensureNotificationChannel(context)

        val pendingResult = goAsync()
        Thread {
            try {
                processAndDispatchNotification(context, forceTest = false)
            } catch (e: Exception) {
                Log.e(TAG, "Error in cadence notification: ${e.message}", e)
            } finally {
                scheduleNextCadenceNotification(context)
                pendingResult.finish()
            }
        }.start()
    }

    private fun processAndDispatchNotification(context: Context, forceTest: Boolean = false) {
        val now = Calendar.getInstance()
        val currentH = now.get(Calendar.HOUR_OF_DAY)
        val nextHour = (currentH + 1) % 24
        val nextHourEnd = (nextHour + 1) % 24

        // If it's 23:57, the upcoming hour (00:00) belongs to tomorrow's date!
        val targetCal = Calendar.getInstance()
        if (currentH == 23) {
            targetCal.add(Calendar.DAY_OF_YEAR, 1)
        }
        val targetDateStr = java.text.SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(targetCal.time)

        val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)

        // 1. Try date-specific schedule first, fallback to latest_schedule_json ONLY if date matches target date
        var rawJson: String? = prefs.getString("schedule_json_$targetDateStr", null)
        if (rawJson.isNullOrBlank()) {
            val fallbackJson = prefs.getString("latest_schedule_json", null)
            if (!fallbackJson.isNullOrBlank()) {
                try {
                    val fallbackObj = JSONObject(fallbackJson)
                    val savedDateStr = fallbackObj.optString("dateStr", "")
                    if (savedDateStr == targetDateStr || (savedDateStr.isEmpty() && currentH != 23)) {
                        rawJson = fallbackJson
                    } else {
                        Log.d(TAG, "latest_schedule_json has date '$savedDateStr' which does not match target date '$targetDateStr'. Skipping stale schedule.")
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Error checking fallback JSON date: ${e.message}")
                }
            }
        }

        var blockTitle = ""
        var blockCategory = ""
        var blockTag = ""
        var hasBlock = false
        var blockStartHour = -1

        if (!rawJson.isNullOrBlank()) {
            try {
                val json = JSONObject(rawJson)
                val blocksArr = json.optJSONArray("blocks")
                if (blocksArr != null) {
                    for (i in 0 until blocksArr.length()) {
                        val b = blocksArr.getJSONObject(i)
                        val startHour = b.optInt("startHour", -1)
                        val endHour = b.optInt("endHour", -1)
                        val sTime = b.optString("startTime", "")

                        val parsedStartH = if (startHour >= 0) startHour else parseHourString(sTime)
                        val parsedEndH = if (endHour >= 0) endHour else (parsedStartH + 1)

                        if (nextHour in parsedStartH until parsedEndH) {
                            blockTitle = b.optString("title", "").trim()
                            blockCategory = b.optString("category", "").trim().lowercase(Locale.ROOT)
                            blockTag = b.optString("tag", "").trim().lowercase(Locale.ROOT)
                            // The original block's first hour, when the payload
                            // carries it. -1 for older payloads / unscheduled hours.
                            blockStartHour = b.optInt("blockStartHour", -1)
                            hasBlock = true
                            break
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Could not parse schedule JSON: ${e.message}")
            }
        }

        // 1. SLEEP & REST EXCLUSION CHECK
        // If the upcoming hour is marked as Sleep or Rest, skip notification completely (unless forceTest)
        if (!forceTest && isSleepOrRest(blockTitle, blockCategory, blockTag)) {
            Log.d(TAG, "Hour $nextHour is Sleep/Rest ('$blockTitle', cat: '$blockCategory'). Skipping notification.")
            return
        }

        // 1b. ONE PING PER TASK (owner 2026-10-29).
        // A task longer than one hour is expanded into one payload entry per
        // hour, so hour 15 of a 14:00-16:00 block is the same task that hour 14
        // already announced at 13:57. Announce a task once, at its first hour,
        // and stay silent on its continuation hours. A payload without
        // blockStartHour (-1) keeps the old per-hour behaviour.
        if (!forceTest && hasBlock && blockStartHour >= 0 && nextHour != blockStartHour) {
            Log.d(TAG, "Hour $nextHour continues the task that started at $blockStartHour ('$blockTitle'); already announced. Skipping.")
            return
        }

        // 2. BUILD NOTIFICATION STRINGS
        val startFormatted = String.format(Locale.getDefault(), "%02d:00", nextHour)
        val endFormatted = String.format(Locale.getDefault(), "%02d:00", nextHourEnd)
        val hourRangeStr = "$startFormatted - $endFormatted"

        val notifTitle = if (forceTest) "Odyssey Test • Next Hour $hourRangeStr" else "Next Hour • $hourRangeStr"
        val notifBody = if (hasBlock && blockTitle.isNotBlank()) {
            "Upcoming: $blockTitle"
        } else {
            "Unplanned block — Tap to set your task."
        }

        // 3. PENDING INTENT: "Roger that" (Dismiss)
        val rogerIntent = Intent(context, OdysseyNotificationActionReceiver::class.java).apply {
            action = OdysseyNotificationActionReceiver.ACTION_ROGER_THAT
            putExtra(OdysseyNotificationActionReceiver.EXTRA_NOTIFICATION_ID, NOTIFICATION_ID)
        }
        val rogerPendingIntent = PendingIntent.getBroadcast(
            context,
            NOTIFICATION_ID + 1,
            rogerIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // 4. PENDING INTENT: "Update Task" / Tap Card (Opens App & Launches Hour Edit Modal)
        val updateTaskIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(MainActivity.EXTRA_OPEN_HOUR_EDIT, nextHour)
        }
        val updateTaskPendingIntent = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID + 2,
            updateTaskIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // 5. DISPATCH NOTIFICATION
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(notifTitle)
            .setContentText(notifBody)
            .setStyle(NotificationCompat.BigTextStyle().bigText(notifBody))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(updateTaskPendingIntent) // Tapping card opens the hour edit modal
            .addAction(0, "Roger that", rogerPendingIntent) // Roger that dismisses
            .addAction(0, "Update Task", updateTaskPendingIntent) // Update Task button opens modal

        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build())
            Log.d(TAG, "Dispatched XX:57 notification for hour $nextHour ('$blockTitle', forceTest=$forceTest)")
        } catch (e: SecurityException) {
            Log.w(TAG, "POST_NOTIFICATIONS permission not granted: ${e.message}")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to post notification: ${e.message}", e)
        }
    }

    private fun isSleepOrRest(title: String, category: String, tag: String): Boolean {
        val t = title.lowercase(Locale.ROOT)
        val c = category.lowercase(Locale.ROOT)
        val tg = tag.lowercase(Locale.ROOT)

        if (c == "sleep" || c == "rest") return true
        if (tg.contains("sleep") || tg.contains("rest")) return true
        if (t == "sleep" || t == "rest" || t.contains("sleep") || t.contains("rest") || t.contains("nap")) return true

        return false
    }

    private fun parseHourString(timeStr: String): Int {
        if (timeStr.isBlank()) return 0
        return try {
            val parts = timeStr.split(":")
            parts[0].trim().toInt()
        } catch (e: Exception) {
            0
        }
    }
}
