package com.odyssey.tracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/**
 * Exact-alarm wake-up scheduled from onTaskRemoved (watcher + timer): if
 * the OEM still kills the process with the task, this receiver brings the
 * watcher (and any live session schedule) back a few seconds later. This
 * is the Regain-style survival path that needs no accessibility service
 * and no permanent foreground service of its own.
 */
class OdysseyRestartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val appContext = context.applicationContext
        try {
            Log.d(TAG, "restart alarm fired")
            OdysseyFocusTimerService.resumeIfRunning(appContext)
            val stored = EnforcementStore.load(appContext)
            if (stored.present && stored.enabled && !OdysseyFallbackReelService.isRunning) {
                OdysseyFallbackReelService.start(appContext)
            }
        } catch (e: Exception) {
            Log.w(TAG, "restart failed: ${e.message}")
        }
    }

    companion object {
        const val ACTION = "com.odyssey.tracker.ACTION_RESTART_SERVICES"
        private const val TAG = "RestartAlarm"
    }
}
