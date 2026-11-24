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
 * P8F-9: keeps a focus session visible while the app is in the background.
 *
 * Battery contract (binding rule 10): no alarm, no wake-lock and no periodic
 * ticking. The only stored truth is an absolute end timestamp; the notification
 * uses the system chronometer to count down to it, and one delayed handler
 * clears the session when it ends. If the process is killed, a cold start
 * resumes from the same timestamp - it never invents a fresh one.
 */
class OdysseyFocusTimerService : Service() {

    companion object {
        const val TAG = "OdysseyFocusTimer"
        const val CHANNEL_ID = "odyssey_focus_channel"
        const val NOTIFICATION_ID = 5900
        const val ACTION_START = "com.odyssey.tracker.ACTION_FOCUS_START"
        const val ACTION_STOP = "com.odyssey.tracker.ACTION_FOCUS_STOP"
        const val EXTRA_END_AT = "endAt"
        const val EXTRA_DURATION_MS = "durationMs"
        const val EXTRA_MODE = "mode"

        private const val PREFS = "odyssey_prefs"
        private const val KEY_RUNNING = "focus_session_running"
        private const val KEY_END_AT = "focus_session_end_at"
        private const val KEY_DURATION = "focus_session_duration_ms"
        private const val KEY_MODE = "focus_session_mode"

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

        fun clear(context: Context) {
            prefs(context).edit()
                .putBoolean(KEY_RUNNING, false)
                .remove(KEY_END_AT)
                .remove(KEY_DURATION)
                .remove(KEY_MODE)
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
            try {
                NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
            } catch (e: Exception) {
                Log.w(TAG, "Could not cancel focus notification: ${e.message}")
            }
        }

        /** Persists first, then starts the service; both must agree. */
        fun start(context: Context, endAt: Long, durationMs: Long, mode: String): Boolean {
            if (endAt <= System.currentTimeMillis() || durationMs <= 0) return false
            ensureChannel(context)
            val saved = prefs(context).edit()
                .putBoolean(KEY_RUNNING, true)
                .putLong(KEY_END_AT, endAt)
                .putLong(KEY_DURATION, durationMs)
                .putString(KEY_MODE, mode)
                .commit()
            if (!saved) return false
            return try {
                ContextCompat.startForegroundService(
                    context,
                    Intent(context, OdysseyFocusTimerService::class.java).apply {
                        action = ACTION_START
                        putExtra(EXTRA_END_AT, endAt)
                        putExtra(EXTRA_DURATION_MS, durationMs)
                        putExtra(EXTRA_MODE, mode)
                    }
                )
                true
            } catch (e: Exception) {
                Log.e(TAG, "Could not start focus service: ${e.message}", e)
                clear(context)
                false
            }
        }

        /** A killed service is restored from its end time, never restarted from now. */
        fun resumeIfRunning(context: Context) {
            val p = prefs(context)
            if (!p.getBoolean(KEY_RUNNING, false)) return
            val endAt = p.getLong(KEY_END_AT, 0L)
            if (endAt <= System.currentTimeMillis()) return // web logs it on open
            start(
                context,
                endAt,
                p.getLong(KEY_DURATION, 0L),
                p.getString(KEY_MODE, "timer") ?: "timer"
            )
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

        val endAt = intent?.getLongExtra(EXTRA_END_AT, 0L) ?: 0L
        val durationMs = intent?.getLongExtra(EXTRA_DURATION_MS, 0L) ?: 0L
        val mode = intent?.getStringExtra(EXTRA_MODE) ?: "timer"
        if (endAt <= System.currentTimeMillis() || durationMs <= 0) {
            clear(this)
            stopSelf()
            return START_NOT_STICKY
        }

        try {
            val notification = buildNotification(endAt, mode)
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
            finishHandler.removeCallbacksAndMessages(null)
            finishHandler.postDelayed({ sessionEnded() }, endAt - System.currentTimeMillis())
        } catch (e: Exception) {
            Log.e(TAG, "Foreground start failed: ${e.message}", e)
            clear(this)
            stopSelf()
        }
        // START_NOT_STICKY: the OS must never resurrect the timer on its own.
        return START_NOT_STICKY
    }

    private fun buildNotification(endAt: Long, mode: String): Notification {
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
        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(if (mode == "pomodoro") "Pomodoro focus running" else "Focus session running")
            .setContentText("Tap to return to Focus")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openPending)
            .addAction(0, "Stop", stopPending)
            .setWhen(endAt)
            .setUsesChronometer(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder.setChronometerCountDown(true)
        }
        return builder.build()
    }

    /** Called once the end time passes; no wake-up was used to get here. */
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
        try {
            NotificationManagerCompat.from(this).notify(NOTIFICATION_ID, finished)
        } catch (e: Exception) {
            Log.w(TAG, "Could not post completion notification: ${e.message}")
        }
        stopSelf()
    }

    override fun onDestroy() {
        finishHandler.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
