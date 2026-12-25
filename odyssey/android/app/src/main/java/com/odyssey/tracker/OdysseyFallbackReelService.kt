package com.odyssey.tracker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.AppOpsManager
import android.os.SystemClock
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
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * D10 enforcement tier: the only native watcher that blocks apps.
 *
 * While a Focus phase is running it polls the foreground app and covers it:
 *   - Distracting apps  -> full-screen block card
 *   - Need Friction apps -> launch-delay card (optional skip)
 *   - Useful / allow-listed apps -> untouched
 *
 * Outside a focus phase (break, or no session at all) the watcher keeps
 * running in delay-only mode: Distracting apps get the launch-delay card,
 * everything else (Need Friction included) is untouched. It only stops
 * when Reclaim is disabled, settings were never synced, or a permission
 * is missing.
 *
 * No Accessibility service is involved (BP-1 is on hold by owner decision),
 * so no bank or UPI app can find an Odyssey accessibility component. The only
 * permissions are Usage access (foreground detection) and the overlay grant
 * (the card itself); if either is missing the service stops instead of
 * pretending to enforce.
 *
 * On every switch into a categorized app it also posts a screen-time
 * notification (that app today, plus total today) from the same
 * UsageStats data; no Accessibility service is involved.
 *
 * Class name note: this was OdysseyFallbackReelService from BP-1. The reel
 * counter is on hold and no longer starts this service; the name is kept for
 * now so the parked counter file still compiles. It counts nothing.
 */
class OdysseyFallbackReelService : Service() {

