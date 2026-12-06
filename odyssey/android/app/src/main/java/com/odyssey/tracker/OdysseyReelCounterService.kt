package com.odyssey.tracker

import android.accessibilityservice.AccessibilityService
import android.content.Context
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
 * P8F-8: keeps the live-count bubble visible full-time while in a short-form
 * player, and hides it immediately when switching to long-form or another app.
 */
class OdysseyReelCounterService : AccessibilityService() {

    companion object {
        private const val TAG = "OdysseyReelCounter"
        private const val PREFS = "odyssey_prefs"
        private const val KEY_ENABLED = "reels_counting_enabled"
        private const val KEY_TODAY_COUNT = "reels_today_count"
        private const val KEY_TODAY_DATE = "reels_today_date"
        private const val KEY_BY_APP = "reels_today_by_app"
        private const val KEY_BY_HOUR = "reels_today_by_hour"
        private const val KEY_BUBBLE_ENABLED = "reels_bubble_enabled"
        private const val SESSION_TTL_MS = 5000L
        private const val MIN_REEL_INTERVAL_MS = 1500L
        private val DATE_FORMAT = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())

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

        /** YouTube Shorts-only container IDs (absent on Home feed & long-form watch player). */
        private val YOUTUBE_SHORTS_IDS = arrayOf(
            "com.google.android.youtube:id/reel_recycler",
            "com.google.android.youtube:id/reel_watch_player",
            "com.google.android.youtube:id/reel_player_page_container",
            "com.google.android.youtube:id/shorts_player_view",
        )

        /** Instagram Reels-only container IDs (absent on Home feed, Explore grid, & DMs). */
        private val INSTAGRAM_REELS_IDS = arrayOf(
            "com.instagram.android:id/clips_viewer_view_pager",
            "com.instagram.android:id/clips_video_container",
            "com.instagram.android:id/clips_viewer_root",
            "com.instagram.android:id/clips_media_component",
        )

