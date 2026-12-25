package com.odyssey.tracker

import org.junit.Assert.*
import org.junit.Test

class BatteryTest {
    @Test fun rollingTotalsMatchReplayWithOverlapsAndLateCloses() {
        val ledger = UsageLedger()
        val events = mutableListOf(Triple(1000L, "A", true), Triple(2500L, "A", true))
        fun read(at: Long, expectedFrom: Long) = ledger.read(0, at, at) { from, send ->
            assertEquals(expectedFrom, from)
            events.filter { it.first >= from }.forEach { send(it.first, it.second, it.third) }
        }
        assertEquals(mapOf("A" to 14000L), read(15000, 0))
        events.add(Triple(12000L, "A", false))
        events.add(Triple(13000L, "B", true))
        assertEquals(mapOf("A" to 11000L, "B" to 7000L), read(20000, 5000))
        events.add(Triple(21000L, "C", true))
        assertEquals(mapOf("A" to 11000L, "B" to 8000L, "C" to 9000L), read(30000, 10000))
        assertEquals(read(30000, 20000), read(30000, 20000))
    }

    @Test fun screenOffAndRollover() {
        val ledger = UsageLedger()
        val result = ledger.read(0, 40000, 40000) { _, send ->
            send(1000, "A", true)
            send(4000, null, false)
            send(8000, "B", true)
            send(9000, "A", false)
        }
        assertEquals(mapOf("A" to 3000L, "B" to 32000L), result)
        assertTrue(ledger.read(50000, 60000, 60000) { from, _ -> assertEquals(50000L, from) }.isEmpty())
    }

    @Test fun clockChangeAndFailedReadDoNotCorruptCheckpoint() {
        val ledger = UsageLedger()
        ledger.read(0, 30000, 30000) { _, send -> send(0, "A", true) }
        assertThrows(IllegalStateException::class.java) {
            ledger.read(0, 40000, 40000) { _, send -> send(32000, null, false); error("gap") }
        }
        assertEquals(50000L, ledger.read(0, 50000, 50000) { _, _ -> }["A"])
        assertTrue(ledger.read(0, 51000, 90000) { from, _ -> assertEquals(0L, from) }.isEmpty())
    }

    @Test fun refreshAtBoundaryBorrowSwitchAndClockChange() {
        val sample = LimitSample()
        sample.update("A", 0, 1000, 1000, 90000)
        assertEquals(90000L, sample.reusable("A", 0, 11000, 11000, 120000))
        assertNull(sample.reusable("A", 0, 21000, 21000, 120000))
        assertNull(sample.reusable("A", 0, 11000, 11000, 80000))
        assertNull(sample.reusable("A", 0, 11000, 50000, 300000))
        assertNull(sample.reusable("A", 10000, 11000, 11000, 300000))
        assertNull(sample.reusable("B", 0, 11000, 11000, 300000))
        sample.invalidate()
        assertNull(sample.reusable("A", 0, 11000, 11000, 300000))
    }

    @Test fun twoHoursOfSwitchesMatchFullReplayWithFewerScans() {
        val rolling = UsageLedger()
        val first = 36_000_000L
        var fullScans = 0
        for (i in 1..240) {
            val now = first + i * 30_000L
            fun calculate(ledger: UsageLedger) = ledger.read(0, now, now) { from, send ->
                if (ledger === rolling && from == 0L) fullScans++
                for (index in 0 until i) {
                    val start = first + index * 30_000L
                    if (start >= from) send(start, "app" + (index % 5), true)
                    if (index % 3 == 0 && start + 24000 >= from) send(start + 24000, null, false)
                }
            }
            assertEquals(calculate(UsageLedger()), calculate(rolling))
        }
        assertEquals(8, fullScans)
    }

    @Test fun thirtyMinutesAwayFromLimitAvoidsRedundantQueries() {
        val sample = LimitSample()
        var queries = 0
        for (tick in 0 until 600) {
            val now = tick * 3000L
            if (sample.reusable("app", 0, now, now, 3_600_000L) == null) {
                queries++
                sample.update("app", 0, now, now, now)
            }
        }
        assertEquals(30, queries)
    }
}
