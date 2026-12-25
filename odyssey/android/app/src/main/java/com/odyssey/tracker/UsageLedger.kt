package com.odyssey.tracker

/** Replays half-open windows. Keep the last ten seconds provisional so late
 * events replace the tail instead of adding the same foreground time twice. */
internal class UsageLedger {
    private class State(
        val totals: MutableMap<String, Long> = HashMap(),
        var active: String? = null,
        var since: Long = 0,
    ) {
        fun copy() = State(HashMap(totals), active, since)

        fun close(at: Long) {
            val pkg = active ?: return
            if (at > since) totals[pkg] = (totals[pkg] ?: 0L) + at - since
            active = null
        }
    }

    private var saved = State()
    private var cursor = 0L
    private var day = -1L
    private var refreshed = 0L
    private var previous = 0L
    private var offset = 0L

    fun read(
        midnight: Long, now: Long, elapsed: Long,
        replay: (Long, (Long, String?, Boolean) -> Unit) -> Unit,
    ): Map<String, Long> {
        val reset = day != midnight || now < previous || now - refreshed >= 900_000L ||
            kotlin.math.abs(now - elapsed - offset) > 2000L
        val start = if (reset) midnight else cursor
        val stableUntil = maxOf(start, now - 10_000L)
        val current = if (reset) State() else saved.copy()
        var checkpoint: State? = null
        replay(start) { at, pkg, resumed ->
            if (at in start until now) {
                if (at >= stableUntil && checkpoint == null) checkpoint = current.copy()
                if (resumed && pkg != null) {
                    if (current.active != pkg) {
                        current.close(at)
                        current.active = pkg
                        current.since = at
                    }
                } else if (pkg == null || pkg == current.active) {
                    current.close(at)
                }
            }
        }
        saved = checkpoint ?: current.copy()
        cursor = stableUntil
        day = midnight
        previous = now
        if (reset) {
            refreshed = now
            offset = now - elapsed
        }
        current.close(now)
        return current.totals
    }
}

/** Reuse a confirmed bucket only while even uninterrupted foreground use
 * cannot reach the base limit. Borrow accounting always uses fresh buckets. */
internal class LimitSample {
    private var pkg = ""
    private var day = 0L
    private var used = 0L
    private var at = 0L
    private var clock = 0L

    fun invalidate() { pkg = "" }

    fun reusable(key: String, midnight: Long, now: Long, elapsed: Long, base: Long): Long? {
        val age = elapsed - at
        if (key != pkg || day != midnight || age !in 0L until 60_000L ||
            kotlin.math.abs(now - clock - age) > 1000L) return null
        return used.takeIf { age < 5000L || used + age + 10_000L < base }
    }

    fun update(key: String, midnight: Long, now: Long, elapsed: Long, value: Long) {
        pkg = key
        day = midnight
        at = elapsed
        clock = now
        used = value
    }
}
