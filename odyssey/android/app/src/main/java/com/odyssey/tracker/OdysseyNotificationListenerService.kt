package com.odyssey.tracker

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

/**
 * P8F-18 Block Notifications: while a focus phase runs, notifications from
 * Distracting apps (and optionally Need Friction apps) are cancelled
 * before they reach the shade. The listener only checks which app posted
 * the notification; contents are never read, stored, logged, or uploaded.
 * The system binds this service only after the user grants notification
 * access; revoking that access stops it silently.
 */
class OdysseyNotificationListenerService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val posted = sbn ?: return
        val pkg = posted.packageName ?: return
        if (pkg == packageName) return
        try {
            val settings = EnforcementStore.load(this)
            if (!settings.present || !settings.enabled || !settings.blockNotificationsEnabled) return
            if (!EnforcementStore.focusPhaseActive(this)) return
            val category = settings.apps[pkg]?.category ?: return
            val blocked = category == "Distracting" ||
                (settings.blockNotificationsIncludeFriction && category == "Need Friction")
            if (blocked) cancelNotification(posted.key)
        } catch (e: Exception) {
            Log.w(TAG, "notification block check failed: ${e.message}")
        }
    }

    companion object {
        private const val TAG = "OdysseyNotifBlock"
    }
}
