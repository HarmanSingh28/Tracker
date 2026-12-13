package com.odyssey.tracker

import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.max
import kotlin.math.sin

/**
 * D10 enforcement shared state: the Reclaim settings mirrored from the web
 * layer plus the Focus-session window the native watcher reads. Blocking and
 * friction run only while a session is live; all of it is local-device only
 * (ADR 0014).
 *
 * The reels borrow/cooldown keys are kept for the parked BP-1 counter; no
 * focus-tier code reads them.
 */
object EnforcementStore {

    private const val PREFS = "odyssey_prefs"
    const val KEY_ENFORCEMENT_JSON = "reclaim_enforcement_json"
    private const val KEY_FOCUS_RUNNING = "focus_session_running"
    private const val KEY_FOCUS_END = "focus_session_end_at"
    private const val KEY_REELS_ACTIVE = "reels_active_limit"
    private const val KEY_REELS_PENDING = "reels_pending_limit"
    private const val KEY_REELS_PENDING_DATE = "reels_pending_date"
    private const val KEY_COOLDOWN_UNTIL = "reels_cooldown_until"
    private const val KEY_TODAY_COUNT = "reels_today_count"

    private val DATE_FORMAT = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())

    data class AppEnforcement(
        val category: String,
        val limitMinutes: Int,
        val allowSkipDelay: Boolean,
        val productiveCheck: Boolean,
        val milestoneNudges: Boolean,
        val allowFocusSession: Boolean,
    )

    data class Settings(
        val apps: Map<String, AppEnforcement>,
        val focusAllowed: Set<String>,
        /** True when the web layer has synced settings at least once. */
        val present: Boolean,
        /** Reclaim master toggle from the web layer (default on). */
        val enabled: Boolean,
        /** P8F-18: silence categorized app notifications during focus phases. */
        val blockNotificationsEnabled: Boolean = false,
        /** P8F-18: also silence Need Friction apps, not only Distracting ones. */
        val blockNotificationsIncludeFriction: Boolean = false,
    )

    @Volatile
    private var cachedRaw: String? = null

    @Volatile
    private var cached: Settings? = null

    private fun prefsOf(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized
    fun load(context: Context): Settings {
        val raw = prefsOf(context).getString(KEY_ENFORCEMENT_JSON, null)
        val hit = cached
        if (raw == cachedRaw && hit != null) return hit
        val parsed = parse(raw)
        cachedRaw = raw
        cached = parsed
        return parsed
    }

    private fun parse(raw: String?): Settings {
        if (raw.isNullOrBlank()) return Settings(emptyMap(), emptySet(), false, false)
        return try {
            val obj = JSONObject(raw)
            val appsObj = obj.optJSONObject("apps") ?: JSONObject()
            val map = mutableMapOf<String, AppEnforcement>()
            for (key in appsObj.keys()) {
                val a = appsObj.optJSONObject(key) ?: continue
                map[key] = AppEnforcement(
                    category = a.optString("category", "Useful"),
                    // 0 means no daily limit (P8F-20 picker); otherwise 5..300.
                    limitMinutes = a.optInt("limit", 30).let {
                        if (it <= 0) 0 else it.coerceIn(5, 300)
                    },
                    allowSkipDelay = a.optBoolean("allowSkipDelay", false),
                    productiveCheck = a.optBoolean("productiveCheck", false),
                    milestoneNudges = a.optBoolean("milestoneNudges", false),
                    allowFocusSession = a.optBoolean("allowFocusSession", false),
                )
            }
            val focusAllowed = mutableSetOf<String>()
            val arr = obj.optJSONArray("focusAllowed")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    arr.optString(i).takeIf { it.isNotEmpty() }?.let { focusAllowed.add(it) }
                }
            }
            Settings(
                map,
                focusAllowed,
                true,
                obj.optBoolean("enabled", true),
                obj.optBoolean("blockNotificationsEnabled", false),
                obj.optBoolean("blockNotificationsIncludeFriction", false),
            )
        } catch (_: Exception) {
            Settings(emptyMap(), emptySet(), false, false)
        }
    }

    fun dateString(offsetDays: Int = 0): String {
        val calendar = Calendar.getInstance()
        calendar.add(Calendar.DAY_OF_YEAR, offsetDays)
        return DATE_FORMAT.format(calendar.time)
    }

    fun midnightTonight(): Long {
        val calendar = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            add(Calendar.DAY_OF_YEAR, 1)
        }
        return calendar.timeInMillis
    }

    fun focusActive(context: Context): Boolean {
        val prefs = prefsOf(context)
        if (!prefs.getBoolean(KEY_FOCUS_RUNNING, false)) return false
        // Paused keeps the session (and its restrictions); only the clock froze.
        if (prefs.getBoolean("focus_session_paused", false)) return true
        // A stopwatch has no end time; the running flag plus the web Stop is
        // its only stop signal. Countdown modes end at their stored end time.
        if (prefs.getString("focus_session_mode", "timer") == "stopwatch") return true
        return prefs.getLong(KEY_FOCUS_END, 0L) > System.currentTimeMillis()
    }

    /** True only during an actual focus phase (not a break, not ended). */
    fun focusPhaseActive(context: Context): Boolean {
        val prefs = prefsOf(context)
        if (!prefs.getBoolean(KEY_FOCUS_RUNNING, false)) return false
        // Paused in a focus phase is still a focus phase for enforcement.
        if (prefs.getBoolean("focus_session_paused", false)) {
            return prefs.getString("focus_session_phase", "focus") != "break"
        }
        if (prefs.getString("focus_session_mode", "timer") == "stopwatch") return true
        if (prefs.getLong(KEY_FOCUS_END, 0L) <= System.currentTimeMillis()) return false
        return prefs.getString("focus_session_phase", "focus") != "break"
    }

    data class TodayScreenTime(
        val perAppMs: Map<String, Long>,
        val totalMs: Long,
    )

    /**
     * Today's foreground time per package plus the device total, computed
     * the same way as the Reclaim report: event-sum from midnight, raised
     * to the system daily bucket where that is higher (the bucket lags on
     * the in-progress day, events can miss a close). Computed on demand
     * (app switches), never per tick.
     */
    fun todayScreenTime(context: Context): TodayScreenTime {
        val usage = context.getSystemService(Context.USAGE_STATS_SERVICE)
            as? UsageStatsManager ?: return TodayScreenTime(emptyMap(), 0L)
        val calendar = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val midnight = calendar.timeInMillis
        val now = System.currentTimeMillis()
        val eventMs = HashMap<String, Long>()
        try {
            val events = usage.queryEvents(midnight, now)
            if (events != null) {
                val activeStart = HashMap<String, Long>()
                val event = UsageEvents.Event()
                while (events.hasNextEvent()) {
                    events.getNextEvent(event)
                    val who = event.packageName ?: continue
                    when (event.eventType) {
                        UsageEvents.Event.ACTIVITY_RESUMED -> {
                            val closing = activeStart.keys.filter { it != who }.toList()
                            for (other in closing) {
                                val started = activeStart.remove(other)
                                if (started != null && event.timeStamp > started) {
                                    eventMs[other] = (eventMs[other] ?: 0L) + (event.timeStamp - started)
                                }
                            }
                            if (!activeStart.containsKey(who)) {
                                activeStart[who] = maxOf(midnight, event.timeStamp)
                            }
                        }
                        UsageEvents.Event.ACTIVITY_PAUSED,
                        UsageEvents.Event.ACTIVITY_STOPPED -> {
                            val started = activeStart.remove(who)
                            if (started != null && event.timeStamp > started) {
                                eventMs[who] = (eventMs[who] ?: 0L) + (event.timeStamp - started)
                            }
                        }
                        UsageEvents.Event.SCREEN_NON_INTERACTIVE,
                        UsageEvents.Event.DEVICE_SHUTDOWN -> {
                            for ((pkg, started) in activeStart) {
                                if (event.timeStamp > started) {
                                    eventMs[pkg] = (eventMs[pkg] ?: 0L) + (event.timeStamp - started)
                                }
                            }
                            activeStart.clear()
                        }
                    }
                }
                for ((pkg, started) in activeStart) {
                    if (now > started) eventMs[pkg] = (eventMs[pkg] ?: 0L) + (now - started)
                }
            }
        } catch (_: Exception) {
        }
        val bucketMs = HashMap<String, Long>()
        try {
            val tomorrow = midnight + 24 * 60 * 60 * 1000L
            val buckets = usage.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, midnight, tomorrow)
            for (entry in buckets.orEmpty()) {
                val mid = (entry.firstTimeStamp + entry.lastTimeStamp) / 2L
                if (mid in midnight until tomorrow) {
                    bucketMs[entry.packageName] = maxOf(0L, entry.totalTimeInForeground)
                }
            }
        } catch (_: Exception) {
        }
        val perApp = (eventMs.keys + bucketMs.keys)
            .associateWith { maxOf(eventMs[it] ?: 0L, bucketMs[it] ?: 0L) }
        return TodayScreenTime(perApp, perApp.values.sum())
    }

    private val usedCacheLock = Any()
    private var cachedUsedPkg: String? = null
    private var cachedUsedMs = 0L
    private var cachedUsedAt = 0L

    /** Today's foreground minutes from the system daily bucket, 0 when unavailable. Cached briefly. */
    fun todayUsedMs(context: Context, pkg: String): Long {
        val now = System.currentTimeMillis()
        synchronized(usedCacheLock) {
            if (cachedUsedPkg == pkg && now - cachedUsedAt < 5000L) return cachedUsedMs
        }
        val usage = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return 0L
        val calendar = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val start = calendar.timeInMillis
        val stats = try {
            usage.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, now)
        } catch (_: Exception) {
            null
        } ?: return 0L
        var best = 0L
        for (entry in stats) {
            if (entry.packageName != pkg) continue
            val mid = (entry.firstTimeStamp + entry.lastTimeStamp) / 2L
            if (mid in start..now) {
                best = max(best, entry.totalTimeInForeground)
            }
        }
        synchronized(usedCacheLock) {
            cachedUsedPkg = pkg
            cachedUsedMs = best
            cachedUsedAt = now
        }
        return best
    }

    private fun borrowKey(pkg: String, date: String) = "borrow_used_${pkg}_$date"
    private fun grantKey(pkg: String, date: String) = "borrow_grant_${pkg}_$date"

    /** Base daily limit for today after deducting yesterday's borrowed minutes. */
    fun effectiveBaseMinutes(context: Context, pkg: String, app: AppEnforcement): Int {
        if (app.limitMinutes <= 0) return 0
        val deducted = prefsOf(context).getInt(borrowKey(pkg, dateString(-1)), 0)
        return max(5, app.limitMinutes - deducted)
    }

    /** Effective limit today including any borrow granted today, in milliseconds. */
    fun effectiveLimitMs(context: Context, pkg: String, app: AppEnforcement): Long {
        val grant = prefsOf(context).getInt(grantKey(pkg, dateString(0)), 0)
        return (effectiveBaseMinutes(context, pkg, app) + grant) * 60_000L
    }

    /** Minutes of today's cap still available to borrow (50% of the base limit). */
    fun borrowRemainingMinutes(context: Context, pkg: String, app: AppEnforcement): Int {
        val cap = app.limitMinutes / 2
        val granted = prefsOf(context).getInt(grantKey(pkg, dateString(0)), 0)
        return max(0, cap - granted)
    }

    /** Grants all remaining borrowable minutes for today. Returns minutes granted. */
    fun grantBorrow(context: Context, pkg: String, app: AppEnforcement): Int {
        val remaining = borrowRemainingMinutes(context, pkg, app)
        if (remaining <= 0) return 0
        val key = grantKey(pkg, dateString(0))
        val prefs = prefsOf(context)
        val total = prefs.getInt(key, 0) + remaining
        prefs.edit().putInt(key, total).apply()
        return remaining
    }

    /** Records minutes used beyond today's base-effective limit as borrowed (for tomorrow's deduction). */
    fun recordBorrowUsed(context: Context, pkg: String, app: AppEnforcement, usedMs: Long) {
        val baseMs = effectiveBaseMinutes(context, pkg, app) * 60_000L
        val beyondMs = usedMs - baseMs
        if (beyondMs <= 0) return
        val minutes = ((beyondMs + 59_999L) / 60_000L).toInt()
        val key = borrowKey(pkg, dateString(0))
        val prefs = prefsOf(context)
        if (minutes > prefs.getInt(key, 0)) {
            prefs.edit().putInt(key, minutes).apply()
        }
    }

    // --- Reels limit + borrow ---

    fun reelsConfiguredLimit(context: Context): Int {
        val prefs = prefsOf(context)
        val today = dateString(0)
        val pending = prefs.getInt(KEY_REELS_PENDING, -1)
        val pendingDate = prefs.getString(KEY_REELS_PENDING_DATE, "") ?: ""
        if (pending in 10..50 && pendingDate.isNotEmpty() && pendingDate < today) {
            prefs.edit()
                .putInt(KEY_REELS_ACTIVE, pending)
                .putInt(KEY_REELS_PENDING, -1)
                .remove(KEY_REELS_PENDING_DATE)
                .apply()
            return pending
        }
        return prefs.getInt(KEY_REELS_ACTIVE, 25).coerceIn(10, 50)
    }

    /** Today's effective reels limit: configured limit minus yesterday's borrowed reels. */
    fun reelsEffectiveLimit(context: Context): Int {
        val configured = reelsConfiguredLimit(context)
        val borrowedYesterday = prefsOf(context).getInt("reels_borrowed_${dateString(-1)}", 0)
        return max(10, configured - borrowedYesterday)
    }

    fun reelsBorrowedToday(context: Context): Int =
        prefsOf(context).getInt("reels_borrowed_${dateString(0)}", 0)

    fun setReelsBorrowedToday(context: Context, value: Int) {
        prefsOf(context).edit().putInt("reels_borrowed_${dateString(0)}", value).apply()
    }

    /** Borrow cap for reels: half of the configured limit. */
    fun reelsBorrowCap(context: Context): Int = reelsConfiguredLimit(context) / 2

    fun cooldownUntil(context: Context): Long =
        prefsOf(context).getLong(KEY_COOLDOWN_UNTIL, 0L)

    fun setCooldownUntil(context: Context, until: Long) {
        prefsOf(context).edit().putLong(KEY_COOLDOWN_UNTIL, until).apply()
    }

    fun todayReelCount(context: Context): Int =
        prefsOf(context).getInt(KEY_TODAY_COUNT, 0)
}

