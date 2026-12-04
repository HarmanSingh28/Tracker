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
 * Watches a fixed set of short-video packages and heuristically counts reels
 * watched using a session state machine. No gestures, no screenshots, no
 * content reading, no upload (ADR 0013). Battery contract fulfilled by being
 * purely event-driven with no timer, alarm, or poll loop.
 *
 * Session machine: IDLE -> ACTIVE on first scroll/content-change from a tracked
 * package. Events inside a 5000 ms TTL extend it; TTL expiry or a different
 * package flushes and resets to IDLE.
 *
 * Heuristic throttle: increment count only when eventCount % 3 != 2 (skip
 * every third event). This approximates the observed 0.7 swipe-to-reel ratio
 * (23 swipes -> 16 increments) without floating-point arithmetic.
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
    }

    private lateinit var prefs: SharedPreferences

    // --- Overlay bubble (P8F-8) ---
    private var windowManager: WindowManager? = null
    private var bubbleView: TextView? = null
    private var bubbleAdded = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private val hideBubbleRunnable = Runnable { hideBubble() }

    private val prefListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == KEY_ENABLED || key == KEY_BUBBLE_ENABLED || key == KEY_TODAY_COUNT) {
            mainHandler.post {
                val countingOn = prefs.getBoolean(KEY_ENABLED, false)
                val bubbleOn = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
                if (!countingOn || !bubbleOn) {
                    mainHandler.removeCallbacks(hideBubbleRunnable)
                    hideBubble()
                } else if (bubbleAdded) {
                    bubbleView?.text = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
                }
            }
        }
    }

    // --- Session state machine ---
    private var sessionPackage: String? = null
    private var sessionExpiresAt: Long = 0L
    private var eventCount: Int = 0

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
            hideBubble()
            return
        }

        val pkg = event.packageName?.toString() ?: return
        if (pkg !in TRACKED_PACKAGES) return

        maybeResetDateIfStale()
        handleEvent(pkg)
        updateBubbleForTrackedSession()
    }

    private fun handleEvent(pkg: String) {
        val now = System.currentTimeMillis()

        when {
            // Different package from active session: flush old session, start new.
            sessionPackage != null && sessionPackage != pkg -> {
                flushSession()
                startSession(pkg, now)
            }
            // Session expired: flush and start fresh regardless of package.
            sessionPackage != null && now > sessionExpiresAt -> {
                flushSession()
                startSession(pkg, now)
            }
            // Inside active session for same package: extend TTL and count.
            sessionPackage == pkg -> {
                sessionExpiresAt = now + SESSION_TTL_MS
                maybeIncrementCount(pkg)
            }
            // No active session: start one.
            else -> {
                startSession(pkg, now)
            }
        }
    }

    private fun startSession(pkg: String, now: Long) {
        sessionPackage = pkg
        sessionExpiresAt = now + SESSION_TTL_MS
        eventCount = 0
        maybeIncrementCount(pkg)
    }

    /**
     * Flush the session back to IDLE. Does not persist anything —
     * counts are already written incrementally on each event.
     */
    private fun flushSession() {
        sessionPackage = null
        sessionExpiresAt = 0L
        eventCount = 0
    }

    /**
     * Heuristic throttle: skip every third event (index 2, 5, 8 …).
     * eventCount % 3 == 2 -> skip; otherwise increment total, per-app, and per-hour splits.
     */
    private fun maybeIncrementCount(pkg: String) {
        if (eventCount % 3 == 2) {
            eventCount++
            return
        }
        eventCount++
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

    /**
     * Reset today's count and splits when the stored date no longer matches today.
     * Called on connect and on each event — no alarm or timer needed.
     */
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
        hideBubble()
        Log.d(TAG, "Reel counter service interrupted.")
    }

    /**
     * P8F-8: show or update the live-count bubble during an active tracked-app session
     * when counting + bubble opt-in + overlay permission are all satisfied.
     * One-shot hide timeout removes the bubble once the user leaves the tracked app.
     */
    private fun updateBubbleForTrackedSession() {
        val countingEnabled = prefs.getBoolean(KEY_ENABLED, false)
        val bubbleEnabled = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
        val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.provider.Settings.canDrawOverlays(this)
        } else true

        mainHandler.removeCallbacks(hideBubbleRunnable)
        if (countingEnabled && bubbleEnabled && overlayGranted) {
            showBubble()
            mainHandler.postDelayed(hideBubbleRunnable, SESSION_TTL_MS)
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
            // Tap-through: only consume touches inside the view's own bounds.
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
        mainHandler.removeCallbacks(hideBubbleRunnable)
        if (::prefs.isInitialized) {
            prefs.unregisterOnSharedPreferenceChangeListener(prefListener)
        }
        hideBubble()
        flushSession()
        super.onDestroy()
    }
}
