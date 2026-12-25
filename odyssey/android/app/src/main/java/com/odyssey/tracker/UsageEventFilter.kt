package com.odyssey.tracker

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.os.Build

// Public API 35 overload, resolved once while the project compiles against 34.
private class EventFilter {
    private val query = Class.forName("android.app.usage.UsageEventsQuery")
    private val builder = Class.forName("android.app.usage.UsageEventsQuery\$Builder")
    private val create = builder.getConstructor(java.lang.Long.TYPE, java.lang.Long.TYPE)
    private val types = builder.getMethod("setEventTypes", IntArray::class.java)
    private val build = builder.getMethod("build")
    private val fetch = UsageStatsManager::class.java.getMethod("queryEvents", query)

    fun read(manager: UsageStatsManager, from: Long, until: Long, events: IntArray): UsageEvents? {
        val request = create.newInstance(from, until)
        types.invoke(request, events)
        return fetch.invoke(manager, build.invoke(request)) as? UsageEvents
    }
}

private val filter by lazy {
    if (Build.VERSION.SDK_INT >= 35) runCatching { EventFilter() }.getOrNull() else null
}

internal fun UsageStatsManager.eventsBetween(from: Long, until: Long, vararg events: Int): UsageEvents? {
    if (from >= until) return null
    return try {
        filter?.read(this, from, until, events)
    } catch (_: ReflectiveOperationException) {
        null
    } ?: queryEvents(from, until)
}