/**
 * Full-screen enforcement cards drawn by the focus watcher (no Accessibility
 * service involved): focus-session block and launch delay are the modes the
 * focus tier uses; limit/borrow modes run outside focus for Distracting
 * apps with a daily limit (P8F-20). One card at a time.
 */
class BlockOverlayController(
    private val service: Service,
    private val handler: Handler,
    private val onCloseApp: () -> Unit,
    private val onUrgent: (String) -> Unit,
    private val onBorrow: (String) -> Unit,
    private val onDelayPassed: (String) -> Unit,
) {
    enum class Mode { FOCUS_BLOCK, DELAY, LIMIT, BORROW_OFFER, HARD_LOCK, COOLDOWN }

    private var windowManager: WindowManager? = null
    private var rootView: FrameLayout? = null
    private var dotView: View? = null
    private var countdownView: TextView? = null
    private var mode: Mode? = null
    private var pkg: String? = null
    private var countdownEndAt = 0L

    private var milestoneView: View? = null
    private var milestoneHide: Runnable? = null

    private val tickRunnable = object : Runnable {
        override fun run() {
            if (rootView == null) return
            updateCountdown()
            handler.postDelayed(this, 250L)
        }
    }

    fun isShowing(): Boolean = rootView != null

    fun isMilestoneShowing(): Boolean = milestoneView != null

    fun isShowingFor(packageName: String): Boolean = rootView != null && pkg == packageName

    fun currentMode(): Mode? = mode

    private fun density(): Float = service.resources.displayMetrics.density

    private fun dp(value: Int): Int = (value * density()).toInt()

    private fun ensureWindowManager() {
        if (windowManager == null) {
            windowManager = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
        }
    }

    private fun showRoot(): FrameLayout {
        ensureWindowManager()
        rootView?.let { return it }
        val root = FrameLayout(service).apply {
            setBackgroundColor(0xFF17102B.toInt())
            // Cards fade in (see buildContent): start transparent.
            alpha = 0f
        }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O)
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            else
                @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT,
        )
        params.gravity = Gravity.CENTER
        try {
            windowManager?.addView(root, params)
        } catch (e: Exception) {
            // Not showing: leave rootView null so isShowing() stays honest and
            // the next tick retries instead of believing a card is up.
            android.util.Log.e("OdysseyBlock", "overlay add failed: ${e.message}")
            return root
        }
        rootView = root
        handler.post(tickRunnable)
        return root
    }

    private fun roundedBackground(color: Int, radiusDp: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusDp * density()
            setColor(color)
        }

    private fun labelText(text: String, sizeSp: Float, color: Int, bold: Boolean = false): TextView =
        TextView(service).apply {
            this.text = text
            textSize = sizeSp
            setTextColor(color)
            gravity = Gravity.CENTER_HORIZONTAL
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        }

    private fun pillButton(text: String, primary: Boolean, action: () -> Unit): Button =
        Button(service).apply {
            this.text = text
            textSize = 15f
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            if (primary) {
                setTextColor(Color.WHITE)
                background = roundedBackground(0xFF6C00FF.toInt(), 8)
            } else {
                setTextColor(0xFFB9A8E8.toInt())
                background = roundedBackground(Color.TRANSPARENT, 8)
            }
            setPadding(dp(24), dp(10), dp(24), dp(10))
            setOnClickListener { action() }
        }

    private fun buildContent(
        title: String,
        message: String,
        primaryText: String?,
        primaryAction: (() -> Unit)?,
        showClose: Boolean = true,
    ): LinearLayout {
        val root = showRoot()
        root.removeAllViews()
        dotView = null
        countdownView = null

        val column = LinearLayout(service).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(36), dp(24), dp(36), dp(24))
        }
        val columnParams = FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT,
            FrameLayout.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER,
        )
        column.layoutParams = columnParams

        val dot = View(service).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(8).toFloat()
                setColor(0xFF6C00FF.toInt())
            }
        }
        dot.layoutParams = LinearLayout.LayoutParams(dp(54), dp(54)).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            bottomMargin = dp(20)
        }
        dotView = dot
        column.addView(dot)

        if (title.isNotEmpty()) {
            column.addView(labelText(title, 20f, Color.WHITE, bold = true))
        }
        val messageView = labelText(message, 16f, 0xFFD8D0E8.toInt())
        messageView.layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply { topMargin = dp(10) }
        column.addView(messageView)

        val countdown = labelText("", 30f, 0xFFCDB4FF.toInt(), bold = true)
        countdown.layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply { topMargin = dp(14) }
        countdownView = countdown
        column.addView(countdown)

        if (primaryText != null && primaryAction != null) {
            val button = pillButton(primaryText, primary = true, primaryAction)
            button.layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(22) }
            column.addView(button)
        }
        if (showClose) {
            val close = pillButton("Close app", primary = false) {
                hideOverlay()
                onCloseApp()
            }
            close.layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(6) }
            column.addView(close)
        }
        root.addView(column)
        // Fade the card in: gentler when it appears over an app the user is
        // already inside (e.g. right at a break-to-focus flip) than a pop.
        root.animate().alpha(1f).setDuration(350).start()
        return column
    }

    fun showFocusBlock(packageName: String, label: String) {
        if (mode == Mode.FOCUS_BLOCK && pkg == packageName && rootView != null) return
        mode = Mode.FOCUS_BLOCK
        pkg = packageName
        countdownEndAt = 0L
        buildContent(
            title = label,
            message = "You cannot access this app in focus session",
            primaryText = null,
            primaryAction = null,
        )
    }

    fun showDelay(packageName: String, label: String, allowSkip: Boolean) {
        if (mode == Mode.DELAY && pkg == packageName && rootView != null) return
        mode = Mode.DELAY
        pkg = packageName
        countdownEndAt = System.currentTimeMillis() + DELAY_MS
        buildContent(
            title = label,
            message = "Close this app as soon as you finish your work",
            primaryText = if (allowSkip) "Skip wait" else null,
            primaryAction = if (allowSkip) ({ finishDelay() }) else null,
        )
        updateCountdown()
    }

    fun showLimit(packageName: String, label: String) {
        if (mode == Mode.LIMIT && pkg == packageName && rootView != null) return
        mode = Mode.LIMIT
        pkg = packageName
        countdownEndAt = 0L
        buildContent(
            title = label,
            message = "Daily limit reached",
            primaryText = "I urgently need to use this app",
            primaryAction = { onUrgent(packageName) },
        )
    }

    fun showBorrowOffer(packageName: String, label: String, capMinutes: Int) {
        if (mode == Mode.BORROW_OFFER && pkg == packageName && rootView != null) return
        mode = Mode.BORROW_OFFER
        pkg = packageName
        countdownEndAt = 0L
        buildContent(
            title = label,
            message = "Borrow up to $capMinutes minutes from tomorrow's limit?",
            primaryText = "Borrow from tomorrow",
            primaryAction = { onBorrow(packageName) },
        )
    }

    fun showHardLock(packageName: String, label: String, message: String) {
        if (mode == Mode.HARD_LOCK && pkg == packageName && rootView != null) return
        mode = Mode.HARD_LOCK
        pkg = packageName
        countdownEndAt = 0L
        buildContent(title = label, message = message, primaryText = null, primaryAction = null)
    }

    fun showCooldown(untilMs: Long) {
        if (mode == Mode.COOLDOWN && rootView != null && countdownEndAt == untilMs) return
        mode = Mode.COOLDOWN
        pkg = null
        countdownEndAt = untilMs
        buildContent(
            title = "Reels on pause",
            message = "Take a breath. Reels resume when the countdown ends.",
            primaryText = null,
            primaryAction = null,
        )
        updateCountdown()
    }

    fun showMilestone(text: String) {
        hideMilestone()
        ensureWindowManager()
        val card = LinearLayout(service).apply {
            orientation = LinearLayout.HORIZONTAL
            background = roundedBackground(0xFF241A3E.toInt(), 8)
            setPadding(dp(18), dp(10), dp(18), dp(10))
            val tv = TextView(service).apply {
                this.text = text
                textSize = 14f
                setTextColor(Color.WHITE)
            }
            addView(tv)
            setOnClickListener { hideMilestone() }
        }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O)
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            else
                @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT,
        )
        params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        params.y = dp(72)
        try {
            windowManager?.addView(card, params)
            milestoneView = card
            val hide = Runnable { hideMilestone() }
            milestoneHide = hide
            handler.postDelayed(hide, MILESTONE_HIDE_MS)
        } catch (e: Exception) {
            android.util.Log.e("OdysseyBlock", "milestone add failed: ${e.message}")
        }
    }

    fun hideMilestone() {
        milestoneHide?.let { handler.removeCallbacks(it) }
        milestoneHide = null
        milestoneView?.let { view ->
            try {
                windowManager?.removeView(view)
            } catch (_: Exception) {
            }
        }
        milestoneView = null
    }

    fun hideOverlay() {
        handler.removeCallbacks(tickRunnable)
        rootView?.let { view ->
            try {
                windowManager?.removeView(view)
            } catch (_: Exception) {
            }
        }
        rootView = null
        dotView = null
        countdownView = null
        mode = null
        pkg = null
        countdownEndAt = 0L
    }

    fun hideAll() {
        hideOverlay()
        hideMilestone()
    }

    private fun finishDelay() {
        val finishedPkg = pkg
        hideOverlay()
        if (finishedPkg != null) onDelayPassed(finishedPkg)
    }

    private fun updateCountdown() {
        val dot = dotView
        if (dot != null) {
            val scale = 1f + 0.13f * sin(System.currentTimeMillis() / 700.0).toFloat()
            dot.scaleX = scale
            dot.scaleY = scale
        }
        if (countdownEndAt <= 0L) return
        val remaining = countdownEndAt - System.currentTimeMillis()
        if (remaining <= 0L) {
            when (mode) {
                Mode.DELAY -> finishDelay()
                Mode.COOLDOWN -> hideOverlay()
                else -> Unit
            }
            return
        }
        val view = countdownView ?: return
        view.text = when (mode) {
            Mode.DELAY -> "${(remaining + 999L) / 1000L}s"
            Mode.COOLDOWN -> formatRemaining(remaining)
            else -> view.text
        }
    }

    private fun formatRemaining(ms: Long): String {
        val totalSeconds = (ms + 999L) / 1000L
        val hours = totalSeconds / 3600L
        val minutes = (totalSeconds % 3600L) / 60L
        val seconds = totalSeconds % 60L
        return if (hours > 0) {
            "%d:%02d:%02d".format(hours, minutes, seconds)
        } else {
            "%d:%02d".format(minutes, seconds)
        }
    }

    private companion object {
        private const val DELAY_MS = 10_000L
        private const val MILESTONE_HIDE_MS = 6_000L
    }
}