        private fun isTransientSystemWindow(pkg: String): Boolean {
            return pkg == "com.android.systemui" ||
                pkg == "android" ||
                pkg.contains("inputmethod") ||
                pkg.contains("keyboard")
        }
    }

    private lateinit var prefs: SharedPreferences

    // --- Overlay bubble (P8F-8) ---
    private var windowManager: WindowManager? = null
    private var bubbleView: TextView? = null
    private var bubbleAdded = false
    private var inShortForm = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private val pendingHideRunnable = Runnable {
        inShortForm = false
        flushSession()
        hideBubble()
    }

    private val prefListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == KEY_ENABLED || key == KEY_BUBBLE_ENABLED || key == KEY_TODAY_COUNT) {
            mainHandler.post {
                val countingOn = prefs.getBoolean(KEY_ENABLED, false)
                val bubbleOn = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
                if (!countingOn || !bubbleOn) {
                    hideBubble()
                } else if (inShortForm) {
                    updateBubbleForTrackedSession()
                } else if (bubbleAdded) {
                    bubbleView?.text = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
                }
            }
        }
    }

    // --- Session state machine ---
    private var sessionPackage: String? = null
    private var sessionExpiresAt: Long = 0L
    private var lastCountedAt: Long = 0L

    override fun onServiceConnected() {
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.registerOnSharedPreferenceChangeListener(prefListener)
        maybeResetDateIfStale()
        Log.d(TAG, "Reel counter service connected. Enabled=${prefs.getBoolean(KEY_ENABLED, false)}")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        // Re-check opt-in on every event: mid-session toggle takes effect immediately.
        if (!prefs.getBoolean(KEY_ENABLED, false)) {
            inShortForm = false
            hideBubble()
            return
        }

        val eventType = event.eventType

        if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
            eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED
        ) {
            val pkg = event.packageName?.toString()
                ?: rootInActiveWindow?.packageName?.toString()
                ?: return
            if (isTransientSystemWindow(pkg)) return

            if (pkg in TRACKED_PACKAGES) {
                val root = rootInActiveWindow
                // If root is temporarily null during a transition, keep current state (no flicker).
                if (root == null) return
                if (isShortFormScreen(pkg, event = null)) {
                    mainHandler.removeCallbacks(pendingHideRunnable)
                    inShortForm = true
                    maybeResetDateIfStale()
                    updateBubbleForTrackedSession()
                } else if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
                    scheduleHideBubble()
                }
            } else {
                scheduleHideBubble()
            }
            return
        }

        if (eventType != AccessibilityEvent.TYPE_VIEW_SCROLLED) return

        val pkg = event.packageName?.toString() ?: return
        if (pkg !in TRACKED_PACKAGES) return

        // Ignore purely horizontal scrolls (e.g. story/tab carousels) on API 28+.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (event.scrollDeltaX != 0 && event.scrollDeltaY == 0) return
        }

        // If already in Shorts/Reels, trust the active session unless scrolling comments;
        // rootInActiveWindow can be null mid-swipe and must not drop the swipe.
        val shortFormNow = if (inShortForm) {
            !isCommentScroll(event)
        } else {
            isShortFormScreen(pkg, event)
        }
        if (!shortFormNow) return

        mainHandler.removeCallbacks(pendingHideRunnable)
        inShortForm = true
        maybeResetDateIfStale()
        handleScrollEvent(pkg)
        updateBubbleForTrackedSession()
    }

    private fun scheduleHideBubble() {
        mainHandler.removeCallbacks(pendingHideRunnable)
        mainHandler.postDelayed(pendingHideRunnable, 400L)
    }

    private fun isCommentScroll(event: AccessibilityEvent?): Boolean {
        val sourceId = event?.source?.viewIdResourceName ?: ""
        return sourceId.contains("comment", ignoreCase = true) ||
            sourceId.contains("engagement_panel", ignoreCase = true)
    }

    /**
     * Returns true ONLY when the active screen is a short-form player (not a
     * long-form video, home feed, search results, or comment sheet).
     */
    private fun isShortFormScreen(pkg: String, event: AccessibilityEvent?): Boolean {
        val sourceId = event?.source?.viewIdResourceName ?: ""
        if (sourceId.contains("comment", ignoreCase = true) ||
            sourceId.contains("engagement_panel", ignoreCase = true)
        ) {
            return false
        }

        val root = rootInActiveWindow
        return when (pkg) {
            PKG_YOUTUBE -> {
                if (sourceId.contains("reel", ignoreCase = true) ||
                    sourceId.contains("short", ignoreCase = true)
                ) return true
                hasAnyViewId(root, YOUTUBE_SHORTS_IDS)
            }
            PKG_INSTAGRAM -> {
                if (sourceId.contains("clips", ignoreCase = true)) return true
                hasAnyViewId(root, INSTAGRAM_REELS_IDS)
            }
            PKG_TIKTOK_1, PKG_TIKTOK_2 -> true
            PKG_FACEBOOK, PKG_SNAPCHAT -> {
                if (event == null) return inShortForm
                val cls = event.className?.toString() ?: ""
                cls.contains("ViewPager", ignoreCase = true) ||
                    sourceId.contains("reel", ignoreCase = true) ||
                    sourceId.contains("short", ignoreCase = true) ||
                    sourceId.contains("spotlight", ignoreCase = true)
            }
            else -> false
        }
    }

    private fun hasAnyViewId(root: AccessibilityNodeInfo?, ids: Array<String>): Boolean {
        if (root == null) return false
        for (id in ids) {
            try {
                if (root.findAccessibilityNodeInfosByViewId(id).isNotEmpty()) {
                    return true
                }
            } catch (_: Exception) {
                // Node tree stale during transition; ignore safely.
            }
        }
        return false
    }

    private fun handleScrollEvent(pkg: String) {
        val now = System.currentTimeMillis()

        if (sessionPackage != pkg || now > sessionExpiresAt) {
            sessionPackage = pkg
        }
        sessionExpiresAt = now + SESSION_TTL_MS

        if (now - lastCountedAt < MIN_REEL_INTERVAL_MS) return
        lastCountedAt = now
        incrementCount(pkg)
    }

    private fun flushSession() {
        sessionPackage = null
        sessionExpiresAt = 0L
        lastCountedAt = 0L
    }

    private fun incrementCount(pkg: String) {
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
        val today = DATE_FORMAT.format(java.util.Date())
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
        inShortForm = false
        hideBubble()
        Log.d(TAG, "Reel counter service interrupted.")
    }

    /**
     * P8F-8: show or update the live-count bubble full-time while in a short-form
     * player, provided counting + bubble opt-in + overlay permission are all on.
     */
    private fun updateBubbleForTrackedSession() {
        val countingEnabled = prefs.getBoolean(KEY_ENABLED, false)
        val bubbleEnabled = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
        val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.provider.Settings.canDrawOverlays(this)
        } else true

        if (countingEnabled && bubbleEnabled && overlayGranted && inShortForm) {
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
            }
            tv.setOnTouchListener { v, event ->
                val inside = event.x in 0f..v.width.toFloat() && event.y in 0f..v.height.toFloat()
                inside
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
        inShortForm = false
        hideBubble()
        flushSession()
        super.onDestroy()
    }
}