    companion object {
        private const val TAG = "FocusEnforcement"
        private const val CHANNEL_ID = "focus_enforcement_v2"
        private const val NOTIFICATION_ID = 4101
        private const val SCREEN_CHANNEL_ID = "screen_time_alerts_v3"
        private const val SCREEN_NOTIFICATION_ID = 4102
        private const val TICK_MS = 1000L
        private const val OUTSIDE_TICK_MS = 3000L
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

        private const val RESTART_REQUEST_CODE = 4104
        private const val RESTART_DELAY_MS = 5_000L

        /**
         * Belt-and-braces restart after task removal: even if the OEM kills
         * the process before the immediate onTaskRemoved restart lands, an
         * exact alarm (inexact fallback when not granted) wakes the
         * restart receiver seconds later.
         */
        fun scheduleRestartAlarm(context: Context) {
            try {
                val alarmManager = context.getSystemService(Context.ALARM_SERVICE)
                    as? android.app.AlarmManager ?: return
                val intent = Intent(context, OdysseyRestartReceiver::class.java)
                    .setAction(OdysseyRestartReceiver.ACTION)
                val pendingIntent = PendingIntent.getBroadcast(
                    context,
                    RESTART_REQUEST_CODE,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )
                val triggerAt = System.currentTimeMillis() + RESTART_DELAY_MS
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                    !alarmManager.canScheduleExactAlarms()
                ) {
                    alarmManager.setAndAllowWhileIdle(
                        android.app.AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent
                    )
                } else {
                    alarmManager.setExactAndAllowWhileIdle(
                        android.app.AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent
                    )
                }
                Log.d(TAG, "restart alarm scheduled")
            } catch (e: Exception) {
                Log.w(TAG, "scheduleRestartAlarm failed: ${e.message}")
            }
        }
    }

    private lateinit var prefs: SharedPreferences
    private var usageStatsManager: UsageStatsManager? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var destroyed = false

    private val power by lazy { getSystemService(PowerManager::class.java) }
    private var suspended = false

    // Service creation can follow SCREEN_OFF by hours. A failed read must
    // never leave the user without blocking while the screen is interactive.
    private fun screenOff(): Boolean = try {
        power?.isInteractive == false
    } catch (e: RuntimeException) {
        Log.w(TAG, "Screen state unavailable", e)
        false
    }

    private fun scheduleCheck() {
        mainHandler.removeCallbacks(tickRunnable)
        if (!destroyed) mainHandler.post(tickRunnable)
    }

    private lateinit var blockOverlay: BlockOverlayController
    private var enforcementFgPkg: String? = null
    private var delayPassedPkgF: String? = null
    private var lastNotifiedFgPkg: String? = null
    private var notifiedFocusMode: String? = null
    private var unknownSinceMs = 0L
    private var lastFgPkg: String? = null
    private val ledger = UsageLedger()
    private val limit = LimitSample()
    private var lastQueryAt = 0L

    private val tickRunnable = Runnable { tick() }

    private val ops by lazy { getSystemService(AppOpsManager::class.java) }
    private var watchingOps = false
    private var checkedAt = -1L
    private var labelPkg: String? = null
    private var labelText = ""
    private val permissionsChanged = AppOpsManager.OnOpChangedListener { _, _ ->
        mainHandler.post {
            checkedAt = -1L
            if (!destroyed) scheduleCheck()
        }
    }
    private val packageChanges = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            labelPkg = null
        }
    }
    private var watchingPackages = false

    private fun watchChanges() {
        try {
            val manager = ops ?: return
            for (op in listOf(AppOpsManager.OPSTR_GET_USAGE_STATS, AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW)) {
                manager.startWatchingMode(op, packageName, permissionsChanged)
            }
            watchingOps = true
        } catch (_: RuntimeException) {
            // Keep per-tick validation if the OEM does not support watching.
        }
        try {
            val changes = IntentFilter(Intent.ACTION_PACKAGE_CHANGED).apply {
                addAction(Intent.ACTION_PACKAGE_REPLACED)
                addAction(Intent.ACTION_PACKAGE_REMOVED)
                addAction(Intent.ACTION_PACKAGE_ADDED)
                addDataScheme("package")
            }
            ContextCompat.registerReceiver(this, packageChanges, changes, ContextCompat.RECEIVER_NOT_EXPORTED)
            watchingPackages = true
        } catch (_: RuntimeException) {
            // Disable label caching when invalidation is unavailable.
        }
    }

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_LOCALE_CHANGED -> labelPkg = null
                Intent.ACTION_SCREEN_OFF -> {
                    mainHandler.removeCallbacks(tickRunnable)
                    limit.invalidate()
                    suspended = true
                    Log.d(TAG, "Screen off — suspending")
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    if (!suspended) return
                    checkedAt = -1L
                    suspended = false
                    Log.d(TAG, "Screen on — resuming")
                    scheduleCheck()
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
            onUrgent = { },
            // P8F-20: tapping Borrow grants the remaining borrowable minutes
            // for today and lets the user straight into the app (the raised
            // effective limit is what the next tick checks).
            onBorrow = { pkg ->
                val app = EnforcementStore.load(this).apps[pkg]
                if (app != null) {
                    EnforcementStore.grantBorrow(this, pkg, app)
                    blockOverlay.hideOverlay()
                    delayPassedPkgF = pkg
                }
            },
            onDelayPassed = { pkg ->
                delayPassedPkgF = pkg
            },
        )
        usageStatsManager = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ensureChannel()
        registerScreenReceiver()
        watchChanges()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundCompat()
        isRunning = true
        // Still validate permissions and settings once on a locked restart.
        checkedAt = -1L
        suspended = screenOff()
        scheduleCheck()
        Log.d(TAG, "Focus enforcement active")
        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        // Regain parity (MyMonitorService): come back after task removal
        // while Reclaim is on, so enforcement survives swipe-away even on
        // OEMs that stop foreground services with the task.
        try {
            val settings = EnforcementStore.load(this)
            if (settings.present && settings.enabled) {
                ContextCompat.startForegroundService(
                    this,
                    Intent(this, OdysseyFallbackReelService::class.java)
                )
                scheduleRestartAlarm(this)
            }
        } catch (e: Exception) {
            Log.w(TAG, "restart on task removed failed: ${e.message}")
        }
    }

    override fun onDestroy() {
        destroyed = true
        runCatching { ops?.stopWatchingMode(permissionsChanged) }
        if (watchingPackages) unregisterReceiver(packageChanges)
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

    private fun buildEnforcementNotification(inFocus: Boolean): android.app.Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle(if (inFocus) "Focus session running" else "Odyssey is helping you not get distracted")
            .setContentText(
                if (inFocus) "Distracting apps are blocked; Need Friction apps are delayed"
                else "Distracting apps get a 10-second wait"
            )
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_NONE)
            .build()
    }

    private fun startForegroundCompat() {
        val inFocus = EnforcementStore.focusPhaseActive(this)
        notifiedFocusMode = if (inFocus) "focus" else "outside"
        val notification = buildEnforcementNotification(inFocus)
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

    /** Keeps the persistent notification honest when focus starts/ends. */
    private fun updateNotificationMode(inFocus: Boolean) {
        val modeKey = if (inFocus) "focus" else "outside"
        if (notifiedFocusMode == modeKey) return
        notifiedFocusMode = modeKey
        try {
            NotificationManagerCompat.from(this)
                .notify(NOTIFICATION_ID, buildEnforcementNotification(inFocus))
        } catch (e: Exception) {
            Log.w(TAG, "notification update failed: ${e.message}")
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        // Minimal persistent notification: IMPORTANCE_MIN keeps it out of
        // the shade (status-bar dot only). Android still requires some
        // notification for a foreground service; this is the quietest form.
        manager.deleteNotificationChannel("focus_enforcement")
        if (manager.getNotificationChannel(CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Focus blocking",
                NotificationManager.IMPORTANCE_MIN,
            ).apply {
                description = "Shows while Odyssey delays or blocks distracting apps"
                setShowBadge(false)
            }
            manager.createNotificationChannel(channel)
        }
        // Persistent silent channel: LOW importance puts the alert in the
        // shade's silent section (no sound, no heads-up). Older channel
        // ids are deleted on sight (importance is immutable per channel).
        manager.deleteNotificationChannel("screen_time_alerts")
        manager.deleteNotificationChannel("screen_time_alerts_v2")
        if (manager.getNotificationChannel(SCREEN_CHANNEL_ID) == null) {
            val screenChannel = NotificationChannel(
                SCREEN_CHANNEL_ID,
                "App screen time",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Shows today's screen time when you switch apps"
                setShowBadge(false)
                setSound(null, null)
            }
            manager.createNotificationChannel(screenChannel)
        }
    }

    private fun registerScreenReceiver() {
        try {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_USER_PRESENT)
                addAction(Intent.ACTION_LOCALE_CHANGED)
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
        var nextDelayMs = TICK_MS
        try {
            val settings = EnforcementStore.load(this)
            if (!settings.present || !settings.enabled) {
                Log.d(TAG, "reclaim off or settings absent — stopping")
                blockOverlay.hideOverlay()
                cancelScreenTimeNotification()
                stopSelf()
                return
            }
            val elapsed = SystemClock.elapsedRealtime()
            if (!watchingOps || checkedAt < 0 || elapsed - checkedAt >= 30_000L) {
                if (!isUsageAccessGranted(this) || !Settings.canDrawOverlays(this)) {
                    stopSelf()
                    return
                }
                checkedAt = elapsed
            }
            val inFocus = EnforcementStore.focusPhaseActive(this)
            if (!inFocus) nextDelayMs = OUTSIDE_TICK_MS
            updateNotificationMode(inFocus)
            // Recover from a missed OFF broadcast before querying UsageStats.
            suspended = screenOff()
            if (!suspended) {
                val fg = refreshForegroundPackage()
                if (fg != null) {
                    if (fg != labelPkg) labelPkg = null
                    val app = settings.apps[fg]
                    val limited = !inFocus && app?.category == "Distracting" && app.limitMinutes > 0
                    if (!limited || enforcementFgPkg != fg) limit.invalidate()
                    // Enforce before doing any notification work. Only share
                    // the raw system rows within this tick, never derived totals.
                    var rows: EnforcementStore.DailyRows? = null
                    evaluateEnforcement(fg, settings, inFocus) { rows = it }
                    maybeNotifyScreenTime(fg, settings, rows)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "tick failed: ${e.message}")
        }
        // Screen off: stop the loop entirely (the SCREEN_ON receiver
        // restarts ticking). No pointless 1s wakeups all night.
        // Without a receiver there is no wake signal. Retain the existing
        // non-waking Handler cadence but skip usage queries until interactive.
        if (!destroyed && (!suspended || !receiverRegistered)) {
            mainHandler.postDelayed(tickRunnable, nextDelayMs)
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
        val firstScan = lastQueryAt == 0L || now < lastQueryAt
        val begin = if (firstScan) {
            now - FIRST_LOOKBACK_MS
        } else {
            maxOf(lastQueryAt - 5000L, now - FOREGROUND_LOOKBACK_MS)
        }
        var foundResume = false
        val events = try {
            usm.eventsBetween(begin, now, UsageEvents.Event.ACTIVITY_RESUMED)
        } catch (_: Exception) {
            null
        }
        if (events == null && !isUsageAccessGranted(this)) {
            checkedAt = -1L
            return null
        }
        if (events != null) {
            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                if (event.eventType == UsageEvents.Event.ACTIVITY_RESUMED) {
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
        if (events != null) lastQueryAt = now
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

    private fun appLabel(pkg: String): String {
        if (labelPkg == pkg) return labelText
        labelText = try {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) {
            return pkg
        }
        if (watchingPackages && receiverRegistered) labelPkg = pkg
        return labelText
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

    /** "12m", "1h" or "1h 8m" in the same style as the Reclaim list. */
    private fun fmtDuration(ms: Long): String {
        val totalMin = ms / 60_000L
        val hours = totalMin / 60
        val mins = totalMin % 60
        return when {
            hours > 0 && mins > 0L -> "${hours}h ${mins}m"
            hours > 0 -> "${hours}h"
            else -> "${mins}m"
        }
    }

    private fun cancelScreenTimeNotification() {
        try {
            NotificationManagerCompat.from(this).cancel(SCREEN_NOTIFICATION_ID)
        } catch (_: Exception) {
        }
    }

    /**
     * Screen-time alert on entering a categorized app: that app's today
     * minutes on the title line, device total today underneath. One
     * persistent notification (same id, ongoing) pinned in the silent
     * shade section while that app is in front; leaving it clears the
     * alert, entering another categorized app replaces it. Computed only
     * on the switch.
     */
    private fun maybeNotifyScreenTime(
        fg: String, settings: EnforcementStore.Settings, rows: EnforcementStore.DailyRows?,
    ) {
        if (fg == lastNotifiedFgPkg) return
        val categorized = fg != packageName && settings.apps.containsKey(fg)
        val goneHome = fg == packageName || isHomePackage(fg)
        if (!categorized && !goneHome) {
            // Transient system window over the still-open app: keep showing it.
            return
        }
        // Left the previously notified app (or entering a new categorized
        // one): clear the stale alert first; re-post below if categorized.
        lastNotifiedFgPkg = null
        if (!categorized) {
            cancelScreenTimeNotification()
            return
        }
        lastNotifiedFgPkg = fg
        try {
            val today = EnforcementStore.todayScreenTime(this, ledger, rows)
            val appMs = today.perAppMs[fg] ?: 0L
            val openIntent = PendingIntent.getActivity(
                this,
                0,
                Intent(this, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            val notification = NotificationCompat.Builder(this, SCREEN_CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("${appLabel(fg)} \u00B7 ${fmtDuration(appMs)} today")
                .setContentText("Total screen time today: ${fmtDuration(today.totalMs)}")
                .setContentIntent(openIntent)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_STATUS)
                .setSilent(true)
                // Pinned in the silent section: ongoing, not auto-cancelled,
                // no timeout. Replaced in place on the next app switch.
                .setOngoing(true)
                .setAutoCancel(false)
                .build()
            NotificationManagerCompat.from(this).notify(SCREEN_NOTIFICATION_ID, notification)
        } catch (e: Exception) {
            Log.w(TAG, "screen time notify failed: ${e.message}")
        }
    }

    /**
     * Rules evaluated against the current foreground package:
     *   In focus:  Distracting -> block (unless allowed for this session),
     *              Need Friction -> launch-delay card (optional skip),
     *              Useful / allow-listed -> nothing
     *   Outside focus (break or no session): Distracting -> launch-delay
     *              card, everything else (Need Friction included) -> nothing
     */
    private fun evaluateEnforcement(
        pkg: String,
        settings: EnforcementStore.Settings,
        inFocus: Boolean,
        share: (EnforcementStore.DailyRows) -> Unit,
    ) {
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
        if (!inFocus) {
            // Outside focus (break or no session): only Distracting apps get
            // the wait card; Need Friction and everything else is untouched.
            if (app != null && app.category == "Distracting") {
                val label = appLabel(pkg)
                if (enforcementFgPkg != pkg) {
                    enforcementFgPkg = pkg
                    delayPassedPkgF = null
                }
                // P8F-20 daily limit gate (outside focus only; 0 = no limit):
                // at the effective limit, offer borrowing from tomorrow, or
                // hard-lock once the borrow cap is used up. Checked before
                // the wait card so crossing the limit mid-use also stops.
                if (app.limitMinutes > 0) {
                    val usedMs = EnforcementStore.todayUsedMs(this, pkg, limit,
                        EnforcementStore.effectiveBaseMinutes(this, pkg, app) * 60_000L, share)
                    EnforcementStore.recordBorrowUsed(this, pkg, app, usedMs)
                    if (usedMs >= EnforcementStore.effectiveLimitMs(this, pkg, app)) {
                        val borrowLeft = EnforcementStore.borrowRemainingMinutes(this, pkg, app)
                        if (borrowLeft > 0) {
                            blockOverlay.showBorrowOffer(pkg, label, borrowLeft)
                        } else {
                            blockOverlay.showHardLock(
                                pkg,
                                label,
                                "Daily limit reached. It resets at midnight.",
                            )
                        }
                        return
                    }
                }
                if (delayPassedPkgF != pkg) {
                    blockOverlay.showDelay(pkg, label, app.allowSkipDelay)
                } else if (blockOverlay.isShowing()) {
                    blockOverlay.hideOverlay()
                }
            } else {
                if (blockOverlay.isShowing()) blockOverlay.hideOverlay()
                enforcementFgPkg = null
            }
            return
        }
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
