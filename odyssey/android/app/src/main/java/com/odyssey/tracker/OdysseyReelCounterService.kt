package com.odyssey.tracker

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.TextView
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * BP-1: opt-in short-form reel scroll counter.
 *
 * Watches a fixed set of short-video packages and counts ONLY short-form video
 * swipes (YouTube Shorts, Instagram Reels, TikTok, Facebook Reels, Snapchat
 * Spotlight) — never long-form videos or general app feeds.
 *
 * Uses structural container view IDs / pager class names only; never reads
 * node text, captions, titles, or screenshots (ADR 0013).
 *
 * Counting model: one count per swipe *burst*. A swipe emits a stream of
 * `TYPE_VIEW_SCROLLED` events while the fling settles; events closer together
 * than [BURST_GAP_MS] belong to the same swipe. A new swipe starts counting
 * again after that quiet gap, with [MIN_COUNT_GAP_MS] as a hard floor.
 *
 * Screen detection is fail-closed: a scroll is only counted when the source
 * view ID or the window's structural container proves a short-form player.
 * If the accessibility tree is momentarily unreadable mid-swipe, the last
 * confirmed short-form state is trusted for [CONFIRM_TTL_MS] so a swipe in
 * progress is not dropped.
 *
 * P8F-8: keeps the live-count bubble visible full-time while in a short-form
 * player, and hides it immediately when switching to long-form or another app.
 */
class OdysseyReelCounterService : AccessibilityService() {

    private companion object {
        private const val TAG = "OdysseyReelCounter"
        private const val PREFS = "odyssey_prefs"
        private const val KEY_ENABLED = "reels_counting_enabled"
        private const val KEY_TODAY_COUNT = "reels_today_count"
        private const val KEY_TODAY_DATE = "reels_today_date"
        private const val KEY_BY_APP = "reels_today_by_app"
        private const val KEY_BY_HOUR = "reels_today_by_hour"
        private const val KEY_BUBBLE_ENABLED = "reels_bubble_enabled"

        /** Scroll events closer than this belong to one swipe; a longer gap starts a new one. */
        private const val BURST_GAP_MS = 650L

        /** Hard floor between two counts, even across separate swipes. */
        private const val MIN_COUNT_GAP_MS = 600L

        /** Trust a confirmed short-form screen this long when the tree goes unreadable. */
        private const val CONFIRM_TTL_MS = 4000L

        /** Minimum interval between full accessibility-tree probes. */
        private const val PROBE_THROTTLE_MS = 900L

        /** Node budget for one probe; short-form containers sit near the root. */
        private const val PROBE_NODE_LIMIT = 700

        private const val PKG_TIKTOK_1 = "com.zhiliaoapp.musically"
        private const val PKG_TIKTOK_2 = "com.ss.android.ugc.trill"
        private const val PKG_YOUTUBE = "com.google.android.youtube"
        private const val PKG_INSTAGRAM = "com.instagram.android"
        private const val PKG_SNAPCHAT = "com.snapchat.android"
        private const val PKG_FACEBOOK = "com.facebook.katana"

        private val TRACKED_PACKAGES = setOf(
            PKG_TIKTOK_1,
            PKG_TIKTOK_2,
            PKG_YOUTUBE,
            PKG_INSTAGRAM,
            PKG_SNAPCHAT,
            PKG_FACEBOOK,
        )

        /**
         * Structural markers that only exist inside a short-form player.
         * Whole-screen segments, never generic words: YouTube's home feed can
         * carry a Shorts *shelf* (`reel_shelf`), which must not count.
         */
        private val YOUTUBE_SHORTS_IDS = arrayOf(
            "reel_recycler",
            "reel_watch",
            "reel_player",
            "reel_pager",
            "shorts_player",
            "shorts_feed",
            "shorts_pager",
        )
        private val INSTAGRAM_REELS_IDS = arrayOf(
            "clips_viewer",
            "clips_video",
            "clips_media",
            "clips_root",
            "reel_viewer",
        )
        private val TIKTOK_FEED_IDS = arrayOf(
            "feed_pager",
            "feed_recycler",
            "main_feed",
            "reel_container",
        )
        private val FACEBOOK_REELS_IDS = arrayOf(
            "reel_viewer",
            "reels_viewer",
            "reels_pager",
            "clips_viewer",
            "video_home_pager",
        )
        private val SNAPCHAT_SPOTLIGHT_IDS = arrayOf(
            "spotlight",
        )

        /**
         * Source IDs of scrollables that are never the short-form pager:
         * comment sheets, profile grids, inboxes, search, stories, DMs.
         */
        private val NEGATIVE_SOURCE_MARKERS = arrayOf(
            "comment",
            "engagement",
            "profile",
            "search",
            "inbox",
            "chat",
            "message",
            "story",
            "grid",
            "explore",
            "notification",
            "activity",
            "settings",
            "draft",
            "editor",
        )

        /** Long-form YouTube watch page: must never be treated as Shorts. */
        private val LONG_FORM_MARKERS = arrayOf(
            "watch_player",
            "next_gen_watch_layout",
            "watch_fragment",
            "related_videos",
        )

        private fun sourceMarkersFor(pkg: String): Array<String> = when (pkg) {
            PKG_YOUTUBE -> YOUTUBE_SHORTS_IDS
            PKG_INSTAGRAM -> INSTAGRAM_REELS_IDS
            PKG_TIKTOK_1, PKG_TIKTOK_2 -> TIKTOK_FEED_IDS
            PKG_FACEBOOK -> FACEBOOK_REELS_IDS
            PKG_SNAPCHAT -> SNAPCHAT_SPOTLIGHT_IDS
            else -> emptyArray()
        }

        private fun positiveIdsFor(pkg: String): Array<String> = when (pkg) {
            PKG_YOUTUBE -> YOUTUBE_SHORTS_IDS
            PKG_INSTAGRAM -> INSTAGRAM_REELS_IDS
            PKG_TIKTOK_1, PKG_TIKTOK_2 -> TIKTOK_FEED_IDS
            PKG_FACEBOOK -> FACEBOOK_REELS_IDS
            PKG_SNAPCHAT -> SNAPCHAT_SPOTLIGHT_IDS
            else -> emptyArray()
        }

        private fun isTransientSystemWindow(pkg: String): Boolean {
            return pkg == "com.android.systemui" ||
                pkg == "android" ||
                pkg.contains("inputmethod") ||
                pkg.contains("keyboard")
        }

        private fun isPagerClass(className: String): Boolean {
            return className.contains("ViewPager", ignoreCase = true) ||
                className.contains("Pager", ignoreCase = true)
        }

        private fun todayString(): String =
            SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
    }

