package com.odyssey.tracker

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import java.text.SimpleDateFormat
import java.util.Locale

/**
 * BP-1: opt-in short-form reel scroll counter.
 *
 * Watches a fixed set of short-video packages and heuristically counts reels
 * watched using a session state machine. No gestures, no screenshots, no
 * content reading, no upload (ADR 0014). Battery contract fulfilled by being
 * purely event-driven with no timer, alarm, or poll loop.
 *
 * Session machine: IDLE → ACTIVE on first scroll/content-change from a tracked
 * package. Events inside a 5000 ms TTL extend it; TTL expiry or a different
 * package flushes and resets to IDLE.
 *
 * Heuristic throttle: increment count only when eventCount % 3 != 2 (skip
 * every third event). This approximates the observed 0.7 swipe-to-reel ratio
 * (23 swipes → 16 increments) without floating-point arithmetic.
 */
class OdysseyReelCounterService : AccessibilityService() {

    companion object {
        private const val TAG = "OdysseyReelCounter"
        private const val PREFS = "odyssey_prefs"
        private const val KEY_ENABLED = "reels_counting_enabled"
        private const val KEY_TODAY_COUNT = "reels_today_count"
        private const val KEY_TODAY_DATE = "reels_today_date"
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

    // --- Session state machine ---
    private var sessionPackage: String? = null
    private var sessionExpiresAt: Long = 0L
    private var eventCount: Int = 0

    override fun onServiceConnected() {
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        maybeResetDateIfStale()
        Log.d(TAG, "Reel counter service connected. Enabled=${prefs.getBoolean(KEY_ENABLED, false)}")
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        // Re-check opt-in on every event: mid-session toggle takes effect immediately.
        if (!prefs.getBoolean(KEY_ENABLED, false)) return

        val pkg = event.packageName?.toString() ?: return
        if (pkg !in TRACKED_PACKAGES) return

        maybeResetDateIfStale()
        handleEvent(pkg)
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
                maybeIncrementCount()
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
        maybeIncrementCount()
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
     * eventCount % 3 == 2 → skip; otherwise increment.
     * This yields ~0.67 of events, approximating the observed 0.7 ratio.
     */
    private fun maybeIncrementCount() {
        if (eventCount % 3 == 2) {
            eventCount++
            return
        }
        eventCount++
        val current = prefs.getInt(KEY_TODAY_COUNT, 0)
        prefs.edit().putInt(KEY_TODAY_COUNT, current + 1).apply()
    }

    /**
     * Reset today's count when the stored date no longer matches today.
     * Called on connect and on each event — no alarm or timer needed.
     */
    private fun maybeResetDateIfStale() {
        val today = DATE_FORMAT.format(java.util.Date())
        val stored = prefs.getString(KEY_TODAY_DATE, "")
        if (stored != today) {
            prefs.edit()
                .putInt(KEY_TODAY_COUNT, 0)
                .putString(KEY_TODAY_DATE, today)
                .apply()
            // Reset session state on date change to avoid cross-day accumulation.
            flushSession()
            Log.d(TAG, "Date changed from '$stored' to '$today'; count reset.")
        }
    }

    override fun onInterrupt() {
        Log.d(TAG, "Reel counter service interrupted.")
    }

    override fun onDestroy() {
        flushSession()
        super.onDestroy()
    }
}
