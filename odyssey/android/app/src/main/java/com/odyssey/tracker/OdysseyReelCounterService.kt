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
import android.widget.TextView
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * BP-1: opt-in short-form reel scroll counter.
 *
 * Watches a fixed set of short-video packages and counts reels watched on
 * vertical scroll gestures with a 1500 ms swipe-burst cooldown. No gestures,
 * no screenshots, no content reading, no upload (ADR 0013).
 *
 * P8F-8: keeps the live-count bubble visible full-time while the user is in a
 * tracked short-video app, and hides it immediately when they switch away.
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
        /**
         * Minimum time between reel increments. A single vertical swipe emits a
         * burst of TYPE_VIEW_SCROLLED events over ~300-700 ms; debouncing at
         * 1500 ms turns one swipe burst into one reel and ignores video ticks.
         */
        private const val MIN_REEL_INTERVAL_MS = 1500L
        private val DATE_FORMAT = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault())

        /** BP-1 spec: exactly these 6 packages, hard-coded (not user-configurable). */
        private val TRACKED_PACKAGES = setOf(
            "com.zhiliaoapp.musically",
            "com.ss.android.ugc.trill",
            "com.google.android.youtube",
            "com.instagram.android",
            "com.snapchat.android",
            "com.facebook.katana",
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
    private var inTrackedApp = false
    private val mainHandler = Handler(Looper.getMainLooper())

    private val prefListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == KEY_ENABLED || key == KEY_BUBBLE_ENABLED || key == KEY_TODAY_COUNT) {
            mainHandler.post {
                val countingOn = prefs.getBoolean(KEY_ENABLED, false)
                val bubbleOn = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
                if (!countingOn || !bubbleOn) {
                    hideBubble()
                } else if (inTrackedApp) {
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
            inTrackedApp = false
            hideBubble()
            return
        }

        val pkg = event.packageName?.toString() ?: return

        if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (isTransientSystemWindow(pkg)) return
            if (pkg in TRACKED_PACKAGES) {
                inTrackedApp = true
                maybeResetDateIfStale()
                updateBubbleForTrackedSession()
            } else {
                inTrackedApp = false
                flushSession()
                hideBubble()
            }
            return
        }

        if (pkg !in TRACKED_PACKAGES) return
        if (event.eventType != AccessibilityEvent.TYPE_VIEW_SCROLLED) return

        // Ignore purely horizontal scrolls (e.g. story/tab carousels) on API 28+.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (event.scrollDeltaX != 0 && event.scrollDeltaY == 0) return
        }

        inTrackedApp = true
        maybeResetDateIfStale()
        handleScrollEvent(pkg)
        updateBubbleForTrackedSession()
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
        inTrackedApp = false
        hideBubble()
        Log.d(TAG, "Reel counter service interrupted.")
    }

    /**
     * P8F-8: show or update the live-count bubble full-time while in a tracked app,
     * provided counting + bubble opt-in + overlay permission are all satisfied.
     */
    private fun updateBubbleForTrackedSession() {
        val countingEnabled = prefs.getBoolean(KEY_ENABLED, false)
        val bubbleEnabled = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
        val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.provider.Settings.canDrawOverlays(this)
        } else true

        if (countingEnabled && bubbleEnabled && overlayGranted && inTrackedApp) {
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
            params.gravity = Gravity.TOP or Gravity.END
            params.x = 24
            params.y = 140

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
        inTrackedApp = false
        hideBubble()
        flushSession()
        super.onDestroy()
    }
}
