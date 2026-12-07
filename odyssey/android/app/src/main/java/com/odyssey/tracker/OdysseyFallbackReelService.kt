package com.odyssey.tracker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.WindowManager
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * BP-1 fallback tier: estimates reels watched from watch activity when the
 * Accessibility service is unavailable, so counting never fully stops and no
 * Accessibility permission is needed for the estimate to exist.
 *
 * Method (same shape as BrainPal's fallback tier): Usage Stats identifies the
 * foreground tracked app; every new Short/Reel starts a new audio playback
 * player, so counting unseen audio player-ids (`piid`) in that app estimates
 * reels watched, muted players included. The tier stands down by itself the
 * moment the Accessibility service is enabled (exact tier takes over).
 *
 * shortcut: increment/date helpers duplicate OdysseyReelCounterService's —
 * extract a shared ReelCountStore when a third counter appears.
 */
class OdysseyFallbackReelService : Service() {

    companion object {
        private const val TAG = "FallbackCounter"
        private const val CHANNEL_ID = "reel_fallback_counting"
        private const val NOTIFICATION_ID = 4101
        private const val TICK_MS = 3000L
        private const val FOREGROUND_LOOKBACK_MS = 10 * 60 * 1000L
        private const val PREFS = "odyssey_prefs"
        private const val KEY_ENABLED = "reels_counting_enabled"
        private const val KEY_TODAY_COUNT = "reels_today_count"
        private const val KEY_TODAY_DATE = "reels_today_date"
        private const val KEY_BY_APP = "reels_today_by_app"
        private const val KEY_BY_HOUR = "reels_today_by_hour"
        private const val KEY_BUBBLE_ENABLED = "reels_bubble_enabled"

        private val TRACKED_PACKAGES = setOf(
            "com.zhiliaoapp.musically",
            "com.ss.android.ugc.trill",
            "com.google.android.youtube",
            "com.instagram.android",
            "com.snapchat.android",
            "com.facebook.katana",
        )

        private val PIID_REGEX = Regex("piid:(\\d+)")
        private val PKG_REGEX = Regex("pkg:([A-Za-z0-9_.]+)")
        private val UID_PID_REGEX = Regex("u/pid:(\\d+)/")
        private val UID_REGEX = Regex("\\bu:(\\d+)")

        @Volatile
        var isRunning = false

        fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFallbackReelService::class.java),
                )
            } catch (e: Exception) {
                Log.e(TAG, "fallback start failed: ${e.message}")
            }
        }

        fun stop(context: Context) {
            try {
                context.stopService(Intent(context, OdysseyFallbackReelService::class.java))
            } catch (_: Exception) {
                // Already stopped; nothing to clean up.
            }
        }

        fun isAccessibilityEnabled(context: Context): Boolean {
            val enabled = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
            ) ?: return false
            val target = ComponentName(
                context.packageName,
                OdysseyReelCounterService::class.java.name,
            )
            return enabled.split(':').any { entry ->
                ComponentName.unflattenFromString(entry) == target
            }
        }

        fun isUsageAccessGranted(context: Context): Boolean {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? android.app.AppOpsManager
                ?: return false
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    context.packageName,
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(),
                    context.packageName,
                )
            }
            return mode == android.app.AppOpsManager.MODE_ALLOWED
        }
    }

    private lateinit var prefs: SharedPreferences
    private var audioManager: AudioManager? = null
    private var usageStatsManager: UsageStatsManager? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var destroyed = false

    private var suspended = false
    private var sessionPkg: String? = null
    private var pollLogged = false
    private val seenPiids = mutableSetOf<Int>()

    // --- Overlay bubble (fallback tier shows it too, while a session is live) ---
    private var windowManager: WindowManager? = null
    private var bubbleView: TextView? = null
    private var bubbleAdded = false

    private val tickRunnable = Runnable { tick() }

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    suspended = true
                    hideBubble()
                    Log.d(TAG, "Screen off — suspending")
                }
                Intent.ACTION_SCREEN_ON -> {
                    suspended = false
                    Log.d(TAG, "Screen on — resuming")
                    refreshFallbackBubble()
                    mainHandler.removeCallbacks(tickRunnable)
                    mainHandler.post(tickRunnable)
                }
            }
        }
    }
    private var receiverRegistered = false

    private val audioCallback = object : AudioManager.AudioPlaybackCallback() {
        override fun onPlaybackConfigChanged(configs: MutableList<AudioPlaybackConfiguration>?) {
            val pkg = sessionPkg ?: return
            if (!suspended) pollAudioPiids(pkg)
        }
    }
    private var audioCallbackRegistered = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ensureChannel()
        registerScreenReceiver()
        registerAudioCallback()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundCompat()
        isRunning = true
        mainHandler.removeCallbacks(tickRunnable)
        mainHandler.post(tickRunnable)
        Log.d(TAG, "Fallback tier active: usage-stats + audio-player counting")
        return START_STICKY
    }

    override fun onDestroy() {
        destroyed = true
        isRunning = false
        mainHandler.removeCallbacks(tickRunnable)
        if (receiverRegistered) {
            try {
                unregisterReceiver(screenReceiver)
            } catch (_: Exception) {
            }
            receiverRegistered = false
        }
        if (audioCallbackRegistered) {
            try {
                audioManager?.unregisterAudioPlaybackCallback(audioCallback)
            } catch (_: Exception) {
            }
            audioCallbackRegistered = false
        }
        hideBubble()
        super.onDestroy()
    }

    private fun startForegroundCompat() {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("Odyssey is counting reels")
            .setContentText("Accessibility is off — estimating from watch activity")
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Reel counting (fallback)",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Shows while Odyssey estimates reels watched without Accessibility"
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun registerScreenReceiver() {
        try {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                @Suppress("DEPRECATION")
                registerReceiver(screenReceiver, filter)
            }
            receiverRegistered = true
        } catch (e: Exception) {
            Log.w(TAG, "screen receiver not registered: ${e.message}")
        }
    }

    private fun registerAudioCallback() {
        try {
            audioManager?.registerAudioPlaybackCallback(audioCallback, mainHandler)
            audioCallbackRegistered = true
        } catch (e: Exception) {
            // Polling in tick() still covers player changes without the callback.
            Log.w(TAG, "audio callback not registered: ${e.message}")
        }
    }

    private fun tick() {
        if (destroyed) return
        try {
            if (!prefs.getBoolean(KEY_ENABLED, false)) {
                Log.d(TAG, "counting disabled — stopping")
                stopSelf()
                return
            }
            if (isAccessibilityEnabled(this)) {
                Log.d(TAG, "Accessibility tier active — fallback standing down")
                stopSelf()
                return
            }
            if (!isUsageAccessGranted(this)) {
                Log.d(TAG, "usage access not granted — fallback cannot count, stopping")
                stopSelf()
                return
            }
            if (!suspended) {
                maybeResetDateIfStale()
                val fg = foregroundTrackedPackage()
                if (fg == null) {
                    if (sessionPkg != null) {
                        Log.d(TAG, "Left target app — ending session")
                        sessionPkg = null
                        seenPiids.clear()
                        hideBubble()
                    }
                } else {
                    if (fg != sessionPkg) {
                        sessionPkg = fg
                        seenPiids.clear()
                        pollLogged = false
                        Log.d(TAG, "session started: $fg (fallback tier)")
                    }
                    pollAudioPiids(fg)
                    refreshFallbackBubble()
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "tick failed: ${e.message}")
        }
        if (!destroyed) {
            mainHandler.postDelayed(tickRunnable, TICK_MS)
        }
    }

    /** Latest foreground package from Usage Events, if it is a tracked app. */
    private fun foregroundTrackedPackage(): String? {
        val usm = usageStatsManager ?: return null
        val now = System.currentTimeMillis()
        val events = try {
            usm.queryEvents(now - FOREGROUND_LOOKBACK_MS, now)
        } catch (_: Exception) {
            null
        } ?: return null
        val event = UsageEvents.Event()
        var latestPkg: String? = null
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            ) {
                latestPkg = event.packageName?.toString()
            }
        }
        return latestPkg?.takeIf { it in TRACKED_PACKAGES }
    }

    /**
     * Counts unseen audio player-ids belonging to the session app. A new
     * Short/Reel starts a new player; muted players still appear as configs.
     */
    private fun pollAudioPiids(pkg: String) {
        val manager = audioManager ?: return
        val configs = try {
            manager.activePlaybackConfigurations
        } catch (e: SecurityException) {
            Log.w(TAG, "playback configs unavailable: ${e.message}")
            return
        } catch (_: Exception) {
            return
        } ?: return

        if (!pollLogged) {
            pollLogged = true
            Log.d(
                TAG,
                "poll configs=${configs.size} first=${configs.firstOrNull()?.toString()?.take(240)}",
            )
        }

        for (config in configs) {
            val usage = config.audioAttributes?.usage ?: return
            // Media (1) and unknown (0) cover Shorts/Reels players; skip
            // voice-call, alarm, notification and other system sounds.
            if (usage != android.media.AudioAttributes.USAGE_MEDIA &&
                usage != android.media.AudioAttributes.USAGE_UNKNOWN
            ) {
                continue
            }
            val text = config.toString()
            val piid = PIID_REGEX.find(text)?.groupValues?.get(1)?.toIntOrNull() ?: continue
            if (clientPackageOf(text) != pkg) continue
            if (seenPiids.size > 10000) seenPiids.clear()
            if (seenPiids.add(piid)) {
                incrementCount(pkg)
                Log.d(TAG, "audio piid new piid=$piid pkg=$pkg (fallback tier)")
                refreshFallbackBubble()
                if (bubbleAdded) {
                    bubbleView?.text = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
                }
            }
        }
    }

    private fun clientPackageOf(configText: String): String? {
        PKG_REGEX.find(configText)?.let { return it.groupValues[1] }
        val uid = UID_PID_REGEX.find(configText)?.groupValues?.get(1)?.toIntOrNull()
            ?: UID_REGEX.find(configText)?.groupValues?.get(1)?.toIntOrNull()
            ?: return null
        return try {
            packageManager.getPackagesForUid(uid)?.firstOrNull()
        } catch (_: Exception) {
            null
        }
    }

    // --- Count storage (same keys as the Accessibility tier) ---

    private fun incrementCount(pkg: String) {
        maybeResetDateIfStale()
        val current = prefs.getInt(KEY_TODAY_COUNT, 0) + 1
        val byApp = incrementJsonMap(prefs.getString(KEY_BY_APP, null), pkg)
        val hourKey = Calendar.getInstance().get(Calendar.HOUR_OF_DAY).toString()
        val byHour = incrementJsonMap(prefs.getString(KEY_BY_HOUR, null), hourKey)
        prefs.edit()
            .putInt(KEY_TODAY_COUNT, current)
            .putString(KEY_BY_APP, byApp)
            .putString(KEY_BY_HOUR, byHour)
            .apply()
    }

    private fun incrementJsonMap(raw: String?, key: String): String {
        val obj = try {
            if (raw.isNullOrBlank()) JSONObject() else JSONObject(raw)
        } catch (_: Exception) {
            JSONObject()
        }
        obj.put(key, obj.optInt(key, 0) + 1)
        return obj.toString()
    }

    private fun maybeResetDateIfStale() {
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
        val stored = prefs.getString(KEY_TODAY_DATE, "")
        if (stored != today) {
            prefs.edit()
                .putInt(KEY_TODAY_COUNT, 0)
                .putString(KEY_TODAY_DATE, today)
                .putString(KEY_BY_APP, "{}")
                .putString(KEY_BY_HOUR, "{}")
                .apply()
            seenPiids.clear()
            Log.d(TAG, "Date changed from '$stored' to '$today'; count reset.")
        }
    }

    // --- Bubble (fallback tier) ---

    private fun refreshFallbackBubble() {
        val countingEnabled = prefs.getBoolean(KEY_ENABLED, false)
        val bubbleEnabled = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
        val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Settings.canDrawOverlays(this)
        } else true
        if (countingEnabled && bubbleEnabled && overlayGranted && sessionPkg != null && !suspended) {
            showBubble()
        } else {
            hideBubble()
        }
    }

    private fun showBubble() {
        val countText = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
        if (bubbleAdded) {
            bubbleView?.text = countText
            return
        }
        try {
            if (windowManager == null) {
                windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
            }
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                else
                    @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT,
            )
            params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            params.x = 0
            params.y = 80

            val density = resources.displayMetrics.density
            val pill = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 18f * density
                setColor(0xFF6C00FF.toInt())
            }

            val tv = TextView(this).apply {
                text = countText
                setTextColor(Color.WHITE)
                textSize = 14f
                setPadding(
                    (14 * density).toInt(),
                    (8 * density).toInt(),
                    (14 * density).toInt(),
                    (8 * density).toInt(),
                )
                background = pill
                contentDescription = "Reels watched today: $countText"
            }
            tv.setOnTouchListener { v, event ->
                event.x in 0f..v.width.toFloat() && event.y in 0f..v.height.toFloat()
            }
            windowManager?.addView(tv, params)
            bubbleView = tv
            bubbleAdded = true
        } catch (e: Exception) {
            Log.e(TAG, "showBubble failed: ${e.message}")
            bubbleAdded = false
        }
    }

    private fun hideBubble() {
        try {
            if (bubbleAdded && bubbleView != null) {
                windowManager?.removeView(bubbleView)
            }
        } catch (_: Exception) {
        } finally {
            bubbleView = null
            bubbleAdded = false
        }
    }
}