    private enum class Screen { SHORT_FORM, NOT_SHORT_FORM, UNKNOWN }

    private lateinit var prefs: SharedPreferences

    // --- Overlay bubble (P8F-8) ---
    private var windowManager: WindowManager? = null
    private var bubbleView: TextView? = null
    private var bubbleAdded = false

    // --- Screen state ---
    /** True only while a short-form player is known to be on screen. */
    private var shortFormLatched = false
    private var latchedPkg: String? = null
    private var latchedAt = 0L

    private var probePkg: String? = null
    private var probeAt = 0L
    private var probeResult = Screen.UNKNOWN

    private var retryPkg: String? = null

    private val mainHandler = Handler(Looper.getMainLooper())

    private val retryProbe = Runnable {
        val pkg = retryPkg ?: return@Runnable
        if (prefs.getBoolean(KEY_ENABLED, false) && pkg in TRACKED_PACKAGES) {
            applyScreenState(pkg, probeScreen(pkg), allowRetry = false)
        }
    }

    private val prefListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == KEY_ENABLED || key == KEY_BUBBLE_ENABLED) {
            mainHandler.post { refreshBubble() }
        } else if (key == KEY_TODAY_COUNT && bubbleAdded) {
            mainHandler.post {
                bubbleView?.text = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
            }
        }
    }

    // --- Swipe burst state ---
    private var lastScrollAt = 0L
    private var lastCountedAt = 0L

    private val screenOffReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != Intent.ACTION_SCREEN_OFF) return
            shortFormLatched = false
            flushSession()
            hideBubble()
        }
    }

    private var receiverRegistered = false

    override fun onServiceConnected() {
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.registerOnSharedPreferenceChangeListener(prefListener)
        maybeResetDateIfStale()
        registerScreenOffReceiver()
        Log.d(TAG, "Reel counter service connected. Enabled=${prefs.getBoolean(KEY_ENABLED, false)}")
    }

    private fun registerScreenOffReceiver() {
        try {
            val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenOffReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                @Suppress("DEPRECATION")
                registerReceiver(screenOffReceiver, filter)
            }
            receiverRegistered = true
        } catch (e: Exception) {
            Log.w(TAG, "screen-off receiver not registered: ${e.message}")
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        // Re-check opt-in on every event: mid-session toggle takes effect immediately.
        if (!prefs.getBoolean(KEY_ENABLED, false)) {
            shortFormLatched = false
            flushSession()
            hideBubble()
            return
        }

        when (event.eventType) {
            AccessibilityEvent.TYPE_VIEW_SCROLLED -> handleScrollEvent(event)
            AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> handleWindowStateChanged(event)
            AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,
            AccessibilityEvent.TYPE_WINDOWS_CHANGED -> handleWindowContentChanged(event)
        }
    }

    // -------------------------------------------------------------------------
    // Screen detection
    // -------------------------------------------------------------------------

    private fun handleWindowStateChanged(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString()
            ?: rootInActiveWindow?.packageName?.toString()
            ?: return

        if (isTransientSystemWindow(pkg)) {
            // Status bar, keyboard, system dialogs: hide the bubble but keep the
            // short-form latch so returning to the player restores it.
            hideBubble()
            return
        }

        if (pkg !in TRACKED_PACKAGES) {
            setLatched(false)
            flushSession()
            return
        }

        maybeResetDateIfStale()
        // A new window/activity landed: probe immediately, bypassing the cache.
        probeAt = 0L
        applyScreenState(pkg, probeScreen(pkg), allowRetry = true)
    }

    private fun handleWindowContentChanged(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        if (pkg !in TRACKED_PACKAGES) return

        val sourceId = event.source?.viewIdResourceName.orEmpty()
        if (isNegativeSource(sourceId)) return

        val now = System.currentTimeMillis()
        if (sourceMarkersFor(pkg).any { sourceId.contains(it, ignoreCase = true) }) {
            touchLatch(pkg, now)
            return
        }

        // Content churn inside the player does not need a tree probe; only look
        // for a screen change.
        applyScreenState(pkg, probeThrottled(pkg, now), allowRetry = false)
    }

    private fun handleScrollEvent(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        if (pkg !in TRACKED_PACKAGES) return

        // Ignore purely horizontal scrolls (story/tab carousels) on API 28+.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (event.scrollDeltaX != 0 && event.scrollDeltaY == 0) return
        }

        val now = System.currentTimeMillis()
        val sourceId = event.source?.viewIdResourceName.orEmpty()

        if (isNegativeSource(sourceId) ||
            LONG_FORM_MARKERS.any { sourceId.contains(it, ignoreCase = true) }
        ) {
            setLatched(false)
            flushSession()
            return
        }

        val sourceIsShorts = sourceMarkersFor(pkg).any { sourceId.contains(it, ignoreCase = true) }

        // Multi-card feeds (Home, Search, Subscriptions) show 2+ items at once;
        // Shorts/Reels pagers show one item per page. Only trust this signal when
        // the source is not already a proven short-form container: a fast fling
        // through Reels can legitimately report a 2+ index jump.
        if (!sourceIsShorts &&
            event.fromIndex >= 0 && event.toIndex >= 0 &&
            (event.toIndex - event.fromIndex) >= 2
        ) {
            setLatched(false)
            flushSession()
            return
        }

        var detection = if (sourceIsShorts) Screen.SHORT_FORM else detectFromSource(pkg, event)
        if (detection == Screen.UNKNOWN) {
            detection = probeThrottled(pkg, now)
        }
        if (detection == Screen.UNKNOWN && isRecentlyConfirmed(pkg, now)) {
            // Mid-swipe the tree can be unreadable (root null during a pager
            // transition). A swipe that started in a confirmed player belongs
            // to that player; dropping it is how counts went missing.
            detection = Screen.SHORT_FORM
        }

        when (detection) {
            Screen.SHORT_FORM -> {
                maybeResetDateIfStale()
                touchLatch(pkg, now)
                countSwipeIfNewBurst(now, pkg)
            }
            Screen.NOT_SHORT_FORM -> {
                setLatched(false)
                flushSession()
            }
            Screen.UNKNOWN -> {
                lastScrollAt = now
            }
        }
    }

    /** Cheap class-name check for packages whose resource IDs are not stable. */
    private fun detectFromSource(
        pkg: String,
        event: AccessibilityEvent,
    ): Screen {
        val className = event.className?.toString().orEmpty()
        return when (pkg) {
            // YouTube/Instagram have stable container IDs. Counting on a generic
            // RecyclerView would count the home feed, so stay fail-closed.
            PKG_YOUTUBE, PKG_INSTAGRAM -> Screen.UNKNOWN

            // TikTok IDs are obfuscated; its whole feed is the full-screen pager,
            // so any vertical scroll that is not a known sub-screen counts.
            PKG_TIKTOK_1, PKG_TIKTOK_2 -> Screen.SHORT_FORM

            // Facebook/Snapchat: only pager-like scroll sources.
            PKG_FACEBOOK, PKG_SNAPCHAT ->
                if (isPagerClass(className)) Screen.SHORT_FORM else Screen.UNKNOWN

            else -> Screen.UNKNOWN
        }
    }

    /**
     * Walks the active window once and looks for a short-form container ID.
     * Fails closed for YouTube/Instagram (ids are stable there); other packages
     * return UNKNOWN rather than guessing, so the caller keeps its last latch.
     */
    private fun probeScreen(pkg: String): Screen {
        val root = rootInActiveWindow ?: return Screen.UNKNOWN
        val rootPkg = root.packageName?.toString()
        if (rootPkg != null && rootPkg != pkg) return Screen.UNKNOWN

        val positive = positiveIdsFor(pkg)
        var idsSeen = 0
        var sawLongForm = false
        var visited = 0

        val stack = ArrayDeque<AccessibilityNodeInfo>()
        stack.addLast(root)
        while (stack.isNotEmpty() && visited < PROBE_NODE_LIMIT) {
            val node = stack.removeLast()
            visited++
            try {
                val id = node.viewIdResourceName
                if (id != null) {
                    idsSeen++
                    if (positive.any { id.contains(it, ignoreCase = true) }) {
                        return Screen.SHORT_FORM
                    }
                    if (LONG_FORM_MARKERS.any { id.contains(it, ignoreCase = true) }) {
                        sawLongForm = true
                    }
                }
                for (i in 0 until node.childCount) {
                    node.getChild(i)?.let { stack.addLast(it) }
                }
            } catch (_: Exception) {
                // Node tree went stale mid-walk; the caller handles UNKNOWN.
            }
        }

        return when (pkg) {
            PKG_YOUTUBE, PKG_INSTAGRAM ->
                if (idsSeen == 0) Screen.UNKNOWN else Screen.NOT_SHORT_FORM
            else ->
                if (sawLongForm) Screen.NOT_SHORT_FORM else Screen.UNKNOWN
        }
    }

    private fun probeThrottled(pkg: String, now: Long): Screen {
        if (probePkg == pkg && now - probeAt < PROBE_THROTTLE_MS) return probeResult
        val result = probeScreen(pkg)
        probePkg = pkg
        probeAt = now
        probeResult = result
        return result
    }

    private fun applyScreenState(pkg: String, detection: Screen, allowRetry: Boolean) {
        when (detection) {
            Screen.SHORT_FORM -> touchLatch(pkg, System.currentTimeMillis())
            Screen.NOT_SHORT_FORM -> {
                setLatched(false)
                flushSession()
            }
            Screen.UNKNOWN -> {
                if (allowRetry) {
                    // The tree is often still building right after a window change.
                    retryPkg = pkg
                    mainHandler.removeCallbacks(retryProbe)
                    mainHandler.postDelayed(retryProbe, 450L)
                }
            }
        }
    }

    private fun isNegativeSource(sourceId: String): Boolean =
        NEGATIVE_SOURCE_MARKERS.any { sourceId.contains(it, ignoreCase = true) }

    private fun isRecentlyConfirmed(pkg: String, now: Long): Boolean =
        shortFormLatched && latchedPkg == pkg && now - latchedAt <= CONFIRM_TTL_MS

    /** Confirmed short-form: latch on, refresh the confirmation clock, show the bubble. */
    private fun touchLatch(pkg: String, now: Long) {
        latchedAt = now
        if (!shortFormLatched || latchedPkg != pkg) {
            latchedPkg = pkg
            shortFormLatched = true
            retryPkg = null
            mainHandler.removeCallbacks(retryProbe)
            Log.d(TAG, "short-form screen entered: $pkg")
            refreshBubble()
        }
    }

    private fun setLatched(on: Boolean) {
        if (!on) {
            if (shortFormLatched) Log.d(TAG, "short-form screen left")
            shortFormLatched = false
            latchedPkg = null
            latchedAt = 0L
        } else if (!shortFormLatched) {
            shortFormLatched = true
            latchedAt = System.currentTimeMillis()
        }
        refreshBubble()
    }

    // -------------------------------------------------------------------------
    // Counting
    // -------------------------------------------------------------------------

    private fun countSwipeIfNewBurst(now: Long, pkg: String) {
        if (now - lastScrollAt < BURST_GAP_MS) {
            // Same swipe: its fling is still emitting scroll events.
            lastScrollAt = now
            return
        }
        lastScrollAt = now
        if (now - lastCountedAt < MIN_COUNT_GAP_MS) return
        lastCountedAt = now
        incrementCount(pkg)
    }

    private fun flushSession() {
        lastScrollAt = 0L
        lastCountedAt = 0L
    }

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

        if (bubbleAdded) bubbleView?.text = current.toString()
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
        val today = todayString()
        val stored = prefs.getString(KEY_TODAY_DATE, "")
        if (stored != today) {
            prefs.edit()
                .putInt(KEY_TODAY_COUNT, 0)
                .putString(KEY_TODAY_DATE, today)
                .putString(KEY_BY_APP, "{}")
                .putString(KEY_BY_HOUR, "{}")
                .apply()
            flushSession()
            Log.d(TAG, "Date changed from '$stored' to '$today'; count reset.")
        }
    }

    override fun onInterrupt() {
        setLatched(false)
        flushSession()
        Log.d(TAG, "Reel counter service interrupted.")
    }

    // -------------------------------------------------------------------------
    // Live-count bubble (P8F-8)
    // -------------------------------------------------------------------------

    /**
     * Shows the bubble only while counting + bubble opt-in + overlay grant are
     * all on AND a short-form player is actually on screen.
     */
    private fun refreshBubble() {
        val countingEnabled = prefs.getBoolean(KEY_ENABLED, false)
        val bubbleEnabled = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
        val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.provider.Settings.canDrawOverlays(this)
        } else true

        if (countingEnabled && bubbleEnabled && overlayGranted && shortFormLatched) {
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
                PixelFormat.TRANSLUCENT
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
                setPadding((14 * density).toInt(), (8 * density).toInt(), (14 * density).toInt(), (8 * density).toInt())
                background = pill
                contentDescription = "Reels watched today: $countText"
            }
            // Consume touches only inside the pill; taps outside fall through
            // to the app underneath (ADR 0015).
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

    override fun onDestroy() {
        if (::prefs.isInitialized) {
            prefs.unregisterOnSharedPreferenceChangeListener(prefListener)
        }
        if (receiverRegistered) {
            try {
                unregisterReceiver(screenOffReceiver)
            } catch (_: Exception) {
            }
            receiverRegistered = false
        }
        mainHandler.removeCallbacks(retryProbe)
        shortFormLatched = false
        hideBubble()
        flushSession()
        super.onDestroy()
    }
}
