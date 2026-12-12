package com.odyssey.tracker

import android.app.AppOpsManager
import android.app.DownloadManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Process
import android.util.Log
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Native bridge exposed to the WebView as `window.OdysseyAndroid` / `window.Android`.
 *
 * Wallpaper functionality has been removed; this now exposes schedule sync,
 * cadence notifications, and app update helpers.
 */
class OdysseyWallpaperBridge(
    private val context: Context,
    private val activity: MainActivity? = null
) {

    private val prefs = context.getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)

    @JavascriptInterface
    fun syncSchedule(scheduleJson: String): Boolean {
        return try {
            val obj = JSONObject(scheduleJson)
            val dateStr = obj.optString("dateStr", "")
            val todayDateStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(java.util.Date())

            val editor = prefs.edit()
            if (dateStr.isNotBlank()) {
                editor.putString("schedule_json_$dateStr", scheduleJson)
            }
            if (dateStr.isBlank() || dateStr == todayDateStr) {
                editor.putString("latest_schedule_json", scheduleJson)
            }
            val success = editor.commit()

            if (success) {
                try {
                    OdysseyCadenceNotificationWorker.scheduleNextCadenceNotification(context)
                    OdysseyHabitReminderWorker.armHabitReminders(context)
                } catch (e: Exception) {
                    Log.w("OdysseyBridge", "Could not arm cadence notification: ${e.message}")
                }
            }
            success
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "Error saving schedule: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun syncScheduleWithResult(scheduleJson: String): String {
        return try {
            if (scheduleJson.isBlank()) {
                return "{\"success\":false,\"error\":\"Empty payload\"}"
            }
            val obj = JSONObject(scheduleJson)
            val blocksCount = obj.optJSONArray("blocks")?.length() ?: 0
            val habitsCount = obj.optJSONArray("habits")?.length() ?: 0
            val streak = obj.optInt("userStreak", obj.optInt("activeDay", 1))
            val dateStr = obj.optString("dateStr", "")
            val todayDateStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(java.util.Date())

            val editor = prefs.edit()
            if (dateStr.isNotBlank()) {
                editor.putString("schedule_json_$dateStr", scheduleJson)
            }
            if (dateStr.isBlank() || dateStr == todayDateStr) {
                editor.putString("latest_schedule_json", scheduleJson)
            }
            val success = editor.commit()

            if (success) {
                try {
                    OdysseyCadenceNotificationWorker.scheduleNextCadenceNotification(context)
                    OdysseyHabitReminderWorker.armHabitReminders(context)
                } catch (e: Exception) {
                    Log.w("OdysseyBridge", "Could not arm cadence notification: ${e.message}")
                }
                "{\"success\":true,\"blockCount\":$blocksCount,\"habitCount\":$habitsCount,\"streak\":$streak,\"date\":\"$dateStr\",\"message\":\"Verified: $blocksCount tasks saved\"}"
            } else {
                "{\"success\":false,\"error\":\"SharedPreferences commit failed\"}"
            }
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "syncScheduleWithResult error: ${e.message}", e)
            "{\"success\":false,\"error\":\"${e.message}\"}"
        }
    }

    @JavascriptInterface
    fun getSyncedSchedule(): String {
        val todayDateStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(java.util.Date())
        val todayJson = prefs.getString("schedule_json_$todayDateStr", null)
        if (!todayJson.isNullOrBlank()) return todayJson
        return prefs.getString("latest_schedule_json", "") ?: ""
    }

    @JavascriptInterface
    fun verifySync(): String {
        val raw = prefs.getString("latest_schedule_json", null)
        if (raw.isNullOrEmpty()) return "EMPTY"
        return try {
            val obj = JSONObject(raw)
            val bCount = obj.optJSONArray("blocks")?.length() ?: 0
            val hCount = obj.optJSONArray("habits")?.length() ?: 0
            val streak = obj.optInt("userStreak", 1)
            "OK:blocks=$bCount,habits=$hCount,streak=$streak"
        } catch (e: Exception) {
            "ERROR:${e.message}"
        }
    }

    @JavascriptInterface
    fun enableCadenceNotifications(): Boolean {
        return try {
            prefs.edit().putBoolean("cadence_notifications_enabled", true).apply()
            OdysseyCadenceNotificationWorker.scheduleNextCadenceNotification(context)
            OdysseyHabitReminderWorker.armHabitReminders(context)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "Failed to enable cadence notifications: ${e.message}")
            false
        }
    }

    @JavascriptInterface
    fun disableCadenceNotifications(): Boolean {
        return try {
            OdysseyCadenceNotificationWorker.cancelCadenceNotification(context)
            OdysseyHabitReminderWorker.cancelHabitReminders(context)
            prefs.edit().putBoolean("cadence_notifications_enabled", false).apply()
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "Failed to cancel cadence notifications: ${e.message}")
            false
        }
    }

    @JavascriptInterface
    fun isCadenceNotificationsEnabled(): Boolean {
        return prefs.getBoolean("cadence_notifications_enabled", true)
    }

    @JavascriptInterface
    fun triggerTestNotification(): Boolean {
        return try {
            OdysseyCadenceNotificationWorker.dispatchCadenceNotificationNow(context, forceTest = true)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "Failed to trigger test notification: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun armCadenceNotification(): Boolean {
        return try {
            OdysseyCadenceNotificationWorker.scheduleNextCadenceNotification(context)
            OdysseyHabitReminderWorker.armHabitReminders(context)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "Failed to arm cadence notification: ${e.message}", e)
            false
        }
    }

    /** Launcher apps, shared by the app list and the usage report so their ids match. */
    private fun launcherApps(): List<Pair<String, String>> {
        val pm = context.packageManager
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(launcher, 0)
            .mapNotNull { it.activityInfo?.applicationInfo }
            .filter { it.enabled }
            .distinctBy { it.packageName }
            .map { info -> Pair(info.packageName, pm.getApplicationLabel(info).toString()) }
            .sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.second })
            .take(300)
    }

    @JavascriptInterface
    fun getInstalledApps(): String {
        return try {
            val array = JSONArray()
            launcherApps().forEach { (pkg, label) ->
                array.put(JSONObject().put("id", pkg).put("label", label))
            }
            array.toString()
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "getInstalledApps failed: ${e.message}")
            "[]"
        }
    }

    /**
     * INT-1: per-app foreground time and today's launch count for the last seven
     * local days. Called on demand by Reclaim; no service, alarm or poll loop.
     * Usage access is special access, so the AppOps check decides at read time.
     */
    /**
     * INT-1: per-app foreground time and app-open counts for a 7-day window.
     *
     * weekOffset 0 = the last 7 days ending today. weekOffset 1 = the week
     * before that, up to weekOffset 3 (4 weeks back max). Anything outside
     * [0, 3] clamps to the nearest bound so a bad caller cannot request a
     * negative or huge window.
     */
    @JavascriptInterface
    fun getUsageReport(weekOffset: Int = 0): String {
        return try {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
            val allowed = if (appOps == null) false else {
                val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    appOps.unsafeCheckOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName
                    )
                } else {
                    @Suppress("DEPRECATION")
                    appOps.checkOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName
                    )
                }
                mode == AppOpsManager.MODE_ALLOWED
            }
            if (!allowed) return "{\"granted\":false}"

            val usage = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
                ?: return "{\"granted\":false}"
            val apps = launcherApps()
            val packages = apps.map { it.first }.toHashSet()
            val clampedOffset = weekOffset.coerceIn(0, 3)
            val midnight = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                add(Calendar.DAY_OF_YEAR, -7 * clampedOffset)
            }.timeInMillis
            val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())
            val starts = LongArray(7)
            val ends = LongArray(7)
            val days = ArrayList<String>(7)
            for (day in 6 downTo 0) {
                val calendar = Calendar.getInstance().apply {
                    timeInMillis = midnight
                    add(Calendar.DAY_OF_YEAR, -day)
                }
                val index = 6 - day
                starts[index] = calendar.timeInMillis
                days.add(formatter.format(calendar.time))
                calendar.add(Calendar.DAY_OF_YEAR, 1)
                ends[index] = calendar.timeInMillis
            }

            val now = System.currentTimeMillis()
            val millis = packages.associateWith { LongArray(7) }
            val opens = packages.associateWith { IntArray(7) }

            for (index in 0..6) {
                val dayStart = starts[index]
                val dayEnd = minOf(ends[index], now)
                if (dayEnd <= dayStart) continue

                val activeStart = HashMap<String, Long>()
                val events = usage.queryEvents(dayStart, dayEnd)
                var previous: String? = null
                var eventCount = 0

                while (events?.hasNextEvent() == true) {
                    val event = UsageEvents.Event()
                    events.getNextEvent(event)
                    eventCount++
                    val who = event.packageName
                    when (event.eventType) {
                        UsageEvents.Event.ACTIVITY_RESUMED -> {
                            if (who != null && who in packages) {
                                // Implicit close: another app resuming ends the previous
                                // session even when the OEM never delivers PAUSED for it.
                                val closing = activeStart.keys.filter { it != who }.toList()
                                for (other in closing) {
                                    val startedOther = activeStart.remove(other)
                                    if (startedOther != null && event.timeStamp > startedOther) {
                                        millis[other]?.let { it[index] += event.timeStamp - startedOther }
                                    }
                                }
                                if (!activeStart.containsKey(who)) {
                                    activeStart[who] = maxOf(dayStart, event.timeStamp)
                                }
                                if (who != previous) {
                                    opens[who]?.let { it[index] += 1 }
                                }
                                previous = who
                            } else {
                                previous = who
                            }
                        }
                        UsageEvents.Event.ACTIVITY_PAUSED,
                        UsageEvents.Event.ACTIVITY_STOPPED -> {
                            if (who != null) {
                                val started = activeStart.remove(who)
                                if (started != null && event.timeStamp > started) {
                                    millis[who]?.let { it[index] += event.timeStamp - started }
                                }
                            }
                        }
                        UsageEvents.Event.SCREEN_NON_INTERACTIVE,
                        UsageEvents.Event.DEVICE_SHUTDOWN -> {
                            for ((pkg, started) in activeStart) {
                                if (event.timeStamp > started) {
                                    millis[pkg]?.let { it[index] += event.timeStamp - started }
                                }
                            }
                            activeStart.clear()
                            previous = null
                        }
                    }
                }

                // Close any session still in the foreground at dayEnd (e.g. today's active app).
                for ((pkg, started) in activeStart) {
                    if (dayEnd > started) {
                        millis[pkg]?.let { it[index] += dayEnd - started }
                    }
                }

                // Primary minutes source: the system's own daily buckets (reliable on
                // every OEM). Event sums above remain the fallback for days with no bucket.
                val buckets = usage.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, ends[index])
                for (entry in buckets.orEmpty()) {
                    val row = millis[entry.packageName] ?: continue
                    val mid = (entry.firstTimeStamp + entry.lastTimeStamp) / 2L
                    if (mid in dayStart until ends[index]) {
                        // Never let a lagging bucket erase the event sum: the
                        // in-progress day's bucket can still read 0 right after
                        // a reboot, which would hide every app used today.
                        row[index] = maxOf(row[index], maxOf(0L, entry.totalTimeInForeground))
                    }
                }

                // Older weeks (>7-10 days) may have rolled out of UsageEvents; fall back
                // to daily buckets whose midpoint falls inside this local day (never sum overlaps).
                if (eventCount == 0 && clampedOffset > 0) {
                    val stats = usage.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, dayStart, ends[index])
                    for (entry in stats.orEmpty()) {
                        val row = millis[entry.packageName] ?: continue
                        val mid = (entry.firstTimeStamp + entry.lastTimeStamp) / 2L
                        if (mid in dayStart until ends[index]) {
                            row[index] = maxOf(row[index], maxOf(0L, entry.totalTimeInForeground))
                        }
                    }
                }
            }

            val report = JSONObject()
            for (pair in apps) {
                val pkg = pair.first
                val row = millis[pkg] ?: continue
                val todayOpens = opens[pkg]?.get(6) ?: 0
                if (row.all { it == 0L } && todayOpens == 0) continue
                val daily = JSONArray()
                row.forEach { daily.put(it) }
                val opensDaily = JSONArray()
                (opens[pkg] ?: IntArray(7)).forEach { opensDaily.put(it) }
                report.put(pkg, JSONObject()
                    .put("todayMs", row[6])
                    .put("opens", todayOpens)
                    .put("dailyMs", daily)
                    .put("opensDaily", opensDaily))
            }
            JSONObject()
                .put("granted", true)
                .put("today", days[6])
                .put("days", JSONArray(days))
                .put("apps", report)
                .toString()
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "getUsageReport failed: ${e.message}")
            "{\"granted\":false}"
        }
    }

    @JavascriptInterface
    fun updateNativeChrome(json: String): Boolean {
        return try {
            activity?.updateChrome(json) ?: return false
            true
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "updateNativeChrome failed: ${e.message}")
            false
        }
    }

    @JavascriptInterface
    fun startFocusSession(endAt: Long, durationMs: Long, mode: String): Boolean {
        return try {
            val safeMode = if (mode == "pomodoro") "pomodoro" else "timer"
            OdysseyFocusTimerService.start(context, endAt, durationMs, safeMode)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "startFocusSession failed: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun startStopwatchSession(startAtMs: Long): Boolean {
        return try {
            OdysseyFocusTimerService.start(context, 0L, 0L, "stopwatch", startAtMs)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "startStopwatchSession failed: ${e.message}", e)
            false
        }
    }

    /**
     * Scheduled session: the native timer owns phase cycling (focus/break)
     * so the schedule advances while Odyssey is closed. The web page reads
     * the current phase back via [readFocusSession] and banks minutes.
     */
    @JavascriptInterface
    fun startFocusSessionScheduled(
        endAt: Long,
        durationMs: Long,
        mode: String,
        phase: String,
        segmentIndex: Int,
        focusMin: Int,
        breakMin: Int,
        breakCount: Int,
        plannedMs: Long,
        startAtMs: Long,
        bankedThrough: Long,
        bankedSegment: Int,
    ): Boolean {
        return try {
            val safeMode = if (mode == "pomodoro") "pomodoro" else "timer"
            OdysseyFocusTimerService.start(
                context, endAt, durationMs, safeMode, startAtMs,
                phase, segmentIndex, focusMin, breakMin, breakCount,
                plannedMs, bankedThrough, bankedSegment,
            )
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "startFocusSessionScheduled failed: ${e.message}", e)
            false
        }
    }

    /**
     * Pause freezes the running phase clock but keeps the session (and its
     * focus restrictions). A manual break instead lifts restrictions for
     * the break length, then restores the focus phase with what was left.
     */
    @JavascriptInterface
    fun pauseFocusSession(): Boolean {
        return try {
            OdysseyFocusTimerService.pause(context)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "pauseFocusSession failed: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun startManualBreakSession(
        breakMs: Long,
        segmentIndex: Int,
        focusMin: Int,
        breakMin: Int,
        breakCount: Int,
        resumeRemainingMs: Long,
        stopwatchElapsedMs: Long,
        originalMode: String,
    ): Boolean {
        return try {
            OdysseyFocusTimerService.startManualBreak(
                context, breakMs, segmentIndex, focusMin, breakMin, breakCount,
                resumeRemainingMs, stopwatchElapsedMs, originalMode,
            )
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "startManualBreakSession failed: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun resumeManualBreak(): Boolean {
        return try {
            OdysseyFocusTimerService.resumeManualBreak(context)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "resumeManualBreak failed: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun markFocusBankedThrough(throughMs: Long, segment: Int): Boolean {
        return try {
            OdysseyFocusTimerService.markBankedThrough(context, throughMs, segment)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "markFocusBankedThrough failed: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun stopFocusSession(): Boolean {
        return try {
            OdysseyFocusTimerService.stop(context)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "stopFocusSession failed: ${e.message}", e)
            false
        }
    }

    @JavascriptInterface
    fun readFocusSession(): String {
        return try {
            if (!prefs.getBoolean("focus_session_running", false)) return "{\"running\":false}"
            val mode = prefs.getString("focus_session_mode", "timer") ?: "timer"
            val startAt = prefs.getLong("focus_session_start_at", 0L)
            if (mode == "stopwatch") {
                // A stopwatch has no end; the start instant is the whole truth.
                if (startAt <= 0L) return "{\"running\":false}"
                val paused = prefs.getBoolean("focus_session_paused", false)
                val pausedElapsedMs = prefs.getLong("focus_session_paused_elapsed_ms", 0L)
                val manualBreaksTaken = prefs.getInt("focus_session_manual_breaks_taken", 0)
                return "{\"running\":true,\"endAt\":0,\"durationMs\":0,\"startAt\":$startAt,\"mode\":\"stopwatch\",\"paused\":$paused,\"pausedRemainingMs\":0,\"pausedElapsedMs\":$pausedElapsedMs,\"manualBreak\":false,\"resumeRemainingMs\":0,\"stopwatchElapsedMs\":0,\"manualBreaksTaken\":$manualBreaksTaken}"
            }
            val endAt = prefs.getLong("focus_session_end_at", 0L)
            val durationMs = prefs.getLong("focus_session_duration_ms", 0L)
            if (endAt <= 0L || durationMs <= 0L) return "{\"running\":false}"
            // An elapsed but readable session is returned as-is so the web page
            // can bank its minutes; an unreadable one is never shown as stale.
            val resolvedStart = if (startAt > 0L) startAt else endAt - durationMs
            val phase = prefs.getString("focus_session_phase", "focus") ?: "focus"
            val segment = prefs.getInt("focus_session_segment", 0)
            val plannedMs = prefs.getLong("focus_session_planned_ms", durationMs)
            val bankedThrough = prefs.getLong("focus_banked_through", resolvedStart)
            val bankedSegment = prefs.getInt("focus_banked_segment", -1)
            val focusMin = prefs.getInt("focus_session_focus_min", 0)
            val breakMin = prefs.getInt("focus_session_break_min", 0)
            val breakCount = prefs.getInt("focus_session_break_count", 0)
            val paused = prefs.getBoolean("focus_session_paused", false)
            val pausedRemainingMs = prefs.getLong("focus_session_paused_remaining_ms", 0L)
            val pausedElapsedMs = prefs.getLong("focus_session_paused_elapsed_ms", 0L)
            val manualBreak = prefs.getBoolean("focus_session_manual_break", false)
            val resumeRemainingMs = prefs.getLong("focus_session_resume_remaining_ms", 0L)
            val stopwatchElapsedMs = prefs.getLong("focus_session_stopwatch_elapsed_ms", 0L)
            val manualBreaksTaken = prefs.getInt("focus_session_manual_breaks_taken", 0)
            val displayMode = if (manualBreak) {
                prefs.getString("focus_session_original_mode", mode) ?: mode
            } else {
                mode
            }
            "{\"running\":true,\"endAt\":$endAt,\"durationMs\":$durationMs,\"startAt\":$resolvedStart,\"mode\":\"$displayMode\",\"phase\":\"$phase\",\"segmentIndex\":$segment,\"plannedMs\":$plannedMs,\"bankedThrough\":$bankedThrough,\"bankedSegment\":$bankedSegment,\"focusMin\":$focusMin,\"breakMin\":$breakMin,\"breakCount\":$breakCount,\"paused\":$paused,\"pausedRemainingMs\":$pausedRemainingMs,\"pausedElapsedMs\":$pausedElapsedMs,\"manualBreak\":$manualBreak,\"resumeRemainingMs\":$resumeRemainingMs,\"stopwatchElapsedMs\":$stopwatchElapsedMs,\"manualBreaksTaken\":$manualBreaksTaken}"
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "readFocusSession failed: ${e.message}")
            "{\"running\":false}"
        }
    }

    @JavascriptInterface
    fun downloadAndInstallApk(apkUrl: String): Boolean {
        return try {
            val uri = Uri.parse(apkUrl)
            val downloadManager = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
                ?: return false

            val destinationFile = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "odyssey-latest.apk")
            if (destinationFile.exists()) {
                destinationFile.delete()
            }

            val request = DownloadManager.Request(uri).apply {
                setTitle("Odyssey Update")
                setDescription("Downloading latest Odyssey APK...")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationUri(Uri.fromFile(destinationFile))
                setMimeType("application/vnd.android.package-archive")
            }

            val downloadId = downloadManager.enqueue(request)

            val onComplete = object : BroadcastReceiver() {
                override fun onReceive(ctxt: Context?, intent: Intent?) {
                    val id = intent?.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L) ?: -1L
                    if (id == downloadId) {
                        try { context.unregisterReceiver(this) } catch (_: Exception) {}
                        try {
                            val apkUri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", destinationFile)
                            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                                setDataAndType(apkUri, "application/vnd.android.package-archive")
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            context.startActivity(installIntent)
                        } catch (e: Exception) {
                            Log.e("OdysseyBridge", "Failed to launch installer: ${e.message}")
                        }
                    }
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.registerReceiver(onComplete, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), Context.RECEIVER_NOT_EXPORTED)
            } else {
                context.registerReceiver(onComplete, IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE))
            }

            Toast.makeText(context, "Downloading update...", Toast.LENGTH_SHORT).show()
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "downloadAndInstallApk failed: ${e.message}")
            false
        }
    }

    @JavascriptInterface
    fun getAppVersionCode(): Int {
        return try {
            val pInfo = context.packageManager.getPackageInfo(context.packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pInfo.longVersionCode.toInt()
            else {
                @Suppress("DEPRECATION")
                pInfo.versionCode
            }
        } catch (_: Exception) { 1 }
    }

    @JavascriptInterface
    fun getAppVersionName(): String {
        return try {
            context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "1.0"
        } catch (_: Exception) { "1.0" }
    }

    @JavascriptInterface
    fun isSupported(): Boolean = true

    // -------------------------------------------------------------------------
    // Permission grant helpers — open system settings screens for special access
    // -------------------------------------------------------------------------

    /**
     * Open the Accessibility settings, jumping straight to Odyssey's own service page
     * where possible so the user only has to flip one switch. Falls back to the
     * general Accessibility list on devices/versions that do not support the
     * details deep link.
     */
    @JavascriptInterface
    fun openAccessibilitySettings() {
        val component = ComponentName(
            context.packageName,
            OdysseyReelCounterService::class.java.name
        )
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                // AOSP AccessibilityDetailsSettings reads EXTRA_COMPONENT_NAME as a flattened String
                // and has no package: data-URI filter (adding data throws ActivityNotFoundException).
                val intent = Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS").apply {
                    putExtra(Intent.EXTRA_COMPONENT_NAME, component.flattenToString())
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
                return
            }
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "accessibility details deep link failed, falling back: ${e.message}")
        }
        try {
            val intent = Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "openAccessibilitySettings failed: ${e.message}")
        }
    }



    /** Open Android Usage Access settings so the user can grant PACKAGE_USAGE_STATS. */
    @JavascriptInterface
    fun openUsageAccessSettings() {
        try {
            val intent = Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "openUsageAccessSettings failed: ${e.message}")
        }
    }

    /** Check whether Usage Access (PACKAGE_USAGE_STATS) is granted for this app. */
    @JavascriptInterface
    fun isUsageAccessGranted(): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
            ?: return false
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    /** P8F-18: true when the user granted notification access to Odyssey. */
    @JavascriptInterface
    fun isNotificationAccessGranted(): Boolean {
        val flat = android.provider.Settings.Secure.getString(
            context.contentResolver,
            "enabled_notification_listeners",
        ) ?: return false
        return flat.split(':').any { it.substringBefore('/') == context.packageName }
    }

    /** P8F-18: open Android notification-access settings so the user can grant it. */
    @JavascriptInterface
    fun openNotificationAccessSettings() {
        try {
            val intent = Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "openNotificationAccessSettings failed: ${e.message}")
        }
    }

    /** Check whether the app has the overlay permission (SYSTEM_ALERT_WINDOW) for the floating bubble. */
    @JavascriptInterface
    fun isOverlayPermissionGranted(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.provider.Settings.canDrawOverlays(context)
        } else {
            true // Pre-M: overlay permission always granted
        }
    }

    /** Open the overlay permission settings screen. */
    @JavascriptInterface
    fun openOverlayPermissionSettings() {
        try {
            val intent = Intent(
                android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")
            )
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "openOverlayPermissionSettings failed: ${e.message}")
        }
    }

    /** True when battery optimization already ignores Odyssey (survival on aggressive OEMs). */
    @JavascriptInterface
    fun isBatteryOptimizationIgnored(): Boolean {
        return try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager
            pm?.isIgnoringBatteryOptimizations(context.packageName) ?: true
        } catch (_: Exception) {
            true
        }
    }

    /** Asks the user to exempt Odyssey from battery optimization (Regain-style survival prompt). */
    @JavascriptInterface
    fun requestIgnoreBatteryOptimizations(): Boolean {
        return try {
            val intent = Intent(
                android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:${context.packageName}")
            )
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            try {
                val fallback = Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(fallback)
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    /** True when exact alarms may be scheduled (always true below Android 12). */
    @JavascriptInterface
    fun canScheduleExactAlarms(): Boolean {
        return if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            true
        } else {
            try {
                val am = context.getSystemService(Context.ALARM_SERVICE) as? android.app.AlarmManager
                am?.canScheduleExactAlarms() ?: true
            } catch (_: Exception) {
                true
            }
        }
    }

    /** Opens Android exact-alarm permission settings for Odyssey. */
    @JavascriptInterface
    fun openExactAlarmSettings(): Boolean {
        return try {
            val intent = Intent(
                android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:${context.packageName}")
            )
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            try {
                val fallback = Intent(
                    android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:${context.packageName}")
                )
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(fallback)
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    // -------------------------------------------------------------------------
    // BP-1: opt-in reel / Shorts scroll counter bridge methods
    // -------------------------------------------------------------------------

    /** BP-1: enable the opt-in reel counter. Also resets today's count if the date changed. */
    @JavascriptInterface
    fun enableReelCounting(): Boolean {
        return try {
            val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(java.util.Date())
            val editor = prefs.edit()
            // Reset count and splits if the stored date is stale before enabling.
            if (prefs.getString("reels_today_date", "") != today) {
                editor.putInt("reels_today_count", 0)
                    .putString("reels_today_date", today)
                    .putString("reels_today_by_app", "{}")
                    .putString("reels_today_by_hour", "{}")
            }
            editor.putBoolean("reels_counting_enabled", true).apply()
            // BP-1 is on hold: counting no longer starts any background tier.
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "enableReelCounting failed: ${e.message}")
            false
        }
    }

    /**
     * D10: mirror Reclaim enforcement settings (categories, friction toggles,
     * focus allow-list) into native prefs so the focus watcher can enforce
     * them. The web layer remains the only writer of the choices.
     */
    @JavascriptInterface
    fun syncReclaimEnforcement(json: String): Boolean {
        return try {
            prefs.edit().putString(EnforcementStore.KEY_ENFORCEMENT_JSON, json).apply()
            // Always-on watcher follows the synced choices: run it whenever
            // Reclaim is enabled (outside focus it only delays Distracting
            // apps), stop it when disabled or never synced.
            val stored = EnforcementStore.load(context)
            if (stored.present && stored.enabled) {
                OdysseyFallbackReelService.start(context)
            } else {
                OdysseyFallbackReelService.stop(context)
            }
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "syncReclaimEnforcement failed: ${e.message}")
            false
        }
    }

    /**
     * P8F-17: mirror Block Schedules into native prefs and (re)arm their
     * exact alarms. Schedules are the web layer's only writer; the native
     * side reads them on boot/launch/alarm fire.
     */
    @JavascriptInterface
    fun syncFocusSchedules(json: String): Boolean {
        return try {
            prefs.edit().putString(OdysseyScheduleReceiver.KEY_SCHEDULES, json).apply()
            OdysseyScheduleReceiver.scheduleAll(context)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "syncFocusSchedules failed: ${e.message}", e)
            false
        }
    }

    /** BP-1: disable the opt-in reel counter. Count is preserved so the user can see the final figure. */
    @JavascriptInterface
    fun disableReelCounting(): Boolean {
        return try {
            prefs.edit().putBoolean("reels_counting_enabled", false).apply()
            OdysseyFallbackReelService.stop(context)
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "disableReelCounting failed: ${e.message}")
            false
        }
    }

    // No manual reel-count reset (owner decision): today's count clears only
    // when the date changes (maybeResetDateIfStale in the counter services).

    /**
     * BP-1: read today's reel count, counting enabled flag, and accessibility-service health.
     * The Accessibility service health is checked by asking the system whether our service
     * is among the enabled accessibility services. This does not require a runtime loop.
     */
    @JavascriptInterface
    fun getReelStatus(): String {
        return try {
            val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(java.util.Date())
            applyPendingLimit(today)
            val enabled = prefs.getBoolean("reels_counting_enabled", false)
            val storedDate = prefs.getString("reels_today_date", "")
            val isToday = storedDate == today
            val count = if (isToday) prefs.getInt("reels_today_count", 0) else 0
            val byAppRaw = if (isToday) (prefs.getString("reels_today_by_app", "{}") ?: "{}") else "{}"
            val byHourRaw = if (isToday) (prefs.getString("reels_today_by_hour", "{}") ?: "{}") else "{}"
            val byApp = try { JSONObject(byAppRaw) } catch (_: Exception) { JSONObject() }
            val byHour = try { JSONObject(byHourRaw) } catch (_: Exception) { JSONObject() }
            val serviceEnabled = isAccessibilityServiceEnabled()
            val pendingLimit = prefs.getInt("reels_pending_limit", -1)
            val activeLimit = EnforcementStore.reelsEffectiveLimit(context)
            JSONObject()
                .put("enabled", enabled)
                .put("serviceHealthy", serviceEnabled)
                .put("fallbackActive", OdysseyFallbackReelService.isRunning)
                .put("count", count)
                .put("today", today)
                .put("activeLimit", activeLimit)
                .put("pendingLimit", pendingLimit)
                .put("byApp", byApp)
                .put("byHour", byHour)
                .toString()
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "getReelStatus failed: ${e.message}")
            "{\"enabled\":false,\"serviceHealthy\":false,\"count\":0,\"today\":\"\",\"activeLimit\":25,\"pendingLimit\":-1,\"byApp\":{},\"byHour\":{}}"
        }
    }

    /**
     * BUG-29: honour "changes start tomorrow". A pending limit written on an earlier
     * local date becomes the active limit on the first status read of a new day.
     * Runs on read, so no alarm, worker or timer is needed.
     */
    private fun applyPendingLimit(today: String) {
        val pending = prefs.getInt("reels_pending_limit", -1)
        if (pending < 10) return
        val setOn = prefs.getString("reels_pending_date", "")
        if (setOn == today) return
        prefs.edit()
            .putInt("reels_active_limit", pending.coerceIn(10, 50))
            .putInt("reels_pending_limit", -1)
            .remove("reels_pending_date")
            .apply()
    }

    /** BP-1: store a pending daily limit (effective next midnight). Range 10-50. */
    @JavascriptInterface
    fun setReelLimit(limit: Int): Boolean {
        return try {
            val clamped = limit.coerceIn(10, 50)
            val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(java.util.Date())
            prefs.edit()
                .putInt("reels_pending_limit", clamped)
                .putString("reels_pending_date", today)
                .apply()
            true
        } catch (e: Exception) {
            Log.e("OdysseyBridge", "setReelLimit failed: ${e.message}")
            false
        }
    }

    /**
     * Check whether the Odyssey Accessibility service is currently enabled.
     *
     * BUG-28: the setting stores `ComponentName.flattenToString()` ("pkg/pkg.Class"),
     * so comparing the raw string against "pkg/.Class" was always false. Unflattening
     * accepts both the short and the fully qualified form.
     */
    @JavascriptInterface
    fun isAccessibilityServiceEnabled(): Boolean {
        return try {
            val enabledServices = android.provider.Settings.Secure.getString(
                context.contentResolver,
                android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: ""
            val expected = ComponentName(
                context.packageName,
                OdysseyReelCounterService::class.java.name
            )
            // The secure list can still name a disabled component, so the
            // bound flag is what proves the service is actually running.
            odysseyAccessibilityBound &&
                enabledServices.split(":").any { ComponentName.unflattenFromString(it) == expected }
        } catch (_: Exception) { false }
    }
}
