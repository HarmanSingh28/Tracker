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
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * BP-1 fallback tier: Regain-style polling enforcement (focus block, launch
 * delay, daily limits, milestones) plus the payment-hide watcher, active only
 * while the Accessibility service is unavailable. Reel *counting* is exact-tier
 * only (owner decision): this tier never estimates counts. It stands down by
 * itself the moment the Accessibility service is enabled/bound.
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
        private const val KEY_PENDING_ENABLE_AT = "a11y_pending_enable_at"
        private const val KEY_ENABLE_STAGE = "a11y_enable_stage"
        private const val KEY_RECOVERY_NOTIF_AT = "a11y_recovery_notif_at"
        private const val RECOVERY_CHANNEL_ID = "a11y_recovery"
        private const val RECOVERY_NOTIF_ID = 4102
        private const val BIND_TIMEOUT_MS = 6000L

        private val TRACKED_PACKAGES = setOf(
            "com.zhiliaoapp.musically",
            "com.ss.android.ugc.trill",
            "com.google.android.youtube",
            "com.instagram.android",
            "com.snapchat.android",
            "com.facebook.katana",
        )

        // Exact-tier only: no estimate counting state in this tier.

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
    private var usageStatsManager: UsageStatsManager? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var destroyed = false

    private var suspended = false
    private var sessionPkg: String? = null

    // --- Polling enforcement (Regain-style whole-app blocking without Accessibility) ---
    private lateinit var blockOverlay: BlockOverlayController
    private var enforcementFgPkg: String? = null
    private var delayPassedPkgF: String? = null
    private var milestoneEntryUsedMs = 0L
    private var milestoneEntryAt = 0L
    private var nextMilestoneMinutes: Int? = null
    private var lastFgPkg: String? = null
    private var lastQueryAt = 0L
    private var paymentHiddenSince = 0L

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
                Intent.ACTION_USER_PRESENT -> {
                    // Unlock: tick immediately so the desired Accessibility
                    // state (off for payment/launchpad, on otherwise) applies
                    // before the unlocked app's first check wherever possible.
                    suspended = false
                    mainHandler.removeCallbacks(tickRunnable)
                    mainHandler.post(tickRunnable)
                }
            }
        }
    }
    private var receiverRegistered = false

    // No audio callback: exact-tier counting only.

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        blockOverlay = BlockOverlayController(
            service = this,
            handler = mainHandler,
            onCloseApp = { goHome() },
            onUrgent = { pkg ->
                val app = EnforcementStore.load(this).apps[pkg]
                if (app != null) {
                    blockOverlay.showBorrowOffer(
                        pkg,
                        appLabel(pkg),
                        EnforcementStore.borrowRemainingMinutes(this, pkg, app),
                    )
                }
            },
            onBorrow = { pkg ->
                EnforcementStore.load(this).apps[pkg]?.let {
                    EnforcementStore.grantBorrow(this, pkg, it)
                }
                blockOverlay.hideOverlay()
            },
            onDelayPassed = { pkg ->
                delayPassedPkgF = pkg
                milestoneEntryUsedMs = EnforcementStore.todayUsedMs(this, pkg)
                milestoneEntryAt = System.currentTimeMillis()
                nextMilestoneMinutes = milestoneCandidates().firstOrNull()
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
        Log.d(TAG, "Fallback tier active: usage-stats enforcement (exact counting stays in Accessibility tier)")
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
            .setContentTitle("Odyssey is enforcing limits")
            .setContentText("Accessibility is off — enforcing limits in background")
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
            "Background enforcement (fallback)",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Shows while Odyssey enforces limits without Accessibility"
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun registerScreenReceiver() {
        try {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_USER_PRESENT)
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

    // No audio callback: exact-tier counting only.

    // --- Verified turn-on loop -------------------------------------------------
    // Enabling the component does not guarantee the system binds the service
    // (OEM secure-entry cleanup, stuck "crashed" markers). Every enable is
    // therefore verified: bound within BIND_TIMEOUT_MS clears the pending
    // state; otherwise we re-toggle once, then surface a rate-limited
    // recovery notification instead of failing silently.

    private fun markPendingEnable() {
        if (prefs.getLong(KEY_PENDING_ENABLE_AT, 0L) <= 0L) {
            prefs.edit().putLong(KEY_PENDING_ENABLE_AT, System.currentTimeMillis()).apply()
        }
    }

    private fun clearPendingEnable() {
        if (prefs.getLong(KEY_PENDING_ENABLE_AT, 0L) > 0L ||
            prefs.getInt(KEY_ENABLE_STAGE, 0) != 0
        ) {
            prefs.edit().remove(KEY_PENDING_ENABLE_AT).putInt(KEY_ENABLE_STAGE, 0).apply()
        }
    }

    private fun checkPendingEnable() {
        val pendingAt = prefs.getLong(KEY_PENDING_ENABLE_AT, 0L)
        if (pendingAt <= 0L) return
        val now = System.currentTimeMillis()
        val stage = prefs.getInt(KEY_ENABLE_STAGE, 0)
        if (odysseyAccessibilityBound && stage != 1) {
            Log.d(TAG, "accessibility bound — turn-on verified")
            clearPendingEnable()
            return
        }
        when {
            stage == 1 && now >= pendingAt -> {
                Log.d(TAG, "re-enabling accessibility component (retry)")
                EnforcementStore.setServiceComponentEnabled(this, true)
                prefs.edit()
                    .putLong(KEY_PENDING_ENABLE_AT, now)
                    .putInt(KEY_ENABLE_STAGE, 2)
                    .apply()
            }
            stage == 2 && now - pendingAt >= BIND_TIMEOUT_MS -> {
                notifyAccessibilityRecoveryIfDue()
                prefs.edit().putLong(KEY_PENDING_ENABLE_AT, now).apply()
            }
            stage == 0 && now - pendingAt >= BIND_TIMEOUT_MS -> {
                Log.d(TAG, "accessibility did not bind in ${BIND_TIMEOUT_MS}ms; re-toggling component")
                EnforcementStore.setServiceComponentEnabled(this, false)
                prefs.edit()
                    .putLong(KEY_PENDING_ENABLE_AT, now + 800L)
                    .putInt(KEY_ENABLE_STAGE, 1)
                    .apply()
            }
        }
    }

    private fun notifyAccessibilityRecoveryIfDue() {
        val now = System.currentTimeMillis()
        if (now - prefs.getLong(KEY_RECOVERY_NOTIF_AT, 0L) < 3600_000L) return
        prefs.edit().putLong(KEY_RECOVERY_NOTIF_AT, now).apply()
        try {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return
            if (manager.getNotificationChannel(RECOVERY_CHANNEL_ID) == null) {
                manager.createNotificationChannel(
                    NotificationChannel(
                        RECOVERY_CHANNEL_ID,
                        "Accessibility needed",
                        NotificationManager.IMPORTANCE_DEFAULT,
                    ).apply { description = "Shows when Odyssey's Accessibility service needs re-enabling" },
                )
            }
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            val pi = PendingIntent.getActivity(
                this, 4103, intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            val notification = NotificationCompat.Builder(this, RECOVERY_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_menu_view)
                .setContentTitle("Odyssey Accessibility is off")
                .setContentText("Tap to open settings and turn Odyssey on")
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .build()
            NotificationManagerCompat.from(this).notify(RECOVERY_NOTIF_ID, notification)
            Log.d(TAG, "accessibility recovery notification posted")
        } catch (e: Exception) {
            Log.w(TAG, "recovery notification failed: ${e.message}")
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
            if (odysseyAccessibilityBound && !EnforcementStore.isPaymentHidden(this)) {
                Log.d(TAG, "Accessibility tier active — fallback standing down")
                clearPendingEnable()
                stopSelf()
                return
            }
            if (!isUsageAccessGranted(this)) {
                Log.d(TAG, "usage access not granted — fallback cannot enforce, stopping")
                stopSelf()
                return
            }
            checkPendingEnable()
            if (!suspended) {
                maybeResetDateIfStale()
                val fg = refreshForegroundPackage()
                var restoredNow = false
                var desiredOff = false
                if (fg != null) {
                    // Desired-state gatekeeper (owner design): Accessibility stays
                    // OFF while a payment app or a launchpad surface (launcher,
                    // Recents/shade, intent chooser) is in front, and turns back
                    // ON automatically for any other foreground app. The exact
                    // tier mirrors this instantly when bound; this watcher is
                    // the turn-back-on path while it is unbound.
                    val settingsNow = EnforcementStore.load(this)
                    desiredOff = EnforcementStore.isLaunchpadPackage(fg) ||
                        EnforcementStore.isHideTarget(this, settingsNow, fg)
                    val hiddenByUs = EnforcementStore.isPaymentHidden(this)
                    if (desiredOff && !hiddenByUs) {
                        Log.d(TAG, "foreground ($fg) wants accessibility off; hiding component")
                        EnforcementStore.setServiceComponentEnabled(this, false)
                        clearPendingEnable()
                    } else if (!desiredOff && hiddenByUs) {
                        Log.d(TAG, "foreground ($fg) wants accessibility on; restoring component")
                        EnforcementStore.setServiceComponentEnabled(this, true)
                        markPendingEnable()
                        restoredNow = true
                    } else if (!desiredOff && !odysseyAccessibilityBound) {
                        // Component already enabled (e.g. by MainActivity) but not
                        // bound yet: start the verification window so a failed
                        // turn-on escalates instead of failing silently.
                        markPendingEnable()
                    }
                }
                val tracked = fg?.takeIf { it in TRACKED_PACKAGES }
                if (tracked == null) {
                    if (sessionPkg != null) {
                        Log.d(TAG, "Left target app — ending session")
                        sessionPkg = null
                        hideBubble()
                    }
                } else {
                    if (tracked != sessionPkg) {
                        sessionPkg = tracked
                        Log.d(TAG, "session started: $tracked (fallback tier)")
                    }
                    val cooldownUntil = EnforcementStore.cooldownUntil(this)
                    if (cooldownUntil > System.currentTimeMillis()) {
                        if (!blockOverlay.isShowing() ||
                            blockOverlay.currentMode() == BlockOverlayController.Mode.COOLDOWN
                        ) {
                            blockOverlay.showCooldown(cooldownUntil)
                        }
                        hideBubble()
                    } else {
                        refreshFallbackBubble()
                    }
                }
                if (fg != null && !restoredNow) {
                    evaluateFallbackEnforcement(fg)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "tick failed: ${e.message}")
        }
        if (!destroyed) {
            val hidden = EnforcementStore.isPaymentHidden(this)
            if (hidden && paymentHiddenSince == 0L) paymentHiddenSince = System.currentTimeMillis()
            if (!hidden) paymentHiddenSince = 0L
            val recentlyHidden = hidden && paymentHiddenSince > 0L &&
                System.currentTimeMillis() - paymentHiddenSince < 10 * 60 * 1000L
            val fgApp = lastFgPkg?.let { EnforcementStore.load(this).apps[it] }
            val pendingEnable = prefs.getLong(KEY_PENDING_ENABLE_AT, 0L) > 0L
            val fast = !suspended && (recentlyHidden || pendingEnable ||
                EnforcementStore.focusActive(this) ||
                (fgApp != null && fgApp.category != "Useful"))
            mainHandler.postDelayed(tickRunnable, if (fast) 1000L else TICK_MS)
        }
    }

    /**
     * Latest foreground package from Usage Events. Incremental: after the
     * first full lookback, each tick only scans events since the last tick
     * (with overlap), so 1-second enforcement polls stay cheap.
     */
    private fun refreshForegroundPackage(): String? {
        val usm = usageStatsManager ?: return lastFgPkg
        val now = System.currentTimeMillis()
        val begin = if (lastQueryAt == 0L) {
            now - FOREGROUND_LOOKBACK_MS
        } else {
            maxOf(lastQueryAt - 5000L, now - FOREGROUND_LOOKBACK_MS)
        }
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
                    event.packageName?.toString()?.let { lastFgPkg = it }
                }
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

    private fun milestoneCandidates(): List<Int> = listOf(5, 10, 30, 60, 90, 120)

    private fun nextMilestoneAfter(minutes: Int): Int =
        milestoneCandidates().firstOrNull { it > minutes } ?: minutes + 30

    private fun formatMinutes(minutes: Int): String {
        if (minutes < 60) return "$minutes min"
        val hours = minutes / 60
        val rest = minutes % 60
        return if (rest == 0) "$hours hour" else "$hours hour $rest min"
    }

    /**
     * Polling enforcement (Regain-style whole-app blocking without
     * Accessibility): focus block, launch delay, daily limit, milestones —
     * evaluated against the current foreground package every tick.
     */
    private fun evaluateFallbackEnforcement(pkg: String) {
        val settings = EnforcementStore.load(this)
        val app = settings.apps[pkg]
        if (app == null || app.category == "Useful") {
            if (blockOverlay.isShowing() &&
                blockOverlay.currentMode() != BlockOverlayController.Mode.COOLDOWN
            ) {
                blockOverlay.hideOverlay()
            }
            enforcementFgPkg = null
            return
        }
        val label = appLabel(pkg)
        val entered = enforcementFgPkg != pkg
        if (entered) {
            enforcementFgPkg = pkg
            delayPassedPkgF = null
            milestoneEntryUsedMs = EnforcementStore.todayUsedMs(this, pkg)
            milestoneEntryAt = System.currentTimeMillis()
            nextMilestoneMinutes = milestoneCandidates().firstOrNull()
        }

        if (EnforcementStore.focusActive(this) &&
            app.category == "Distracting" &&
            pkg !in settings.focusAllowed &&
            !app.allowFocusSession
        ) {
            blockOverlay.showFocusBlock(pkg, label)
            return
        }

        if (app.category == "Need Friction" && delayPassedPkgF != pkg) {
            blockOverlay.showDelay(pkg, label, app.allowSkipDelay)
            return
        }

        val usedNowMs = milestoneEntryUsedMs + (System.currentTimeMillis() - milestoneEntryAt)
        if (app.category == "Distracting" &&
            usedNowMs >= EnforcementStore.effectiveLimitMs(this, pkg, app)
        ) {
            EnforcementStore.recordBorrowUsed(this, pkg, app, usedNowMs)
            if (EnforcementStore.borrowRemainingMinutes(this, pkg, app) > 0) {
                blockOverlay.showLimit(pkg, label)
            } else {
                blockOverlay.showHardLock(
                    pkg,
                    label,
                    "Daily limit reached. This app is locked until tomorrow.",
                )
            }
            return
        }

        var next = nextMilestoneMinutes
        while (next != null && usedNowMs >= next * 60_000L) {
            if (!blockOverlay.isShowing()) {
                blockOverlay.showMilestone(
                    "You are using this app for ${formatMinutes(next)}. Is it productive or not?",
                )
            }
            next = nextMilestoneAfter(next)
        }
        nextMilestoneMinutes = next
    }

    // Estimate counting removed (owner decision): exact Accessibility tier only.

    // Estimate counting removed (owner decision): exact Accessibility tier only.

    // Count storage lives in the Accessibility tier only.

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
            Log.d(TAG, "Date changed from '$stored' to '$today'; count reset.")
        }
    }

    // --- Bubble (fallback tier) ---

    private fun refreshFallbackBubble() {
        if (::blockOverlay.isInitialized &&
            (blockOverlay.isShowing() || blockOverlay.isMilestoneShowing())
        ) {
            hideBubble()
            return
        }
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
