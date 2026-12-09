package com.odyssey.tracker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * D10 enforcement tier: the only native watcher that blocks apps.
 *
 * While a Focus session is running it polls the foreground app and covers it:
 *   - Distracting apps  -> full-screen block card
 *   - Need Friction apps -> launch-delay card (optional skip)
 *   - Useful / allow-listed apps -> untouched
 *
 * Outside a running session the service does nothing and is stopped: all apps
 * work normally, with no watcher, notification or overlay.
 *
 * No Accessibility service is involved (BP-1 is on hold by owner decision),
 * so no bank or UPI app can find an Odyssey accessibility component. The only
 * permissions are Usage access (foreground detection) and the overlay grant
 * (the card itself); if either is missing the service stops instead of
 * pretending to enforce.
 *
 * Class name note: this was OdysseyFallbackReelService from BP-1. The reel
 * counter is on hold and no longer starts this service; the name is kept for
 * now so the parked counter file still compiles. It counts nothing.
 */
class OdysseyFallbackReelService : Service() {

    companion object {
        private const val TAG = "FocusEnforcement"
        private const val CHANNEL_ID = "focus_enforcement"
        private const val NOTIFICATION_ID = 4101
        private const val TICK_MS = 1000L
        private const val FOREGROUND_LOOKBACK_MS = 10 * 60 * 1000L
        // First tick after (re)start scans far back: the user may already be
        // inside an app (e.g. waiting out a break), so its resume event can
        // be hours old. Later ticks stay incremental and cheap.
        private const val FIRST_LOOKBACK_MS = 6 * 60 * 60 * 1000L
        private const val UNKNOWN_RESET_MS = 2_000L
        private const val PREFS = "odyssey_prefs"

        /** Fallback if HOME resolution is visibility-filtered on some OEM. */
        private val KNOWN_LAUNCHER_PACKAGES = setOf(
            "com.google.android.apps.nexuslauncher",
            "com.google.android.apps.pixellauncher",
            "com.android.launcher3",
            "com.sec.android.app.launcher",
            "com.miui.home",
            "com.oneplus.launcher",
        )

        @Volatile
        var isRunning = false

        fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFallbackReelService::class.java),
                )
            } catch (e: Exception) {
                Log.e(TAG, "enforcement start failed: ${e.message}")
            }
        }

        fun stop(context: Context) {
            try {
                context.stopService(Intent(context, OdysseyFallbackReelService::class.java))
            } catch (_: Exception) {
                // Already stopped; nothing to clean up.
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
    private var usageStatsManager: UsageStatsManager? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var destroyed = false

    private var suspended = false

    private lateinit var blockOverlay: BlockOverlayController
    private var enforcementFgPkg: String? = null
    private var delayPassedPkgF: String? = null
    private var unknownSinceMs = 0L
    private var lastFgPkg: String? = null
    private var lastQueryAt = 0L

    private val tickRunnable = Runnable { tick() }

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    suspended = true
                    Log.d(TAG, "Screen off — suspending")
                }
                Intent.ACTION_SCREEN_ON -> {
                    suspended = false
                    Log.d(TAG, "Screen on — resuming")
                    mainHandler.removeCallbacks(tickRunnable)
                    mainHandler.post(tickRunnable)
                }
            }
        }
    }
    private var receiverRegistered = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        blockOverlay = BlockOverlayController(
            service = this,
            handler = mainHandler,
            onCloseApp = { goHome() },
            // Limits/borrow are not enforced in the focus-only tier; the
            // controller keeps the modes for a later always-on limits feature.
            onUrgent = { },
            onBorrow = { },
            onDelayPassed = { pkg ->
                delayPassedPkgF = pkg
            },
        )
        usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ensureChannel()
        registerScreenReceiver()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundCompat()
        isRunning = true
        mainHandler.removeCallbacks(tickRunnable)
        mainHandler.post(tickRunnable)
        Log.d(TAG, "Focus enforcement active")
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
        try {
            blockOverlay.hideOverlay()
        } catch (_: Exception) {
        }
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
            .setContentTitle("Focus session running")
            .setContentText("Distracting apps are blocked until the session ends")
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
            "Focus blocking",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Shows only while a focus session blocks distracting apps"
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

    private fun tick() {
        if (destroyed) return
        try {
            if (!EnforcementStore.focusActive(this)) {
                Log.d(TAG, "focus session ended — stopping")
                blockOverlay.hideOverlay()
                stopSelf()
                return
            }
            if (!isUsageAccessGranted(this)) {
                Log.d(TAG, "usage access not granted — cannot enforce, stopping")
                stopSelf()
                return
            }
            if (!Settings.canDrawOverlays(this)) {
                Log.d(TAG, "overlay permission missing — cannot enforce, stopping")
                stopSelf()
                return
            }
            if (!suspended) {
                val fg = refreshForegroundPackage()
                if (fg != null) {
                    evaluateFocusEnforcement(fg)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "tick failed: ${e.message}")
        }
        if (!destroyed) {
            mainHandler.postDelayed(tickRunnable, TICK_MS)
        }
    }

    /**
     * Latest foreground package from Usage Events. Incremental: after the
     * first full lookback, each tick only scans events since the last tick
     * (with overlap), so a 1-second poll during a focus session stays cheap.
     */
    private fun refreshForegroundPackage(): String? {
        val usm = usageStatsManager ?: return lastFgPkg
        val now = System.currentTimeMillis()
        val firstScan = lastQueryAt == 0L
        val begin = if (firstScan) {
            now - FIRST_LOOKBACK_MS
        } else {
            maxOf(lastQueryAt - 5000L, now - FOREGROUND_LOOKBACK_MS)
        }
        var foundResume = false
        val events = try {
            usm.queryEvents(begin, now)
        } catch (_: Exception) {
            null
        }
        if (events != null) {
            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                    event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
                ) {
                    event.packageName?.toString()?.let {
                        lastFgPkg = it
                        foundResume = true
                    }
                }
            }
        }
        if (!foundResume && lastFgPkg == null) {
            // No resume event in the window (pruned history, or the app has
            // been foreground since before it): fall back to the most
            // recently used package in the same window.
            try {
                val best = usm.queryUsageStats(UsageStatsManager.INTERVAL_BEST, begin, now)
                    ?.maxByOrNull { it.lastTimeUsed }
                if (best != null && best.lastTimeUsed >= begin) {
                    lastFgPkg = best.packageName
                }
            } catch (_: Exception) {
            }
        }
        lastQueryAt = now
        return lastFgPkg
    }

    private fun goHome() {
        try {
            startActivity(Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        } catch (_: Exception) {
        }
    }

    private fun appLabel(pkg: String): String =
        try {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) {
            pkg
        }

    private val homePackage: String? by lazy {
        try {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            packageManager.resolveActivity(intent, 0)?.activityInfo?.packageName
        } catch (_: Exception) {
            null
        }
    }

    private fun isHomePackage(pkg: String): Boolean =
        pkg == homePackage || pkg in KNOWN_LAUNCHER_PACKAGES

    /**
     * Focus-only rules, evaluated against the current foreground package:
     *   Distracting  -> block (unless allowed for this session)
     *   Need Friction -> one launch-delay card per entry (optional skip)
     *   Useful       -> nothing
     */
    private fun evaluateFocusEnforcement(pkg: String) {
        val settings = EnforcementStore.load(this)
        val app = settings.apps[pkg]
        // Unknown packages are usually transient system windows (permission
        // dialogs, share sheets): ignoring them briefly keeps a running
        // delay card (and its passed state) intact instead of restarting
        // the countdown when they flicker through. But if an unknown
        // foreground persists, it is a real departure (e.g. the launcher
        // on an OEM where HOME resolution is filtered): reset after a
        // grace period so reopening the app re-triggers friction. The
        // launcher and Odyssey itself reset immediately below.
        if (app == null && pkg != packageName && !isHomePackage(pkg)) {
            val now = System.currentTimeMillis()
            if (unknownSinceMs == 0L) unknownSinceMs = now
            if (now - unknownSinceMs >= UNKNOWN_RESET_MS) {
                unknownSinceMs = 0L
                if (blockOverlay.isShowing()) blockOverlay.hideOverlay()
                enforcementFgPkg = null
                delayPassedPkgF = null
            }
            return
        }
        unknownSinceMs = 0L
        val allowed = app == null ||
            app.category == "Useful" ||
            pkg in settings.focusAllowed ||
            app.allowFocusSession

        if (allowed) {
            if (blockOverlay.isShowing()) blockOverlay.hideOverlay()
            enforcementFgPkg = null
            return
        }

        val label = appLabel(pkg)
        if (enforcementFgPkg != pkg) {
            enforcementFgPkg = pkg
            delayPassedPkgF = null
        }

        when (app?.category) {
            "Distracting" -> blockOverlay.showFocusBlock(pkg, label)
            "Need Friction" -> {
                if (delayPassedPkgF != pkg) {
                    blockOverlay.showDelay(pkg, label, app.allowSkipDelay)
                } else if (blockOverlay.isShowing()) {
                    blockOverlay.hideOverlay()
                }
            }
            else -> if (blockOverlay.isShowing()) blockOverlay.hideOverlay()
        }
    }
}
