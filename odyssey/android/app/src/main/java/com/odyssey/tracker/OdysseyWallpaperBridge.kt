package com.odyssey.tracker

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.util.Log
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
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

    @JavascriptInterface
    fun getInstalledApps(): String {
        return try {
            val pm = context.packageManager
            val launcher = android.content.Intent(android.content.Intent.ACTION_MAIN)
                .addCategory(android.content.Intent.CATEGORY_LAUNCHER)
            val array = org.json.JSONArray()
            pm.queryIntentActivities(launcher, 0)
                .mapNotNull { it.activityInfo?.applicationInfo }
                .filter { it.enabled }
                .distinctBy { it.packageName }
                .map { info -> Pair(info.packageName, pm.getApplicationLabel(info).toString()) }
                .sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.second })
                .take(100)
                .forEach { (pkg, label) ->
                    array.put(org.json.JSONObject().put("id", pkg).put("label", label))
                }
            array.toString()
        } catch (e: Exception) {
            Log.w("OdysseyBridge", "getInstalledApps failed: ${e.message}")
            "[]"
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
            val endAt = prefs.getLong("focus_session_end_at", 0L)
            val durationMs = prefs.getLong("focus_session_duration_ms", 0L)
            if (endAt <= 0L || durationMs <= 0L) return "{\"running\":false}"
            val mode = prefs.getString("focus_session_mode", "timer") ?: "timer"
            // An elapsed but readable session is returned as-is so the web page
            // can bank its minutes; an unreadable one is never shown as stale.
            "{\"running\":true,\"endAt\":$endAt,\"durationMs\":$durationMs,\"mode\":\"$mode\"}"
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
}
