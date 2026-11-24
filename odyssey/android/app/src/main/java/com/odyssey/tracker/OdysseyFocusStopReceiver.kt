package com.odyssey.tracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The notification's Stop action: ends the session and clears its state. */
class OdysseyFocusStopReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        OdysseyFocusTimerService.stop(context)
    }
}
