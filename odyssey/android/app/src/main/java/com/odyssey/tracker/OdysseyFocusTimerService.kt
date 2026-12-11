package com.odyssey.tracker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.app.ServiceCompat

/**
 * P8F-9: keeps a focus session alive while the app is closed.
 *
 * Battery contract (binding rule 10): no alarm, no wake-lock and no periodic
 * ticking. The stored truth is the phase schedule (mode, phase, segment,
 * phase end/start, planned durations); the notification uses the system
 * chronometer, and one delayed handler per phase advances the schedule
 * natively. Pomodoro/Timer cycles therefore continue while Odyssey is
 * closed or swiped away, and the block/friction watcher is started/stopped
 * per phase by this service: focus phases enforce, breaks do not. The web
 * page only mirrors the schedule and banks minutes (see
 * [markBankedThrough]); it no longer drives phase changes.
 *
 * START_STICKY: if the process is reclaimed, the system restarts the
 * service and [resumeFromPrefs] rebuilds the schedule from stored times,
 * catching up any phases that elapsed while dead. It never invents a
 * fresh session: without a stored running schedule it stops immediately.
 */
class OdysseyFocusTimerService : Service() {

    companion object {
        const val TAG = "OdysseyFocusTimer"
        const val CHANNEL_ID = "odyssey_focus_channel"
        const val NOTIFICATION_ID = 5900
        const val ACTION_START = "com.odyssey.tracker.ACTION_FOCUS_START"
        const val ACTION_STOP = "com.odyssey.tracker.ACTION_FOCUS_STOP"
        const val ACTION_PAUSE = "com.odyssey.tracker.ACTION_FOCUS_PAUSE"
        const val ACTION_MANUAL_BREAK_RESUME = "com.odyssey.tracker.ACTION_FOCUS_MANUAL_BREAK_RESUME"
        const val EXTRA_END_AT = "endAt"
        const val EXTRA_DURATION_MS = "durationMs"
        const val EXTRA_MODE = "mode"
        const val EXTRA_START_AT = "startAt"

        private const val PREFS = "odyssey_prefs"
        private const val KEY_RUNNING = "focus_session_running"
        private const val KEY_END_AT = "focus_session_end_at"
        private const val KEY_DURATION = "focus_session_duration_ms"
        private const val KEY_MODE = "focus_session_mode"
        private const val KEY_START_AT = "focus_session_start_at"
        private const val KEY_PHASE = "focus_session_phase"
        private const val KEY_SEGMENT = "focus_session_segment"
        private const val KEY_FOCUS_MIN = "focus_session_focus_min"
        private const val KEY_BREAK_MIN = "focus_session_break_min"
        private const val KEY_BREAK_COUNT = "focus_session_break_count"
        private const val KEY_PLANNED = "focus_session_planned_ms"
        private const val KEY_BANKED_THROUGH = "focus_banked_through"
        private const val KEY_BANKED_SEGMENT = "focus_banked_segment"
        private const val KEY_PAUSED = "focus_session_paused"
        private const val KEY_PAUSED_REMAINING_MS = "focus_session_paused_remaining_ms"
        private const val KEY_PAUSED_ELAPSED_MS = "focus_session_paused_elapsed_ms"
        private const val KEY_MANUAL_BREAK = "focus_session_manual_break"
        private const val KEY_RESUME_REMAINING_MS = "focus_session_resume_remaining_ms"
        private const val KEY_STOPWATCH_ELAPSED_MS = "focus_session_stopwatch_elapsed_ms"
        private const val KEY_ORIGINAL_MODE = "focus_session_original_mode"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Focus session",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Quiet countdown while a focus session runs"
                    setSound(null, null)
                    enableVibration(false)
                }
                (context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager)
                    ?.createNotificationChannel(channel)
            }
        }

        private fun prefs(context: Context): SharedPreferences =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        /**
         * Clears the live schedule. Banked-through markers intentionally
         * survive: pause/resume within one session must keep them, and a
         * fresh start overwrites them.
         */
        fun clear(context: Context) {
            prefs(context).edit()
                .putBoolean(KEY_RUNNING, false)
                .remove(KEY_END_AT)
                .remove(KEY_DURATION)
                .remove(KEY_MODE)
                .remove(KEY_START_AT)
                .remove(KEY_PHASE)
                .remove(KEY_SEGMENT)
                .remove(KEY_FOCUS_MIN)
                .remove(KEY_BREAK_MIN)
                .remove(KEY_BREAK_COUNT)
                .remove(KEY_PLANNED)
                .remove(KEY_PAUSED)
                .remove(KEY_PAUSED_REMAINING_MS)
                .remove(KEY_PAUSED_ELAPSED_MS)
                .remove(KEY_MANUAL_BREAK)
                .remove(KEY_RESUME_REMAINING_MS)
                .remove(KEY_STOPWATCH_ELAPSED_MS)
                .remove(KEY_ORIGINAL_MODE)
                .apply()
        }

        fun stop(context: Context) {
            clear(context)
            try {
                context.stopService(Intent(context, OdysseyFocusTimerService::class.java).apply {
                    action = ACTION_STOP
                })
            } catch (e: Exception) {
                Log.w(TAG, "Could not stop focus service: ${e.message}")
            }
            // Watcher keeps running: outside focus it only delays
            // Distracting apps (and stops itself if Reclaim is off).
            try {
                NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
            } catch (e: Exception) {
                Log.w(TAG, "Could not cancel focus notification: ${e.message}")
            }
        }

        /** Web-side banking progress: focus time ending at/before [throughMs] is logged. */
        fun markBankedThrough(context: Context, throughMs: Long, segment: Int) {
            prefs(context).edit()
                .putLong(KEY_BANKED_THROUGH, throughMs)
                .putInt(KEY_BANKED_SEGMENT, segment)
                .apply()
        }

        /**
         * Pause freezes the running phase without giving up the session: the
         * phase-end handler stops, but the stored phase stays as it was, so
         * enforcement (which follows the stored phase) keeps focus
         * restrictions in place. Resume restarts via [start] with the time
         * that was left. Unlike a break, nothing is lifted while paused.
         */
        fun pause(context: Context): Boolean {
            val p = prefs(context)
            if (!p.getBoolean(KEY_RUNNING, false)) return false
            if (p.getBoolean(KEY_MANUAL_BREAK, false)) return false
            if (p.getBoolean(KEY_PAUSED, false)) return true
            val now = System.currentTimeMillis()
            val endAt = p.getLong(KEY_END_AT, 0L)
            val startAt = p.getLong(KEY_START_AT, 0L)
            val saved = p.edit()
                .putBoolean(KEY_PAUSED, true)
                .putLong(KEY_PAUSED_REMAINING_MS, if (endAt > 0) maxOf(0L, endAt - now) else 0L)
                .putLong(KEY_PAUSED_ELAPSED_MS, if (startAt > 0) maxOf(0L, now - startAt) else 0L)
                .commit()
            if (!saved) return false
            return try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFocusTimerService::class.java).setAction(ACTION_PAUSE)
                )
                true
            } catch (e: Exception) {
                Log.w(TAG, "pause could not reach service: ${e.message}")
                false
            }
        }

        /**
         * Manual break: freeze the current focus phase and run a timed
         * break phase instead. Enforcement follows the stored phase, so
         * focus restrictions lift for the break and return when it ends;
         * the focus phase then resumes with exactly the time that was left
         * ([resumeRemainingMs], or the stopwatch elapsed in
         * [stopwatchElapsedMs]). Banked-through markers are untouched.
         */
        fun startManualBreak(
            context: Context,
            breakMs: Long,
            segmentIndex: Int,
            focusMin: Int,
            breakMin: Int,
            breakCount: Int,
            resumeRemainingMs: Long,
            stopwatchElapsedMs: Long,
            originalMode: String,
        ): Boolean {
            val p = prefs(context)
            if (!p.getBoolean(KEY_RUNNING, false)) return false
            if (p.getBoolean(KEY_PAUSED, false)) return false
            if (p.getBoolean(KEY_MANUAL_BREAK, false)) return false
            if (breakMs <= 0L) return false
            val safeOriginal = if (originalMode == "stopwatch") "stopwatch" else "timer"
            if (safeOriginal == "timer" && resumeRemainingMs <= 0L) return false
            val now = System.currentTimeMillis()
            ensureChannel(context)
            val saved = p.edit()
                .putBoolean(KEY_RUNNING, true)
                .putLong(KEY_END_AT, now + breakMs)
                .putLong(KEY_DURATION, breakMs)
                .putLong(KEY_START_AT, now)
                .putString(KEY_MODE, "timer")
                .putString(KEY_ORIGINAL_MODE, safeOriginal)
                .putString(KEY_PHASE, "break")
                .putInt(KEY_SEGMENT, segmentIndex)
                .putInt(KEY_FOCUS_MIN, focusMin)
                .putInt(KEY_BREAK_MIN, breakMin)
                .putInt(KEY_BREAK_COUNT, breakCount)
                .putLong(KEY_PLANNED, breakMs)
                .putBoolean(KEY_MANUAL_BREAK, true)
                .putLong(KEY_RESUME_REMAINING_MS, resumeRemainingMs)
                .putLong(KEY_STOPWATCH_ELAPSED_MS, stopwatchElapsedMs)
                .putBoolean(KEY_PAUSED, false)
                .putLong(KEY_PAUSED_REMAINING_MS, 0L)
                .putLong(KEY_PAUSED_ELAPSED_MS, 0L)
                .commit()
            if (!saved) return false
            return try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFocusTimerService::class.java).apply {
                        action = ACTION_START
                        putExtra(EXTRA_END_AT, now + breakMs)
                        putExtra(EXTRA_DURATION_MS, breakMs)
                        putExtra(EXTRA_MODE, "timer")
                        putExtra(EXTRA_START_AT, now)
                    }
                )
                OdysseyFallbackReelService.start(context)
                true
            } catch (e: Exception) {
                Log.e(TAG, "Could not start manual break: ${e.message}", e)
                false
            }
        }

        /** Ends a manual break early: the service restores the frozen focus phase now. */
        fun resumeManualBreak(context: Context): Boolean {
            val p = prefs(context)
            if (!p.getBoolean(KEY_MANUAL_BREAK, false)) return false
            return try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFocusTimerService::class.java)
                        .setAction(ACTION_MANUAL_BREAK_RESUME)
                )
                true
            } catch (e: Exception) {
                Log.w(TAG, "resumeManualBreak could not reach service: ${e.message}")
                false
            }
        }

        /** Timer-mode focus segment durations (minutes), mirroring the web split. */
        internal fun timerSegments(focusMin: Int, breakCount: Int): List<Int> {
            val safeMin = maxOf(1, focusMin)
            val maxBreaks = minOf(maxOf(0, breakCount), safeMin - 1)
            val count = maxBreaks + 1
            val base = safeMin / count
            val rem = safeMin % count
            return List(count) { idx -> if (idx == count - 1) base + rem else base }
        }

        /** Next (phase, segment) after a completed phase, or null when the session is done. */
        internal fun nextPhase(
            mode: String,
            phase: String,
            segment: Int,
            focusMin: Int,
            breakMin: Int,
            breakCount: Int,
        ): Pair<String, Int>? = when (mode) {
            "pomodoro" -> if (phase == "focus") {
                if (breakMin > 0) "break" to segment else "focus" to (segment + 1)
            } else {
                "focus" to (segment + 1)
            }
            "timer" -> {
                val segments = timerSegments(focusMin, breakCount)
                if (phase == "focus") {
                    if (segment < segments.lastIndex) "break" to segment else null
                } else {
                    "focus" to (segment + 1)
                }
            }
            else -> null
        }

        internal fun plannedFor(
            mode: String,
            phase: String,
            segment: Int,
            focusMin: Int,
            breakMin: Int,
            breakCount: Int,
        ): Long = when {
            mode == "pomodoro" && phase == "focus" -> maxOf(1, focusMin) * 60_000L
            mode == "pomodoro" -> maxOf(1, breakMin) * 60_000L
            mode == "timer" && phase == "focus" -> {
                val segments = timerSegments(focusMin, breakCount)
                segments[segment.coerceIn(0, segments.lastIndex)] * 60_000L
            }
            mode == "timer" -> maxOf(1, breakMin) * 60_000L
            else -> 0L
        }

        /** Persists first, then starts the service; both must agree. */
        fun start(
            context: Context,
            endAt: Long,
            durationMs: Long,
            mode: String,
            startAtMs: Long = 0L,
            phase: String = "focus",
            segmentIndex: Int = 0,
            focusMin: Int = 0,
            breakMin: Int = 0,
            breakCount: Int = 0,
            plannedMs: Long = 0L,
            bankedThrough: Long = 0L,
            bankedSegment: Int = -1,
        ): Boolean {
            val openEnded = mode == "stopwatch"
            val now = System.currentTimeMillis()
            if (!openEnded && (endAt <= now || durationMs <= 0)) return false
            val resolvedStart = when {
                startAtMs > 0 && startAtMs <= now -> startAtMs
                openEnded -> now
                else -> endAt - durationMs
            }
            val existing = prefs(context)
            val wasRunning = existing.getBoolean(KEY_RUNNING, false)
            val resolvedBankedThrough = when {
                bankedThrough > 0 -> bankedThrough
                wasRunning -> existing.getLong(KEY_BANKED_THROUGH, 0L).takeIf { it > 0 } ?: resolvedStart
                else -> resolvedStart
            }
            val resolvedBankedSegment = when {
                bankedSegment >= 0 -> bankedSegment
                wasRunning -> existing.getInt(KEY_BANKED_SEGMENT, -1)
                else -> -1
            }
            val resolvedPhase = if (phase == "break") "break" else "focus"
            val resolvedPlanned = if (plannedMs > 0) plannedMs else durationMs
            ensureChannel(context)
            val saved = existing.edit()
                .putBoolean(KEY_RUNNING, true)
                .putLong(KEY_END_AT, if (openEnded) 0L else endAt)
                .putLong(KEY_DURATION, if (openEnded) 0L else durationMs)
                .putLong(KEY_START_AT, resolvedStart)
                .putString(KEY_MODE, mode)
                .putString(KEY_PHASE, resolvedPhase)
                .putInt(KEY_SEGMENT, segmentIndex)
                .putInt(KEY_FOCUS_MIN, focusMin)
                .putInt(KEY_BREAK_MIN, breakMin)
                .putInt(KEY_BREAK_COUNT, breakCount)
                .putLong(KEY_PLANNED, resolvedPlanned)
                .putBoolean(KEY_PAUSED, false)
                .putLong(KEY_PAUSED_REMAINING_MS, 0L)
                .putLong(KEY_PAUSED_ELAPSED_MS, 0L)
                .putBoolean(KEY_MANUAL_BREAK, false)
                .putLong(KEY_RESUME_REMAINING_MS, 0L)
                .putLong(KEY_STOPWATCH_ELAPSED_MS, 0L)
                .putString(KEY_ORIGINAL_MODE, mode)
                .putLong(KEY_BANKED_THROUGH, resolvedBankedThrough)
                .putInt(KEY_BANKED_SEGMENT, resolvedBankedSegment)
                .commit()
            if (!saved) return false
            return try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFocusTimerService::class.java).apply {
                        action = ACTION_START
                        putExtra(EXTRA_END_AT, if (openEnded) 0L else endAt)
                        putExtra(EXTRA_DURATION_MS, if (openEnded) 0L else durationMs)
                        putExtra(EXTRA_MODE, mode)
                        putExtra(EXTRA_START_AT, resolvedStart)
                    }
                )
                // The watcher runs in both modes (focus rules vs outside
                // delay-only rules) and decides per tick from stored phase.
                OdysseyFallbackReelService.start(context)
                true
            } catch (e: Exception) {
                Log.e(TAG, "Could not start focus service: ${e.message}", e)
                clear(context)
                false
            }
        }

        /**
         * Cold-start/boot resume: hands the stored schedule to the service,
         * which catches up any phases that elapsed while the process was
         * dead. Carries the stored values even when the phase already ended.
         */
        fun resumeIfRunning(context: Context) {
            val p = prefs(context)
            if (!p.getBoolean(KEY_RUNNING, false)) return
            try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFocusTimerService::class.java).apply {
                        action = ACTION_START
                        putExtra(EXTRA_END_AT, p.getLong(KEY_END_AT, 0L))
                        putExtra(EXTRA_DURATION_MS, p.getLong(KEY_DURATION, 0L))
                        putExtra(EXTRA_MODE, p.getString(KEY_MODE, "timer") ?: "timer")
                        putExtra(EXTRA_START_AT, p.getLong(KEY_START_AT, 0L))
                    }
                )
            } catch (e: Exception) {
                Log.w(TAG, "resumeIfRunning could not start service: ${e.message}")
            }
        }
    }

    private val finishHandler = Handler(Looper.getMainLooper())

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            finishHandler.removeCallbacksAndMessages(null)
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        if (intent?.action == ACTION_PAUSE) {
            finishHandler.removeCallbacksAndMessages(null)
            val p = prefs(this)
            val mode = p.getString(KEY_MODE, "timer") ?: "timer"
            val phase = p.getString(KEY_PHASE, "focus") ?: "focus"
            val shown = goForeground(
                buildNotification(
                    p.getLong(KEY_START_AT, 0L),
                    p.getLong(KEY_END_AT, 0L),
                    mode,
                    mode == "stopwatch",
                    phase,
                    paused = true,
                )
            )
            if (!shown) {
                stopSelf()
                return START_NOT_STICKY
            }
            OdysseyFallbackReelService.start(this)
            return START_STICKY
        }

        if (intent?.action == ACTION_MANUAL_BREAK_RESUME) {
            finishHandler.removeCallbacksAndMessages(null)
            if (applyManualBreakEnd(System.currentTimeMillis()) == 1) {
                foregroundRestoredFocus()
            }
            return START_STICKY
        }

        // System restart after process death (START_STICKY): rebuild from prefs.
        if (intent?.action != ACTION_START) {
            return if (resumeFromPrefs()) START_STICKY else START_NOT_STICKY
        }

        val endAt = intent.getLongExtra(EXTRA_END_AT, 0L)
        val durationMs = intent.getLongExtra(EXTRA_DURATION_MS, 0L)
        val mode = intent.getStringExtra(EXTRA_MODE) ?: "timer"
        val startAt = intent.getLongExtra(EXTRA_START_AT, 0L)
        val openEnded = mode == "stopwatch"
        if (!openEnded && (endAt <= System.currentTimeMillis() || durationMs <= 0)) {
            // Stored phase already elapsed (resume after death): catch up.
            return if (resumeFromPrefs()) START_STICKY else START_NOT_STICKY
        }

        val phase = prefs(this).getString(KEY_PHASE, "focus") ?: "focus"
        if (!goForeground(buildNotification(startAt, endAt, mode, openEnded, phase))) {
            clear(this)
            stopSelf()
            return START_NOT_STICKY
        }
        finishHandler.removeCallbacksAndMessages(null)
        if (!openEnded) {
            finishHandler.postDelayed({ onPhaseEnd() }, maxOf(0L, endAt - System.currentTimeMillis()))
        }
        return START_STICKY
    }

    private fun goForeground(notification: Notification): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                ServiceCompat.startForeground(
                    this,
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
            true
        } catch (e: Exception) {
            Log.e(TAG, "Foreground start failed: ${e.message}", e)
            false
        }
    }

    /**
     * Rebuilds the running schedule from prefs after a process restart or
     * cold start, advancing through any phases that elapsed while dead.
     * Returns false when no session is stored (caller stops the service).
     */
    private fun resumeFromPrefs(): Boolean {
        val p = prefs(this)
        if (!p.getBoolean(KEY_RUNNING, false)) {
            stopSelf()
            return false
        }
        var mode = p.getString(KEY_MODE, "timer") ?: "timer"
        val startAtStored = p.getLong(KEY_START_AT, 0L)
        if (p.getBoolean(KEY_PAUSED, false)) {
            // Paused: the phase clock is frozen, so nothing advances while
            // dead either. Restrictions stay because the phase is unchanged.
            val pausedPhase = p.getString(KEY_PHASE, "focus") ?: "focus"
            val shown = goForeground(
                buildNotification(
                    startAtStored,
                    p.getLong(KEY_END_AT, 0L),
                    mode,
                    mode == "stopwatch",
                    pausedPhase,
                    paused = true,
                )
            )
            if (!shown) {
                stopSelf()
                return true
            }
            OdysseyFallbackReelService.start(this)
            return true
        }
        if (mode == "stopwatch") {
            if (!goForeground(buildNotification(startAtStored, 0L, mode, true, "focus"))) {
                stopSelf()
                return true
            }
            OdysseyFallbackReelService.start(this)
            return true
        }

        var phase = p.getString(KEY_PHASE, "focus") ?: "focus"
        var segment = p.getInt(KEY_SEGMENT, 0)
        val focusMin = p.getInt(KEY_FOCUS_MIN, 0)
        val breakMin = p.getInt(KEY_BREAK_MIN, 0)
        val breakCount = p.getInt(KEY_BREAK_COUNT, 0)
        var planned = p.getLong(KEY_PLANNED, 0L)
        var phaseStart = startAtStored
        var endAt = p.getLong(KEY_END_AT, 0L)
        val now = System.currentTimeMillis()

        var guard = 0
        while (endAt > 0 && endAt <= now && guard < 1000) {
            if (p.getBoolean(KEY_MANUAL_BREAK, false)) {
                when (applyManualBreakEnd(endAt)) {
                    2 -> return true
                    1 -> {
                        mode = p.getString(KEY_MODE, "timer") ?: "timer"
                        phase = p.getString(KEY_PHASE, "focus") ?: "focus"
                        segment = p.getInt(KEY_SEGMENT, 0)
                        planned = p.getLong(KEY_PLANNED, 0L)
                        phaseStart = p.getLong(KEY_START_AT, 0L)
                        endAt = p.getLong(KEY_END_AT, 0L)
                        if (mode == "stopwatch") {
                            if (!goForeground(buildNotification(phaseStart, 0L, mode, true, phase))) {
                                stopSelf()
                                return true
                            }
                            OdysseyFallbackReelService.start(this)
                            return true
                        }
                        guard++
                        continue
                    }
                    else -> break
                }
            }
            val next = nextPhase(mode, phase, segment, focusMin, breakMin, breakCount)
            if (next == null) {
                sessionEnded()
                return true
            }
            val nextPlanned = plannedFor(mode, next.first, next.second, focusMin, breakMin, breakCount)
            if (nextPlanned <= 0) break
            phaseStart = endAt
            endAt += nextPlanned
            phase = next.first
            segment = next.second
            planned = nextPlanned
            guard++
        }
        if (endAt <= 0L || planned <= 0L) {
            clear(this)
            stopSelf()
            return true
        }
        p.edit()
            .putString(KEY_PHASE, phase)
            .putInt(KEY_SEGMENT, segment)
            .putLong(KEY_PLANNED, planned)
            .putLong(KEY_START_AT, phaseStart)
            .putLong(KEY_END_AT, endAt)
            .putLong(KEY_DURATION, planned)
            .commit()
        if (!goForeground(buildNotification(phaseStart, endAt, mode, false, phase))) {
            clear(this)
            stopSelf()
            return true
        }
        OdysseyFallbackReelService.start(this)
        finishHandler.removeCallbacksAndMessages(null)
        finishHandler.postDelayed({ onPhaseEnd() }, maxOf(0L, endAt - System.currentTimeMillis()))
        return true
    }

    /**
     * Manual-break transition shared by on-time expiry, early resume, and
     * dead-process catch-up: restores the frozen focus phase with exactly
     * the time that was left when the break was taken (or the stopwatch
     * with its pre-break elapsed). Returns 0 when no manual break is
     * active, 1 when a focus phase was restored (caller refreshes the
     * notification/handler from prefs), 2 when the session ended instead.
     */
    private fun applyManualBreakEnd(breakEndAt: Long): Int {
        val p = prefs(this)
        if (!p.getBoolean(KEY_MANUAL_BREAK, false)) return 0
        val originalMode = p.getString(KEY_ORIGINAL_MODE, "timer") ?: "timer"
        val segment = p.getInt(KEY_SEGMENT, 0)
        val editor = p.edit()
            .putBoolean(KEY_MANUAL_BREAK, false)
            .putLong(KEY_RESUME_REMAINING_MS, 0L)
            .putLong(KEY_STOPWATCH_ELAPSED_MS, 0L)
        if (originalMode == "stopwatch") {
            val elapsed = p.getLong(KEY_STOPWATCH_ELAPSED_MS, 0L)
            editor.putString(KEY_MODE, "stopwatch")
                .putString(KEY_ORIGINAL_MODE, "stopwatch")
                .putString(KEY_PHASE, "focus")
                .putInt(KEY_SEGMENT, 0)
                .putLong(KEY_START_AT, maxOf(1L, breakEndAt - elapsed))
                .putLong(KEY_END_AT, 0L)
                .putLong(KEY_DURATION, 0L)
                .putLong(KEY_PLANNED, 0L)
                .commit()
            return 1
        }
        val remaining = p.getLong(KEY_RESUME_REMAINING_MS, 0L)
        if (remaining <= 0L) {
            editor.commit()
            sessionEnded()
            return 2
        }
        editor.putString(KEY_MODE, "timer")
            .putString(KEY_ORIGINAL_MODE, "timer")
            .putString(KEY_PHASE, "focus")
            .putInt(KEY_SEGMENT, segment)
            .putLong(KEY_START_AT, breakEndAt)
            .putLong(KEY_END_AT, breakEndAt + remaining)
            .putLong(KEY_DURATION, remaining)
            .putLong(KEY_PLANNED, remaining)
            .commit()
        return 1
    }

    /** Foregrounds the restored focus phase after a manual-break transition and re-arms its end. */
    private fun foregroundRestoredFocus(): Boolean {
        val p = prefs(this)
        val mode = p.getString(KEY_MODE, "timer") ?: "timer"
        val openEnded = mode == "stopwatch"
        val startAt = p.getLong(KEY_START_AT, 0L)
        val endAt = p.getLong(KEY_END_AT, 0L)
        if (!goForeground(buildNotification(startAt, endAt, mode, openEnded, "focus"))) {
            if (!openEnded) clear(this)
            stopSelf()
            return false
        }
        OdysseyFallbackReelService.start(this)
        finishHandler.removeCallbacksAndMessages(null)
        if (!openEnded) {
            finishHandler.postDelayed({ onPhaseEnd() }, maxOf(0L, endAt - System.currentTimeMillis()))
        }
        return true
    }

    /** One phase elapsed on schedule: advance natively, enforcement follows the new phase. */
    private fun onPhaseEnd() {
        val p = prefs(this)
        if (!p.getBoolean(KEY_RUNNING, false)) return
        if (p.getBoolean(KEY_PAUSED, false)) return
        if (p.getBoolean(KEY_MANUAL_BREAK, false)) {
            val breakEnd = p.getLong(KEY_END_AT, 0L).takeIf { it > 0 } ?: System.currentTimeMillis()
            if (applyManualBreakEnd(breakEnd) == 1) foregroundRestoredFocus()
            return
        }
        val mode = p.getString(KEY_MODE, "timer") ?: "timer"
        val phase = p.getString(KEY_PHASE, "focus") ?: "focus"
        val segment = p.getInt(KEY_SEGMENT, 0)
        val focusMin = p.getInt(KEY_FOCUS_MIN, 0)
        val breakMin = p.getInt(KEY_BREAK_MIN, 0)
        val breakCount = p.getInt(KEY_BREAK_COUNT, 0)
        val endAt = p.getLong(KEY_END_AT, 0L)

        val next = nextPhase(mode, phase, segment, focusMin, breakMin, breakCount)
        if (next == null || endAt <= 0L) {
            sessionEnded()
            return
        }
        val nextPlanned = plannedFor(mode, next.first, next.second, focusMin, breakMin, breakCount)
        if (nextPlanned <= 0L) {
            sessionEnded()
            return
        }
        val newEnd = endAt + nextPlanned
        val saved = p.edit()
            .putString(KEY_PHASE, next.first)
            .putInt(KEY_SEGMENT, next.second)
            .putLong(KEY_PLANNED, nextPlanned)
            .putLong(KEY_START_AT, endAt)
            .putLong(KEY_END_AT, newEnd)
            .putLong(KEY_DURATION, nextPlanned)
            .commit()
        if (!saved) {
            Log.e(TAG, "phase advance persist failed")
            sessionEnded()
            return
        }
        if (!goForeground(buildNotification(endAt, newEnd, mode, false, next.first))) {
            clear(this)
            stopSelf()
            return
        }
        // Watcher keeps running in outside mode (Distracting delay only);
        // it stops itself when Reclaim is disabled or settings are absent.
        finishHandler.removeCallbacksAndMessages(null)
        finishHandler.postDelayed({ onPhaseEnd() }, maxOf(0L, newEnd - System.currentTimeMillis()))
    }

    private fun buildNotification(
        startAt: Long,
        endAt: Long,
        mode: String,
        openEnded: Boolean,
        phase: String = "focus",
        paused: Boolean = false,
    ): Notification {
        ensureChannel(this)
        val open = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(MainActivity.EXTRA_OPEN_FOCUS, true)
        }
        val openPending = PendingIntent.getActivity(
            this,
            NOTIFICATION_ID + 1,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopPending = PendingIntent.getBroadcast(
            this,
            NOTIFICATION_ID + 2,
            Intent(this, OdysseyFocusStopReceiver::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val title = when {
            paused -> "Focus paused"
            mode == "pomodoro" && phase == "break" -> "Pomodoro break running"
            mode == "pomodoro" -> "Pomodoro focus running"
            phase == "break" -> "Timer break running"
            openEnded -> "Stopwatch session running"
            else -> "Focus session running"
        }
        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText("Tap to return to Focus")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openPending)
            .addAction(0, "Stop", stopPending)
            .setWhen(if (paused) System.currentTimeMillis() else if (openEnded) startAt else endAt)
            .setUsesChronometer(!paused)
        if (!openEnded && !paused && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder.setChronometerCountDown(true)
        }
        return builder.build()
    }

    /** Final phase elapsed: complete the session. Stored times stay for web banking. */
    private fun sessionEnded() {
        val finished = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Focus session complete")
            .setContentText("Tap to log your time")
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setAutoCancel(true)
            .setContentIntent(
                PendingIntent.getActivity(
                    this,
                    NOTIFICATION_ID + 1,
                    Intent(this, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP
                        putExtra(MainActivity.EXTRA_OPEN_FOCUS, true)
                    },
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            )
            .build()
        stopForeground(STOP_FOREGROUND_REMOVE)
        // Watcher continues in outside mode (Distracting delay only).
        try {
            NotificationManagerCompat.from(this).notify(NOTIFICATION_ID, finished)
        } catch (e: Exception) {
            Log.w(TAG, "Could not post completion notification: ${e.message}")
        }
        stopSelf()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        // Regain parity: bring the schedule back after task removal so
        // phases keep cycling while the app is closed.
        if (prefs(this).getBoolean(KEY_RUNNING, false)) {
            try {
                ContextCompat.startForegroundService(
                    this,
                    Intent(this, OdysseyFocusTimerService::class.java)
                )
                OdysseyFallbackReelService.scheduleRestartAlarm(this)
            } catch (e: Exception) {
                Log.w(TAG, "restart on task removed failed: ${e.message}")
            }
        }
    }

    override fun onDestroy() {
        finishHandler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
